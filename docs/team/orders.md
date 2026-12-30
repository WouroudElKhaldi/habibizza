# Orders: how to use them

Phase 13, first part, 30 December 2026. Rules: `docs/04-architecture/order-lifecycle.md`.

## For the phone and the website
- **Placing:** `POST /orders` with the version of the basket and the total that the guest saw. Another total: `PRICE_CHANGED` with `totalMinor` and the basket as it is now. Show it and let the guest press again.
- **Guests** confirm their email first (`GUEST_CHECKOUT`). The `ticket` goes in as `guestTicket` and lives for 30 minutes.
- **Following:** a guest gets `trackingToken` once. Keep it and send it as `X-Guest-Token` for that order. The token of the basket works too, until a new basket is started.
- **Press twice:** send the same `Idempotency-Key` again and the same order comes back.
- **Pay online:** open `payment.redirectUrl`. The restaurant sees the order as payable work only when the money is confirmed.
- **Why a way to pay is refused** (`paymentMethod`): `fulfilment`, `cashLimit`, `onlineOnly` (two refused deliveries).
- **Closed:** `BRANCH_CLOSED` with `opensAt`. A later time must be one that the branch offers, or it is `notOffered`.

## For the dashboard
- `GET /staff/orders/events` and `GET /orders/{id}/events` send `order.updated` with `{ orderId, status, version }`. Ask for the order again; the event carries no private data.
- `POST /staff/orders/{id}/status` needs the version on the screen. It moves only PREPARING, READY, OUT_FOR_DELIVERY and DELIVERED. The dishes follow.
- The kitchen moves dishes, not orders. The order follows its dishes.
- `POST /staff/orders` starts the kitchen at once, except when the guest pays with the restaurant's own QR code: it waits for "confirm".
- A table order needs `tableSessionId`, never a payment method. It gets the next round number and approves the party.

## The same again
`POST /orders/{id}/reorder` puts the dishes into the basket at the prices of today. What is in the basket stays, and same lines add up. `skipped[].reason`: `unavailable` (not today), `changed` (not like this any more, or something that was left out cannot be found), `basketFull`.

## In a module
- `endOrder(ending, id, 'CANCELLED' | 'REJECTED', by, reason)` ends an order completely: payments, refund, code, stock, delivery.
- `takeStock` and `returnStock`: counted dishes. A half and half counts one of each. Nothing comes back once the kitchen has started.
- The worker refuses orders that nobody answers and cancels those not paid within 15 minutes.

## Not there yet
Taking a dish off or giving a discount after ordering.
