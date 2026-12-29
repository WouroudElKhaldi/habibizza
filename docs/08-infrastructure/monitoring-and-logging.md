# Monitoring and logging

**Tools:** JSON logs (Pino), metrics at `/metrics` on an internal port only (Prometheus format), errors in Sentry or a compatible service, an uptime check from outside.

| Signal | Alert when | Who | First step |
|---|---|---|---|
| Site from outside | Down 2 min | Phone call | Server, then database |
| Order success | Under 95 % in 10 min, at least 10 tries | Phone | Newest errors at `POST /orders` |
| Order waiting for acceptance | Over 5 min in opening hours | Branch manager | Call the restaurant |
| Paid but not confirmed | Any payment over 10 min | Phone | Provider status, worker |
| Payment mismatch | Any | Phone | Stop online payment, compare |
| Outbox oldest | Over 2 min | Message | Restart worker |
| p95 read / write | Over 300 / 500 ms for 15 min | Message | Slow query list |
| Database | Disk 80 %, connections 80 % | Message | |
| Backup | None in 26 h | Phone | Run by hand |
| Certificate | Under 14 days | Message | Caddy log |
| Sign-in failures | 10 × normal | Message | Limits, block |
| Kitchen screen silent | 3 min in opening hours | Branch manager | Tablet, Wi-Fi |

**Every log line:** time, level, request id, route pattern, status, milliseconds, user id, branch id. Never names, phones, addresses, tokens or bodies.

**Business numbers on one board:** orders per hour by source, acceptance time, oven time against plan, refusals, payment methods, table turn time.

Error tracker: personal data scrubbing on, no request bodies, 30 days.
