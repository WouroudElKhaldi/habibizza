# Phase 4: Motion

**Goal:** All 26 animations in the app, still with fake data.

**Needs first:** phase 3.

Copy everything below the line into Claude Code.

---

Do Phase 4 ("Motion") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Animations](../../01-reference-analysis/animation-specifications.md)
- [Frame sheets](../../01-reference-analysis/image-index.md)
- [Instructions](../../09-claude-code/animation-instructions.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- Layered pictures for at least 5 pizzas

Show me a short plan (at most 15 lines), then build:
1. Splash A02 to A07
2. Menu A08 to A12
3. Order sheet A13
4. Ticket A15 to A18
5. Oven, cutting, box A19 to A23, also the plate for tables
6. Route and delivered A24 to A26
7. `StageTimeline` with late, early and reopened cases
8. Reduced motion, vibration setting

Write tests together with the code.

Done when, each shown by a command and its output:
- Each animation compared with its frame sheet; pictures in the summary
- Interruption tests pass
- Under 1 % slow frames on the baseline phone, or the exact numbers if not
- No leaked controllers
- Do it in 6 sessions, one per line above
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
