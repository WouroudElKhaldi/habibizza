# Phase 14: Connect the design to the server

**Goal:** Replace fake data with the real API. The look does not change.

**Needs first:** phase 6, 13.

Copy everything below the line into Claude Code.

---

Do Phase 14 ("Connect the design to the server") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [API architecture](../../04-architecture/api-architecture.md)
- [Flutter architecture](../../04-architecture/flutter-architecture.md)
- [Architecture](../../04-architecture/admin-architecture.md)
- [Fake data rules](../../09-claude-code/design-first-instructions.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- Map provider

Show me a short plan (at most 15 lines), then build:
1. Real repositories behind the same interfaces, feature by feature: menu, basket, checkout, tracking, orders, account
2. Sign-in, token refresh, saved basket, offline menu, repeat keys
3. Dashboard and table page on the real API and live events
4. Fake repositories stay for tests and demo, and are not in release builds

Write tests together with the code.

Done when, each shown by a command and its output:
- AC-02 to AC-05, AC-11 to AC-22 pass against the local API
- Golden pictures are the same as at `design-approved`
- A release build contains no fixture (search the package)
- Four real browsers and the app at one table
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
