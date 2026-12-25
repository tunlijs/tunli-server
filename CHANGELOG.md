# Changelog

## [0.6.0] - 2026-12-26

### Added
- The client is told whether a response was handed on completely or was aborted (`response-closed`). This is not an end-to-end receipt from the visitor. `tunli serve --once` uses this.

### Fixed
- `POST /api/v2/renew-proxy/:subdomain` now requires authentication
- A tunnel disconnecting after it had sent a whole response no longer cuts off the delivery to a slow visitor
- A tunnel disconnecting in the middle of a response closes the connection instead of appending `Tunnel disconnected` to the body
- A visitor aborting a request is passed on to the tunnel client
- A local app failing in the middle of a response now ends the request right away instead of leaving the visitor waiting

---

## [0.5.0] - 2026-10-01

### Added
- **`tunli-server stats`** — shows what's happening on the server: users (distinct auth tokens), tunnels, socket connections, share sessions, requests (total, last minute, in flight), WebSockets, traffic in/out, CIDR blocks, tunnel errors, registrations, and per-process pid/uptime/memory. `--json` for scripts, `--watch` for a live view with the current request rate.
- The daemon logs a one-line stats summary every 5 minutes.
- Server processes are now spawned with an IPC channel; the daemon queries their stats over it (1s timeout per process, a process that doesn't answer is shown as "no data").

### Fixed
- Auth/invite tokens issued within the same second were identical (the JWT only contained `iat`), so concurrent registrations shared one identity — including subdomain ownership. Tokens now carry a random `jti`.

### Notes
- Counters are in-memory and reset when the respective process restarts.
- `stats` needs a daemon from 0.5.0 — run `tunli-server restart` after updating.

---

## [0.4.2] - 2026-10-01

### Fixed
- `tunli-server logs` crashed with `ENOENT` when the log file did not exist yet. It now creates the file if needed and keeps tailing it.
- `tunli-server logs` always read `~/.tunli/server-daemon.log` and ignored `log.file`; it now reads the configured file.
- `log.file` paths are now resolved: a leading `~` expands to the home directory and relative paths resolve against the config directory. Previously `"~/.tunli/server-daemon.log"` (as in the example config) was taken literally, so the daemon wrote into a directory named `~` below its working directory.

---

## [0.4.1] - 2026-09-24

### Added
- `tunli-server version` (also `--version` / `-v`) prints the installed server version
- `tunli-server status` shows the server version. The daemon reports its running version; if it differs from the installed version (e.g. after an update without restart), the output says so.

---

## [0.4.0] - 2026-09-24

### Added
- **CIDR-based IP filtering** — clients can pass `allowCidr` / `denyCidr` arrays on connect. Requests (HTTP and WebSocket upgrades) from IPs not matching the rules are blocked with 403. The tunnel socket receives a `client-blocked` event with the blocked IP.
- `GET /api/v2/connect-info` now returns `serverVersion` and `minClientVersion` so clients can enforce compatibility checks before connecting

### Changed
- `DaemonClient` and `DaemonServer` extracted into the shared `@tunli/daemon` package — daemon socket protocol, process lifecycle, and spawn logic are no longer duplicated per project
- `ChildLogger` now implements `LoggerInterface` from `@tunli/daemon`

### Fixed
- `Location` headers are now only rewritten to the tunnel host when they point to the tunnel's local target. Redirects to foreign domains (e.g. `a.de` → `b.de`) are passed through unchanged. Clients announce their target via `targetHost` in the socket handshake `auth`; without it, the previous behaviour (always rewrite) is kept.

---

## [0.3.0] - 2026-03-24

### Added
- **Share relay** — new `/share` Socket.IO namespace enabling private peer-to-peer tunnels (`tunli share` / `tunli connect`). The relay brokers binary data between host and client without inspection.
- `share-register` / `share-connect` — host registers with a public key, client connects by target public key
- `share-session-start` — signals the host to open its local TCP connection only when the client's TCP peer is ready (prevents premature connection failures)
- Bob's public key forwarded in `share-client` event for future allowlist support (Phase 2)

---

## [0.2.0] - 2026-03-23

### Added
- **Connection pool** — clients can now maintain multiple parallel Socket.IO connections per tunnel (default: 8). Requests are distributed across available connections using a round-robin strategy.
- `socketServer.connectionPoolSize` config option to control the pool size per tunnel
- `connectionPoolSize` field in the `/api/v2/connect-info` response so clients can read the expected pool size from the server

### Changed
- `TunnelSocketRegistry` now manages a pool of sockets per tunnel ID instead of a single connection
- Connecting with the same tunnel ID no longer returns an error — multiple connections are accepted up to the pool limit

---

## [0.1.0] - 2026-03-23

Initial release.
