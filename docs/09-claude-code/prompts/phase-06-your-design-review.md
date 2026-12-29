# Phase 6: Your design review

**Goal:** You look at everything and give your opinion. Nothing else starts before your yes.

**Needs first:** phase 3, 4, 5.

Copy everything below the line into Claude Code.

---

Do Phase 6 ("Your design review") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Fake data rules](../../09-claude-code/design-first-instructions.md)
- [Original motion](../../01-reference-analysis/image-index.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- My opinion on every line of the checklist

Show me a short plan (at most 15 lines), then build:
1. A test build for my phone (Android APK; iPhone by simulator or TestFlight) and one command that starts the dashboard and table page
2. `docs/design-review/checklist.md`: one line per screen and animation with "keep", "change", "remove" for me to fill in
3. After I answer: a numbered list of changes with small, medium or large, and what each does to the API or database
4. Make the changes, show before and after, ask again. Repeat until I say yes
5. Update screen guidelines, tokens, `openapi.yaml` and the schema when a change needs it
6. Then mark the state in Git: `design-approved`

Write tests together with the code.

Done when, each shown by a command and its output:
- I wrote "design approved" in the chat. Only I can say it
- Every "change" line is done or refused with a reason
- Contract, database plan and design say the same
- Tag `design-approved` exists
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
