# Phase 8: Backend foundations

**Goal:** The parts every module needs.

**Needs first:** phase 7.

Copy everything below the line into Claude Code.

---

Do Phase 8 ("Backend foundations") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [API architecture](../../04-architecture/api-architecture.md)
- [Modules](../../04-architecture/backend-modules.md)
- [API security](../../05-security/api-security.md)
- [Errors](../../06-api-specification/error-codes.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

Show me a short plan (at most 15 lines), then build:
1. Local Compose with PostgreSQL, Redis, storage, mail; `.env.example`; health check `/v1/health/ready`
2. Checked environment settings that stop the start when wrong or fake in production
3. Validation, `DomainError` and error answers, request id, logging with allow-list
4. `withTransaction`, `Clock`, id maker
5. Idempotency for marked routes
6. Outbox and worker with BullMQ, repeat-safe jobs, failed-job alert
7. Rate limits by route, person, IP
8. Event streams with Redis, heartbeat, `Last-Event-ID`
9. Storage with signed upload, picture check and re-encoding
10. Audit service, typed settings
11. Contract test that checks answers against `openapi.yaml`

Write tests together with the code.

Done when, each shown by a command and its output:
- 20 parallel calls with one key run the code once
- Killing the worker in a job loses nothing and doubles nothing
- With Redis stopped, requests still work
- Log test finds no phone, token or body
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
