# Phase 14: phone app and table page on the real server

30 December 2026. Work list for `apps/mobile` and `apps/table` (session B). The dashboard and the website are done. The rules are in `docs/09-claude-code/prompts/phase-14-connect-the-design-to-the-server.md`: the look does not change.

## How
- As on the dashboard: with a server address the app asks the server, without it everything stays pretend. The browser tests use the pretend restaurant, so it has to keep working.
- One screen at a time, each its own commit. After each: English and Arabic, no line in the console, and what the screen says when the server is away.
- The price always comes from the server. The app never adds up what somebody pays.
- An order and a payment are sent with an `Idempotency-Key`, and with the same key when they are sent again.
- After paying, ask `GET /payments/{id}`. Coming back from the payment page proves nothing.

## Order of work
| # | Screen | Endpoints |
|---|---|---|
| 1 | Menu, dish, search, branches | `GET /menu`, `GET /branches` (read only, no account needed) |
| 2 | Builder: the price before it is in the basket | `POST /menu/price` |
| 3 | Basket and codes | `/carts`, `/carts/current`, its `items` and `coupon` |
| 4 | Sign in with a code | purpose `SIGN_IN` (being built), `POST /auth/refresh`, `POST /auth/logout`, `POST /carts/merge` |
| 5 | Checkout | `/me/addresses`, `POST /delivery/quote`, `GET /branches/{id}/slots`, `POST /orders`, `POST /orders/{id}/payments`, `GET /payments/{id}` |
| 6 | Tracking and past orders | `GET /orders`, `GET /orders/{id}` and its `events`, `cancel`, `reorder`, `reviews` |
| 7 | At a table, app and table page | `GET /branches/{id}/plan`, `/tables/{qrToken}` and `join`, `/table-session` with `items`, `rounds`, `requests`, `shares`, `events` |
| 8 | Me | `/me`, `/me/favorites`, `POST /support/tickets`, delete my account |

## Missing on the screens
- The line about the terms before the code is sent (the server asks for it): done in `SignIn.tsx`. **The texts are missing**: there is no page with the terms or the privacy policy yet (`docs/OPEN-DECISIONS.md` 18), so the line has no link. The app cannot go to real customers before they exist.
- Signed-in devices, and ending one (`/auth/sessions`), FR-03: the screen is there (`me.tsx`, `me.devices`), with pretend devices.
- The receipt of an order (`GET /orders/{id}/receipt`), FR-26: the screen is there (`src/order/Receipt.tsx`, a button on the page of the order as soon as money was taken).
- Dishes for you (`GET /me/recommendations`), FR-10: the row is on Home, chosen by the same rule as on the server (`src/menu/forYou.ts`). Somebody without a delivered order gets an empty list: then the row is not shown.
- Messages about my orders (`GET /me/notifications`, `POST /me/notifications/read`), with the number of new ones; a tap opens the order (`orderId`): the screen is there (`app/messages.tsx`, the number on the tab Me), with the same words as on the server (`src/me/messages.ts`).
- A copy of my data (`POST /me/export`) belongs to phase 16, push to phase 15 (it needs a Firebase project of the owner).
