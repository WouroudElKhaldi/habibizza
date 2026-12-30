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

## Missing on the table page
Read on 30 December 2026: the code of `apps/table` next to the requirements, FR-27 to FR-32 and those that count everywhere. Nothing was run for this list. FR-27 to FR-32 are there, with the pretend restaurant; card payment is left out on purpose (OPEN-DECISIONS 8).

Before real guests:
1. **What is not halal** is only marked on the menu, in the builder and in the basket. It is missing in Our dishes, on the bill and on the receipt. The house rule says: wherever a dish is shown. (`Orders.tsx`, `Bill.tsx`, `Receipt.tsx`)
2. **Large text** has no switch. Only somebody who came from the phone app gets it (`hbz-big`); a guest who scans the code does not. The text does follow the text size set in the browser. (`Header.tsx`, user story FR-06)
3. **Privacy and terms.** The page asks for a name, which is kept for 30 days, and says nothing about it. The texts do not exist yet (OPEN-DECISIONS 18). (`Join.tsx`, FR-11)
4. **The receipt** leaves out how many of each dish, the size, the discount, service, tax added on top, how each part was paid and money given back. "Open the table again" takes it away for good. (`Receipt.tsx`)
5. **A payment that waited over ten minutes**: the sheet stays open and still offers to pay, although the part is free for others by then. The server refunds money that comes too late and wants the guest to be told; there are no words for that. (`Pay.tsx`, BR-45, edge-cases.md)

Smaller:
6. Closed: "We open at {time}" is the agreed text. The page only says that the kitchen is closed. The server sends `opensAt`. (`Join.tsx`, `Menu.tsx`, `Basket.tsx`)
7. A dish that somebody else pays: "{name} is paying for this one" is the agreed text. The page says "Someone". (`errors.ts`)
8. Search looks at names and descriptions, not at ingredients as in the phone app, and there is no filter by price. (`filter.ts`, FR-08, FR-09)
9. Opening hours and contact are nowhere on the page while the table is open. (FR-11)

Possible, but nobody asked for it: rating the dishes, and calling the waiter with a note of one's own (the server takes `OTHER` with a note, and `CLEAN`).
