# API security

| Topic | Setting |
|---|---|
| Validation | Global pipe: whitelist, forbid unknown, transform off by default. Lengths and ranges come from the contract |
| Database | Prisma queries. `$queryRaw` only with tagged templates; `$queryRawUnsafe` is blocked by lint |
| Body | 100 KB JSON; other content types refused; 10 s time limit |
| CORS | Exact list: dashboard and table page. No wildcard, credentials only for the dashboard |
| Headers | HSTS 1 year, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cache-Control: no-store` on personal data |
| CSP (web) | `default-src 'self'; script-src 'self' 'nonce-…'; img-src 'self' https://cdn…; connect-src 'self' https://api…; frame-ancestors 'none'; base-uri 'none'` |
| Errors | Code, short text, request id. Never a stack, SQL or library name |
| Logs | Allow-list: request id, route pattern, status, time, user id. Not: body, query, token, phone, address |
| Webhooks | Raw body kept for the signature; 5-minute time window if the provider signs a time; unique event id; always answer 200 after saving |
| Whish callback | GET without signature: rate limited, reference must exist, changes nothing, starts a status check |
| Events | Permission is checked when opening and every 60 s; closed at sign-out |
| Outgoing calls | Fixed hosts, 10 s limit, 2 retries for reads only, answers checked against a schema |
| OpenAPI page | Public in development only |
