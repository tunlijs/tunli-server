import type {IncomingHttpHeaders} from "http";
import {Router} from "express";
import {tunnelSocketRegistry} from "#lib/TunnelSocketRegistry";
import {createTunnelRequest} from "#http/TunnelRequest";
import {
  extractProtocolFromRequest,
  getReqHeaders,
  rewriteAccessControlAllowOrigin,
  rewriteLocation,
  rewriteSetCookieDomain
} from "#utils/httpFunctions";
import {ipV4} from "@pfeiferio/ipv4"
import {dec, inc, requestRate} from "#stats/metrics"

interface TunnelResponseMeta {
  statusCode: number
  statusMessage: string
  headers: IncomingHttpHeaders
}

const router = Router()

router.all('/_internal/forward', (req, res) => {
  const tunnelId = req.headers['x-tunnel-id'] as string
  if (!tunnelId) {
    res.status(400).end('Missing x-tunnel-id')
    return
  }

  const tunnelSocket = tunnelSocketRegistry.resolve(tunnelId)

  if (!tunnelSocket) {
    res.status(404).end('No tunnel available')
    return
  }

  const cidrRules = tunnelSocketRegistry.getCidrRules(tunnelId)

  if (cidrRules) {
    const rawIp = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim()
      ?? req.socket.remoteAddress
      ?? ''

    let clientIp: ReturnType<typeof ipV4> | null = null
    try {
      clientIp = ipV4(rawIp)
    } catch { /* unparseable (e.g. IPv6) */
    }

    if (clientIp === null
      || cidrRules.denyCidr.some(net => net.contains(clientIp))
      || (cidrRules.allowCidr.length > 0 && !cidrRules.allowCidr.some(net => net.contains(clientIp)))) {
      tunnelSocket.emit('client-blocked', rawIp ?? 'unknown')
      inc('blockedCidr')
      res.status(403).end('Forbidden')
      return
    }
  }

  const tunnelRequest = createTunnelRequest(tunnelSocket, {
    method: req.method,
    headers: getReqHeaders(req),
    path: req.headers['x-tunnel-url'] as string ?? req.url,
  })
  const tunnelResponse = tunnelRequest.res

  inc('requestsTotal')
  inc('requestsInFlight')
  requestRate.hit()
  res.once('close', () => dec('requestsInFlight'))
  req.on('data', (chunk: Buffer) => inc('bytesIn', chunk.length))

  // an 'error' event nobody listens to would take down the whole process
  tunnelRequest.on('error', () => {})
  tunnelResponse.on('error', () => {
    inc('tunnelErrors')
    failed = true
    if (res.headersSent) {
      res.destroy()
    }
    else {
      res.status(502).end('Request error')
    }
  })
  // set when what the visitor gets is not the response of the local app
  let failed = false

  req.pipe(tunnelRequest)

  const onReqError = (e: Error) => tunnelRequest.destroy(e)
  req.once('aborted', onReqError)
  req.once('error', onReqError)
  req.once('finish', () => {
    req.off('aborted', onReqError)
    req.off('error', onReqError)
  })

  const onRequestError = () => {
    tunnelResponse.off('response', onResponse)
    tunnelResponse.destroy()
    inc('tunnelErrors')
    failed = true
    res.status(502).end('Request error')
  }
  const onResponse = ({statusCode, statusMessage, headers}: TunnelResponseMeta) => {
    tunnelRequest.off('requestError', onRequestError)
    const host = req.headers.host ?? ''
    const proto = extractProtocolFromRequest(req)
    // tbd Content-Security-Policy
    rewriteSetCookieDomain(headers, host)
    rewriteLocation(headers, host, proto, tunnelSocketRegistry.getTargetHost(tunnelId))
    rewriteAccessControlAllowOrigin(headers, host, proto)
    if (statusCode === 301) {
      headers['x-tunli-original-status'] = '301'
      statusCode = 302
    }
    res.writeHead(statusCode, statusMessage, headers)
  }

  tunnelResponse.once('requestError', onRequestError)
  tunnelResponse.once('response', onResponse)
  tunnelResponse.on('data', (chunk: Buffer) => inc('bytesOut', chunk.length))
  tunnelResponse.pipe(res)

  const onSocketError = () => {
    // the whole response is already here, the client leaving does not affect its delivery
    if (tunnelResponse.complete) return
    res.off('close', onResClose)
    inc('tunnelErrors')
    if (res.writableEnded) return
    // cut the connection once headers are out, so a partial download does not look complete
    if (res.headersSent) {
      res.destroy()
    }
    else {
      res.status(500).end('Tunnel disconnected')
    }
  }
  const onResClose = () => {
    tunnelSocket.off('disconnect', onSocketError)
    const delivered = !failed && res.writableFinished
    // tells the client whether its response arrived, or that it can stop sending it
    if (tunnelSocket.connected) {
      tunnelSocket.emit('response-closed', tunnelRequest.id, delivered)
    }
    if (!delivered) {
      tunnelResponse.destroy()
    }
  }

  tunnelSocket.once('disconnect', onSocketError)
  res.once('close', onResClose)
})

export {router as tunnelForwardRouter}
