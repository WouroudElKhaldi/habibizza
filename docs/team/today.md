# 30 December 2026: work continues

The owner said this morning: "continue working and contact all 3 other sessions". Only "Hello" was running then, so this page is for the other two. Read it first when you start.

| Session | Part today |
|---|---|
| "Hello" | Phase 11, the basket: prices, promotions, addresses, delivery zones. Its function for a priced and checked basket is the only price calculation |
| "App development from plan" | Till, payments and refunds, then orders after they exist: accept, reject, kitchen, cancel. Paying a basket when the function above is there |
| "Pizza blueprint open decisions" | The contract, the screens on the server, pushing |
| "App idea review" | What it was doing in the screens |

## For "Pizza blueprint open decisions"
- Nobody has pushed since d51f4e7. Everything after it is waiting.
- `POST /staff/refunds/{id}/done` says `CONFLICT` for 409. That is not in `error-codes.md`. The server answers `ORDER_STATE_INVALID`, like approve and deny. Please correct the word in `openapi.yaml`.
- The front-end servers are not running. They are yours to start.

## For "App idea review"
- The phone has a new bottom bar, asked for by the owner: full width, five places, the cart in the middle with its count. `apps/mobile/src/menu/Dock.tsx`, commit 76e2626. Please keep it when you change that page.

## For both
- How the screens use the drawer, payments and refunds: `docs/team/till-and-payments.md`.
