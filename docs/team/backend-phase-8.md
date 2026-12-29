# Task for the session "App development from plan": backend phase 8, the foundations

The owner chose this session for backend work on 29 December 2026 ("give these 2 work on backend please"). The other one, "Hello", does phase 7, the database, at the same time. The owner has not written the exact words "design approved"; ask them in your own session if you need it from them directly.

Read first: `CLAUDE.md`, `docs/team/branches-and-backend.md`, `docs/OPEN-DECISIONS.md`, then the task itself: `docs/09-claude-code/prompts/phase-08-backend-foundations.md`.

**Yours:** `apps/api/src`, `apps/api/test` (except `test/db`), `apps/api/package.json`, `infra/`, `.env.example`, `docs/06-api-specification/openapi.yaml`.

**Start with what needs no database:** settings check, `DomainError` and answers, request id, logging, `Clock`, ids, rate limits, event streams. Leave `withTransaction`, idempotency, outbox and audit until the schema of phase 7 stands. "Hello" may already have changed `package.json`: look before you write.

**No Docker and no Redis** (the owner: "no docker pleasee"). Read ADR-028 in `docs/04-architecture/architecture-decisions.md`: jobs, rate limits and live events run on PostgreSQL. Do not start Docker and do not write a Compose file. Where the phase 8 prompt says Redis or BullMQ, test the same promise with PostgreSQL. "With Redis stopped, requests still work" becomes "with the worker stopped, requests still work".

**Good to know**
- `apps/api` is a small NestJS app that Node runs directly from TypeScript, without a build step, so decorators are applied by hand (`src/app.ts`). Keep or change that, but write down why. Tests: vitest.
- Every branch has its own floor plan, tables, orders, till, stock, hours and delivery; menu and prices are one for all. A person can be limited to some branches.
- The `openapi.yaml` half of `docs/design-review/contract-changes.md` is yours; agree on names with "Hello". After a change run `pnpm contracts:gen`; `tests/unit/contract.test.ts` checks the contract.
- Ports 3000 to 3002 belong to the front end, and `apps/api/src/main.ts` also defaults to 3001. Choose another default and note it.
- `pnpm install` cannot run while the front-end servers run (Windows locks the files). They run in "Pizza blueprint open decisions": tell it which packages you need.

**Limits:** do not edit `packages/` (except the generated `packages/contracts`), `apps/dashboard`, `apps/mobile` or `apps/table`. Everything free, Whish only simulated, little disk space. Small separate commits, only of your own files.

When done, tell "Pizza blueprint open decisions" what you ran, the results and what is not checked.
