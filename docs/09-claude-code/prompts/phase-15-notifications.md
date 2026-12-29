# Phase 15: Notifications

**Goal:** The right message once.

**Needs first:** phase 14.

Copy everything below the line into Claude Code.

---

Do Phase 15 ("Notifications") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [System architecture](../../04-architecture/system-architecture.md)
- [Error texts](../../02-product-specification/error-states.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- Firebase project

Show me a short plan (at most 15 lines), then build:
1. Push (Firebase), in-app, email, SMS or WhatsApp behind one interface
2. Texts in both languages
3. Settings per type; order messages always on
4. Dead push tokens removed
5. Tap opens the right place

Write tests together with the code.

Done when, each shown by a command and its output:
- Same event twice gives one message
- Customer order, one per stage at most
- Marketing only with consent
- Sent on a real iPhone and Android, or say it was not
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
