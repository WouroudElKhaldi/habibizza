# Phase 17: Test completion

**Goal:** Fill the gaps, run everything together.

**Needs first:** phase 14, 15.

Copy everything below the line into Claude Code.

---

Do Phase 17 ("Test completion") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Acceptance criteria](../../02-product-specification/acceptance-criteria.md)
- [Testing](../../09-claude-code/testing-instructions.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

Show me a short plan (at most 15 lines), then build:
1. List: every AC and FR with its test
2. Missing tests
3. End-to-end for all 16 scenarios of the brief plus tables
4. Usability test script for 8 people

Write tests together with the code.

Done when, each shown by a command and its output:
- AC-01 to AC-22 green in one CI run
- Whole suite three times without a flaky test
- Coverage goals of NFR-11 met or reported
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
