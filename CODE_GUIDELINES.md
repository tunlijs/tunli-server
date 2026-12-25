# tunli Code Guidelines

Apply to all tunli projects.

## Braces on `if` and `else`

Every body of `if` and `else` is wrapped in braces.

The only exception: an `if` without `else`, written on one line, whose body is a `continue`,
a bare `return`, or a `return` of a boolean or scalar literal.

```ts
// ok
if (done) return
if (!name) return false
if (size === 0) return 0
if (entry.hidden) continue

// ok
if (!user) {
  return loadUser()
}

// not ok: the body does something else than leaving with a literal
if (done) stop()
if (!user) return loadUser()
if (!user) throw new Error('Unknown user')

// not ok: else without braces
if (ready) {
  start()
} else wait()

// not ok: an if with an else is not an exception
if (ready) return true
else return false
```
