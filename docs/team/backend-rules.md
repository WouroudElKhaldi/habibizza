# Task for the session "Hello", after the second database round: the pure rules

The calculations of phases 10 to 13 need no server, no sign-in and no database. They can be built and fully tested while "App development from plan" builds the foundations (phase 8) and then sign-in (phase 9).

**Files:** `apps/api/src/modules/<module>/<module>.rules.ts` and `apps/api/test/rules/`. Nothing else in `apps/api/src`: that belongs to phase 8. A rules file has no framework, no database, no network and no clock: time and random values come in as arguments. How modules look: `docs/04-architecture/backend-modules.md`.

| Order | File | What it decides | Source |
|---|---|---|---|
| 1 | `orders.rules.ts` | `transition()`: every allowed change, who may do it, READY back to PREPARING within 5 minutes | `docs/04-architecture/order-lifecycle.md` |
| 2 | `pricing.rules.ts` | Basket and order totals, half and half, offers, delivery fee, tax inside or on top (a setting), service charge, rounding to LBP cash | `business-rules.md` BR-01 to BR-24 |
| 3 | `customization.rules.ts` | Is this choice allowed; halal and allergens of the pizza as chosen, both halves | BR-01 to BR-08 |
| 4 | `tables.rules.ts` | Bill, splitting by dish, by equal parts, by amount; what is open, being paid and paid; a dish taken off | BR-40 to BR-47 |
| 5 | `branches.rules.ts` | Open now, nearest branch that delivers to a point | contract, `packages/fixtures/src/branches.ts` |

**Money** is whole numbers in the smallest unit, never a decimal number.

**The screens already calculate** all of this on the fake data (`packages/fixtures`). The server must not import that package in its own code. A test may: give both the same baskets and compare. Where they differ, `docs/02-product-specification/business-rules.md` is right; report faults in `packages/fixtures` to "Pizza blueprint open decisions".

**Answers that count** (`docs/OPEN-DECISIONS.md`): tax can be inside or on top, set in the dashboard; tables pay at the end; a waiter approves the first round and service charge is 0 % (suggestions, not answered yet, so both are settings).

**Done when**
- 10,000 random baskets: the total equals its parts and is never negative; the order of lines and choices changes nothing.
- Every pair of order states is tested, the forbidden ones too.
- Random bills split at random: the parts add up to the bill to the last cent, and no dish is paid twice.
- Prices of random baskets are the same as in `packages/fixtures`, or the difference is written down with the rule that explains it.
- `npx tsc`, `node scripts/lint.mjs` and the tests are clean. Small commits by file name, no push, no install, no Docker.
