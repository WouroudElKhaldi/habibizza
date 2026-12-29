# Phase 9: Sign-in and permissions

**Goal:** Customers, guests, staff, devices, dynamic roles.

**Needs first:** phase 8.

Copy everything below the line into Claude Code.

---

Do Phase 9 ("Sign-in and permissions") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Authentication](../../04-architecture/authentication.md)
- [Values](../../05-security/authentication-specification.md)
- [Matrix](../../04-architecture/authorization-matrix.md)
- [Roles](../../02-product-specification/user-roles.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- SMS sender for Lebanon

Show me a short plan (at most 15 lines), then build:
1. Modules auth, users, access
2. All endpoints under Authentication, Users, Staff access, People and permissions
3. Refresh rotation with reuse detection
4. TOTP, recovery codes, paired devices, PIN
5. `AccessService.can()` with branch limits and personal exceptions, 5-second cache
6. `owner:create` command
7. Generated tests: role matrix, two users, extra fields, unmarked routes

Write tests together with the code.

Done when, each shown by a command and its output:
- AC-01, AC-14, AC-15, AC-20 pass
- Old refresh token after 31 s ends the session
- A manager cannot give `roles.manage`
- The last owner cannot be suspended
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
