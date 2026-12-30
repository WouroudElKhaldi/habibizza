# Security status

30 December 2026. Phase 16, server and website; the phone app follows when it is connected to the server.
**Tested**: a test fails when it breaks. **Open**: not done, with the reason. **At launch**: only a real server can show it.
Tests of the server stand in `apps/api/test`, run with `pnpm test:db`. `tests/unit/security-status.test.ts` checks that no line is missing here and that every file exists.

## What is open

| What | Why | Who |
|---|---|---|
| `sharp` 0.34.5 and `pnpm` 12.8.1 have known faults (high, critical) | Found today with `pnpm audit --prod`. Fixed in 0.35.5 and 12.10.0. Uploads let only PNG, JPEG and WebP through, so the faults in SVG and HEIC cannot be reached | Next installation |
| `domutils` 3.2.2 has known faults (high) | Comes with `react-native-svg`, but only its part for SVGs with style sheets loads it. Nothing in the app imports that part, and the copy of the app for browsers does not contain it (118 files searched) | Look again when `react-native-svg` changes |
| Strict CSP with a nonce | Next.js would have to make every page anew for each visit, and the drawing engine needs WebAssembly. React writes all text as text, and the staff cookie cannot be read by a script. So this is a second lock, not the first | Before launch |
| Nobody is told by email when roles change | It stands in the audit log, and the change needs a full sign-in and permissions that one has | Before launch |
| Leaked passwords are not looked up | Obvious ones are refused, guessing is locked. The look-up asks another company | Before launch |
| Old audit log is not moved away after 24 months | Nothing is that old. History cannot be deleted by the app, on purpose | Before December 2028 |
| How long orders are kept without a name | 10 years stands in the plan. **The accountant has to say** | Owner |
| The reason that a customer types when cancelling stays after the account is deleted | The history of an order can never be changed | Decide with a lawyer |
| ZAP, Trivy, a test by somebody from outside | They need the staging server and its containers | Phase 19 |
| Phone app: safe place for the sign-in, backups, screenshots | The app still works with example data and keeps no sign-in | When it is connected |

## Requirements

| ID | State | Proof |
|---|---|---|
| SR-01 | Tested | `apps/api/test/base/matrix.test.ts`: every staff route with every role; what needs no permission or no sign-in stands there by name. A route without any mark is closed |
| SR-02 | Tested | `tests/unit/no-extras.test.ts`: every request, at every depth |
| SR-03 | Tested | `apps/api/test/base/strangers.test.ts`: every route with an id, ids inside requests, and lists of another branch |
| SR-04 | Tested in part | Argon2id and locks: `apps/api/test/base/customer.test.ts`. Leaked passwords: open |
| SR-05 | Tested | `apps/api/test/base/customer.test.ts`: renewing, an old token after 31 seconds, the end after 180 days |
| SR-06 | Tested | `apps/api/test/base/staff.test.ts`: second step, PIN, a fresh sign-in for people, roles and settings |
| SR-07 | Tested | `apps/api/test/base/customer.test.ts`: same answer, about the same time |
| SR-08 | Tested | `apps/api/test/base/work.test.ts` and `apps/api/test/base/server.test.ts`. A flood is a matter of the proxy: at launch |
| SR-09 | Tested | `apps/api/test/orders/place.test.ts`: a total that changed is refused |
| SR-10 | Tested | `apps/api/test/base/server.test.ts`: 20 requests at once with one key |
| SR-11 | Tested | `apps/api/test/money/payments.test.ts`: paid only after the server has asked |
| SR-12 | Tested | `apps/api/test/db/rules.test.ts`: the database refuses it |
| SR-13 | Tested | `apps/api/test/base/work.test.ts`: the line needs the transaction |
| SR-14 | Tested | `apps/api/test/base/http.test.ts`: no number, token, body or address in the log |
| SR-15 | At launch | Set in `docs/08-infrastructure/Caddyfile`; the server also sends HSTS |
| SR-16 | In part | The server sets its headers itself. Those of the website and the table page are ready and tried; they are saved at the next restart. CSP for scripts: open |
| SR-17 | Tested | `apps/api/test/base/media.test.ts`. An address of its own for pictures: at launch |
| SR-18 | Tested | `apps/api/test/base/settings.test.ts`, and `pnpm lint` looks through every file (`tests/unit/secrets.test.ts`). The whole git history was searched on 30 December 2026: no secret |
| SR-19 | At launch | Written in `docs/08-infrastructure/docker-compose.prod.yml`: no root, read-only |
| SR-20 | Open | See `sharp`, `pnpm` and `domutils` above |
| SR-21 | Open | The phone app is not connected yet |

## Threats

| ID | State | Proof or reason |
|---|---|---|
| T-01 | Tested in part | `apps/api/test/base/customer.test.ts`: waits longer and longer, also when all come at once. Leaked passwords: open |
| T-02 | Tested | `apps/api/test/base/customer.test.ts`: an old token after 31 seconds ends the session and tells the person |
| T-03 | Tested | `apps/api/test/base/customer.test.ts`: known, unknown and staff addresses |
| T-04 | Does not apply | No text messages are sent (ADR-029). Letters: one a minute, five an hour, tested in `apps/api/test/base/customer.test.ts` |
| T-05 | Tested | `apps/api/test/base/staff.test.ts`: only on the tablet, only its branch, never for money pages, five tries |
| T-10 | Tested | `apps/api/test/base/strangers.test.ts` |
| T-11 | Tested | `tests/unit/no-extras.test.ts` |
| T-12 | Tested in part | `apps/api/test/base/staff.test.ts`: nobody gives what they do not have. A letter to the owner: open |
| T-13 | Tested | `apps/api/test/base/matrix.test.ts` |
| T-20 | Tested | `apps/api/test/orders/place.test.ts` |
| T-21 | Tested | `apps/api/test/orders/place.test.ts` and `apps/api/test/base/server.test.ts` |
| T-22 | Tested | `apps/api/test/orders/tables.test.ts`: a replaced code, a closed branch, a token from yesterday |
| T-23 | Tested | `apps/api/test/orders/tables.test.ts` and `apps/api/test/base/strangers.test.ts` |
| T-24 | Tested | `apps/api/test/db/rules.test.ts`: two phones claim one dish at the same moment |
| T-25 | Tested | `apps/api/test/basket/offers.test.ts`: 100 people at once with a code for 10 |
| T-26 | Tested | `apps/api/test/orders/place.test.ts`: a phone with refused deliveries pays online |
| T-30 | Tested | `apps/api/test/money/payments.test.ts`: a forged message changes nothing. The real Whish has not been tried: no contract yet |
| T-31 | Tested | `apps/api/test/money/payments.test.ts`: 10 answers at once |
| T-32 | Tested | `apps/api/test/money/payments.test.ts` and `apps/api/test/db/rules.test.ts`: who asked cannot say yes |
| T-33 | Tested | `apps/api/test/money/cash.test.ts`: counts blind, the sum only afterwards |
| T-34 | Does not apply | No field for a card exists, and unknown fields are refused. The log takes only named values, never a request (`apps/api/test/base/http.test.ts`) |
| T-40 | Tested in part | Little is kept: `apps/api/test/base/retention.test.ts`. The report user sees no personal data: `apps/api/test/db/users.test.ts`. Encrypted disks and a restore: at launch |
| T-41 | Tested | `apps/api/test/base/http.test.ts` and `apps/api/test/base/work.test.ts` |
| T-42 | Tested | `apps/api/test/orders/deliveries.test.ts`: afterwards the rider no longer sees where the guest lives |
| T-43 | Tested | `apps/api/test/orders/deliveries.test.ts`: only between pick-up and arrival |
| T-50 | Tested in part | The staff cookie cannot be read by a script (`apps/api/test/base/staff.test.ts`). The only raw HTML is our own fixed line that sets the theme. Strict CSP: open |
| T-51 | Tested in part | `apps/api/test/base/staff.test.ts`: nothing changes without the CSRF token. No foreign frame: ready, saved at the next restart |
| T-52 | Tested | `apps/api/test/base/media.test.ts`: read by content, written anew, size limits |
| T-53 | Tested | `apps/api/test/menu/offices.test.ts`: unreadable colours are not published, going back works |
| T-60 | Tested | `pnpm lint` in every run, `tests/unit/secrets.test.ts` |
| T-61 | In part | Lock file, only named packages may run install scripts (`pnpm-workspace.yaml`), actions pinned in `.github/workflows/ci.yml`. New versions do not wait 7 days: open |
| T-62 | At launch | Only 80 and 443 are open in `docs/08-infrastructure/docker-compose.prod.yml`. No Redis (ADR-028). To be checked from outside |
| T-63 | At launch | Limits for each person and address are tested (`apps/api/test/base/server.test.ts`). The load test needs a real server |
| T-64 | At launch | Written in `docs/08-infrastructure/backup-and-recovery.md`; a restore must be tried before opening |
