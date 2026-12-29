# Phase 11: Basket and prices

**Goal:** Server basket and one pricing engine.

**Needs first:** phase 10.

Copy everything below the line into Claude Code.

---

Do Phase 11 ("Basket and prices") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Rules BR-01 to BR-24](../../02-product-specification/business-rules.md)
- [Edge cases](../../02-product-specification/edge-cases.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- Tax rate, and whether prices include it

Show me a short plan (at most 15 lines), then build:
1. `pricing.rules.ts`: pure, whole numbers only
2. Modules pricing, cart, promotions, addresses, delivery-zones
3. Endpoints under Cart, Addresses and delivery, Promotions
4. Merging at sign-in, versions, sold-out marks

Write tests together with the code.

Done when, each shown by a command and its output:
- AC-04 passes
- 10,000 random baskets: total equals its parts, never negative
- Order of lines and choices does not change a price
- 100 parallel uses of a 10-use code: exactly 10
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
