# Phase 5: Dashboard and table page design

**Goal:** Every staff screen and the QR page, with fake JSON data. No server.

**Needs first:** phase 2.

Copy everything below the line into Claude Code.

---

Do Phase 5 ("Dashboard and table page design") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Screens](../../03-design-system/screen-guidelines.md)
- [Architecture](../../04-architecture/admin-architecture.md)
- [Instructions](../../09-claude-code/dashboard-instructions.md)
- [Fake data rules](../../09-claude-code/design-first-instructions.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

Show me a short plan (at most 15 lines), then build:
1. 5a Shell with a role switcher: owner, manager, cashier, waiter, chef, desk, rider
2. 5b Kitchen
3. 5c Waiter and table page together: open several browser windows as different guests; they share one fake table live
4. 5d Till and drawer
5. 5e Order desk and rider
6. 5f Menu, catalogue import, promotions
7. 5g Looks with live preview
8. 5h Staff, roles with permission switches that really hide things, settings, QR print
9. 5i Payments, refunds, reports, audit
10. Same demo panel as the app

Write tests together with the code.

Done when, each shown by a command and its output:
- Four windows at one table: shared basket, one kitchen ticket, one pays all, and each split mode
- Switching a permission changes the screen of that role at once
- Kitchen moves a dish and the table page shows it
- Screenshots of every screen in `docs/design-review/dashboard.md`
- One session per line, a to i
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
