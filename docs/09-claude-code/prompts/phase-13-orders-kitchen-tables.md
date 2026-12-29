# Phase 13: Orders, kitchen, tables

**Goal:** The live heart.

**Needs first:** phase 12.

Copy everything below the line into Claude Code.

---

Do Phase 13 ("Orders, kitchen, tables") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Order lifecycle](../../04-architecture/order-lifecycle.md)
- [Tables BR-40 to 47](../../02-product-specification/business-rules.md)
- [Use cases UC-03, 04, 05, 07](../../02-product-specification/use-cases.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- Does a waiter approve the first round?
- Service charge

Show me a short plan (at most 15 lines), then build:
1. `transition()` with the full table
2. Modules orders, kitchen, tables, deliveries
3. Endpoints under Orders, Table ordering, Order desk, Kitchen, Waiter and tables, Cashier, Riders
4. Bill and shares: pure rules, then database
5. Automatic rejection, scheduled orders, stage roll-up
6. Events for customer, table, staff

Write tests together with the code.

Done when, each shown by a command and its output:
- AC-10 to AC-12, AC-17 to AC-19 pass
- Every forbidden status change is refused (test over all pairs)
- A script plays a table of four from scan to closed
- Events reach listeners in under 2 s
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
