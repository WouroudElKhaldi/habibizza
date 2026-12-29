# Phase 19: Servers and releases

**Goal:** Staging, then production.

**Needs first:** phase 16, 18.

Copy everything below the line into Claude Code.

---

Do Phase 19 ("Servers and releases") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Guide](../../08-infrastructure/deployment-guide.md)
- [Backup](../../08-infrastructure/backup-and-recovery.md)
- [Monitoring](../../08-infrastructure/monitoring-and-logging.md)
- [Checklist](../../05-security/infrastructure-checklist.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- Hosting, domain, store accounts

Show me a short plan (at most 15 lines), then build:
1. Images built, scanned, run without root
2. Staging with automatic release
3. Production files and steps, run by the owner
4. Backups and restore drill
5. Alerts, each one caused once
6. App builds for TestFlight and Play internal test

Write tests together with the code.

Done when, each shown by a command and its output:
- Going back to the last version takes under 5 minutes, timed
- Restore drill under 1 hour, timed
- Checklist ticked with proof
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
