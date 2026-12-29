# Phase 7: Database

**Goal:** Schema, rules, seed.

**Needs first:** phase 6.

Copy everything below the line into Claude Code.

---

Do Phase 7 ("Database") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Schema notes](../../07-database/entity-relationships.md)
- [Data dictionary](../../04-architecture/data-dictionary.md)
- [Migration plan](../../07-database/migration-plan.md)
- [Instructions](../../09-claude-code/database-instructions.md)
- [Seed](../../07-database/seed-data.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

Show me a short plan (at most 15 lines), then build:
1. Schema and both migrations in place
2. `migrate diff` report
3. Base, catalogue, demo and load seeds
4. Database users `app`, `migrate`, `report`
5. Jest tests that these are **refused**: dish covered twice; second captured payment for a share; payment without a target; total that does not add up; cash on delivery for pickup; delivery without address; delivery without payment method; changed order total; deleted order; changed history; two open parties at one table; same person asking and approving a refund; refund above the payment; negative stock; double round number; two connections claiming one dish. And these are **allowed**: a shared dish split in two; a status change; a new party after closing

Write tests together with the code.

Done when, each shown by a command and its output:
- All 19 tests pass
- Difference is empty except partial indexes and `pg_trgm`
- Base seed runs twice with the same result
- Demo seed refuses production
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
