# Phase 12: Checkout and payments

**Goal:** Orders are made once and paid once.

**Needs first:** phase 11.

Copy everything below the line into Claude Code.

---

Do Phase 12 ("Checkout and payments") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Payment architecture](../../04-architecture/payment-architecture.md)
- [Order lifecycle](../../04-architecture/order-lifecycle.md)
- [Use cases UC-01, 02, 06, 10](../../02-product-specification/use-cases.md)
- [Backend point 5](../../09-claude-code/backend-instructions.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- Whish merchant account and document
- Card provider, or none

Show me a short plan (at most 15 lines), then build:
1. Order creation as in backend instructions, point 5
2. Provider interface, `FakeProvider` with all modes, Whish adapter **from the official document**
3. Status checking job, callback route, automatic refund for late money
4. Cash, drawer, two currencies
5. Refund with two people
6. Daily comparison

Write tests together with the code.

Done when, each shown by a command and its output:
- AC-05 to AC-09, AC-16, AC-21 pass
- Forged callback changes nothing
- Wrong amount stops and alerts
- Whish sandbox: paid, failed and expired, with output. Without an account, say clearly "Whish not verified"
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
