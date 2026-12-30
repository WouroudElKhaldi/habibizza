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

## Corrections after ordering
`POST /staff/orders/{id}/adjustments` needs `orders.adjust` and always a `reason`. It answers with the order as it is now.
- `VOID`: the dish goes off the ticket and off the bill. If the kitchen has not started, a counted dish can be sold again. Without its last dish the order is cancelled.
- `COMP`: a gift. The kitchen still makes it and the bill shows it for 0.
- `DISCOUNT`: an amount by hand, at most what is owed. Only here a screen sends `amountMinor`.
- For the other two the server calculates: the order without this dish, with the tax, fee and offers of the day it was placed. The order never gets dearer. An amount can be 0.
- `totals.totalMinor` is what is owed now, `totals.adjustmentsMinor` what was taken off. The sums of the order itself never change.
- Paid too much: a refund with status `REQUESTED`. A second person approves it. At a table it goes to who paid that round. What went back already counts, for whatever reason.
- `SHARE_LOCKED`: somebody is paying a dish of this order right now, or this dish is paid. A discount still works after paying.
- Parts of the bill whose time is over end with a correction, so that nobody pays the old price. Whish money that comes later for such a part goes back completely.
- `PAYMENT_FAILED` cannot be corrected: it is paid another way first, or cancelled.
- When an offer falls away with a dish, a guest who has paid may see their own dish open again for the difference. The table together never pays more.
- Two people can each enter a discount for the same complaint. Show `totals.adjustmentsMinor` next to the form.

## In a module
- `endOrder(ending, id, 'CANCELLED' | 'REJECTED', by, reason)` ends an order completely: payments, refund, code, stock, delivery.
- `takeStock` and `returnStock`: counted dishes. A half and half counts one of each. Nothing comes back once the kitchen has started.
- The worker refuses orders that nobody answers and cancels those not paid within 15 minutes.

