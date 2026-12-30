# Sign-in and permissions: how to use them

Phase 9, 29 December 2026. Rules: `docs/04-architecture/authentication.md` and `authorization-matrix.md`.

## In a module
| You need | Use |
|---|---|
| A new route | `route(Controller, 'method', 'GET /staff/orders')`. Cookie, CSRF, permission and fresh sign-in are checked before your method, from the contract |
| The member of the staff who asks | `me()` from `modules/access/access.ts` |
| The customer who asks | `customer()` |
| One record of a branch | `mustBeIn('orders.read', order.branchId)`. Another branch looks like `NOT_FOUND` |
| A list | `branchFilter('orders.read', query.branchId)`: the branches to show, `undefined` for all |
| An extra permission inside a route | `may(me().access, 'payments.take', branchId)` |

Permissions are read with every request, so a change works at once. There is no cache.

## For the screens
- `POST /auth/login` with the right password but an unconfirmed address: `INVALID_CREDENTIALS` with `details.emailNotVerified`. Ask for the code again.
- 401 `SESSION_EXPIRED` on any call: renew once with `/auth/refresh`, then repeat. 401 `TOKEN_REUSED` or a second 401: show the sign-in page and keep the basket.
- Staff: 403 with `details.reason: "SIGN_IN_AGAIN"` means a full sign-in, not a missing right.
- After a reload the dashboard gets its `csrfToken` from `GET /staff/me`.
- The link in the letter to new staff opens `/welcome#<ticket>` on the dashboard. It takes the ticket out of the address bar at once and sends it to `POST /auth/password-reset`.

## On the dashboard
- `src/signin`: email and code, forgotten password, PIN. `src/lib/tablet.ts` keeps the token of a paired tablet in this browser; only `tabletApi` sends it.
- `src/lib/example.ts` decides once per page load whether a window plays the example. `fromServer` is the answer, `hasServer` says whether there is a server at all.
- How to start and get in: [start](start.md).

## The first owner
`pnpm --filter @hbz/api owner:create owner@example.com "Full Name"` prints a link that works once, for a day. It works once; there is exactly one owner.

## On a developer's computer
Letters are files in `infra/local/mail`. Nothing is sent. Production refuses to start until a real sender exists.

## Decided here
- A PIN never changes people, roles, devices, settings or refunds.
- Whoever edits a person must have every permission that this person has. Otherwise a new address or a reset would hand over an account with more rights.
- A phone number that somebody else has is left out at registration without a word, because an answer would tell who is a customer.
- Obvious passwords are refused here. The public list of leaked passwords is not asked: it would send a part of each fingerprint to another company.
- When an account is deleted, name, number and address leave its finished orders at once.
