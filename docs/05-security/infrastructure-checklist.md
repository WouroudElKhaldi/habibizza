# Infrastructure security checklist

Tick each before launch, with a link to the proof.

- [ ] Only ports 80 and 443 open to the world; SSH by key through a VPN or fixed address
- [ ] PostgreSQL and Redis on a private network; checked by a port scan from outside
- [ ] Redis password and TLS; dangerous commands off
- [ ] Containers: no root, read-only, no extra rights, memory limits
- [ ] Images pinned by digest, small base, scanned; no critical or high finding
- [ ] Secrets in the store, different for each environment, list of how to replace each
- [ ] Deployment account can only deploy
- [ ] Main branch protected; review and green checks needed; two-step sign-in for all
- [ ] Storage bucket: no public listing; uploads by signed link; photos on their own domain
- [ ] Backups encrypted, in another account, cannot be deleted for 35 days
- [ ] Restore tested in the last 90 days
- [ ] HTTPS grade A; HSTS on; certificates renew by themselves with an alert
- [ ] CAA, SPF, DKIM and DMARC records set
- [ ] Alerts tested by causing each one
- [ ] Dependency updates arrive weekly by pull request
