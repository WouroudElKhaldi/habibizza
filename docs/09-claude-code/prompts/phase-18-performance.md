# Phase 18: Performance

**Goal:** Measure, then improve.

**Needs first:** phase 16, 17.

Copy everything below the line into Claude Code.

---

Do Phase 18 ("Performance") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Goals](../../02-product-specification/non-functional-requirements.md)
- [Tests](../../08-infrastructure/performance-and-failure-tests.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

Show me a short plan (at most 15 lines), then build:
1. Load seed, all k6 scenarios
2. Failure tests
3. Query plans
4. App profile: start, five hero flows, memory after 30 minutes

Write tests together with the code.

Done when, each shown by a command and its output:
- Report with machine, version, data and raw output
- NFR-01 to NFR-06 met, or a list of gaps with causes
- All failure tests keep data right
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
