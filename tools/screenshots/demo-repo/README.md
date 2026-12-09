# Lumen

**A tiny, fast session service for web apps.** Lumen issues short-lived access
tokens, rotates refresh tokens and keeps an audit trail of every login.

## Features

- Sessions backed by Postgres, cached in Redis
- Refresh-token rotation with reuse detection
- An audit log you can stream to your SIEM
- A Rust worker that expires stale sessions every minute

## Getting started

```sh
pnpm install
pnpm dev            # API on http://localhost:4000
cargo run -p worker # the expiry worker
```

## Configuration

| Variable | Default | What it does |
|---|---|---|
| `SESSION_TTL` | `15m` | lifetime of an access token |
| `REFRESH_TTL` | `30d` | lifetime of a refresh token |
| `AUDIT_SINK` | `stdout` | where audit events go |

> Lumen never stores passwords. Bring your own identity provider.
