# Phase 16: Security hardening

**Goal:** Prove every security requirement.

**Needs first:** phase 14, 15.

Copy everything below the line into Claude Code.

---

Do Phase 16 ("Security hardening") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Requirements](../../05-security/security-requirements.md)
- [Threat model](../../05-security/threat-model.md)
- [Test plan](../../05-security/security-testing-plan.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- How long the accountant needs records

Show me a short plan (at most 15 lines), then build:
1. `docs/security-status.md`: SR-01 to SR-21 with proof
2. CSP and headers, upload tests, log scan
3. Retention jobs, deletion, data copy
4. ZAP against staging or local
5. Image and package scans

Write tests together with the code.

Done when, each shown by a command and its output:
- No open critical or high finding
- Every threat T-01 to T-64 has a test or a written reason
- Deletion test: no personal field left
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
