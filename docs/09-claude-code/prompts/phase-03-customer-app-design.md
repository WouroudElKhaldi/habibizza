# Phase 3: Customer app design

**Goal:** The whole app, every screen, with fake JSON data. No server.

**Needs first:** phase 2.

Copy everything below the line into Claude Code.

---

Do Phase 3 ("Customer app design") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Screens](../../03-design-system/screen-guidelines.md)
- [Flutter architecture](../../04-architecture/flutter-architecture.md)
- [Journey](../../02-product-specification/customer-journey.md)
- [Error texts](../../02-product-specification/error-states.md)
- [Fake data rules](../../09-claude-code/design-first-instructions.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

Show me a short plan (at most 15 lines), then build:
1. Repository interfaces with a `Fixture…` version that reads JSON and waits 300 ms like a real network
2. Fixtures: 16 pizzas from the catalogue, half of them Arabic, crusts, extras, addresses, past orders, reviews
3. Menu, all pizzas, builder with halves, search
4. Order sheet, one-page checkout, fake Whish page with "paid", "failed" and "slow" buttons
5. Tracking where time can run at real speed or 20 times faster
6. Orders, "Your usual", account, addresses, favourites, language, help
7. **Demo panel** (shake or triple-tap the logo): sold out, closed, offline, payment failed, order rejected, empty, Arabic, large text

Write tests together with the code.

Done when, each shown by a command and its output:
- Every screen in the guidelines can be reached by hand
- Every state in the demo panel shows a finished screen
- Order from menu to delivered works without a server
- Arabic at 200 % text is not broken
- A list of all screens with screenshots is in `docs/design-review/app.md`
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
