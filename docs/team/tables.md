# Tables: how to use them

Phase 13, second part, 30 December 2026. Rules: BR-40 to BR-47.

## For the page behind the QR code
- `GET /tables/{qrToken}` before joining: which table, open or not, how many sit there. Never names.
- `POST /tables/{qrToken}/join` answers `guestToken`. Keep it and send it as `X-Table-Token`, also when joining again: the same phone then comes back to the same party.
- The first guest needs no code. The next ones get `JOIN_CODE_REQUIRED`; the code stands on the phones of the others. Ten wrong codes in ten minutes: `RATE_LIMITED`.
- A name that is there already: `displayName`, `taken`.
- Every change of the basket, a round, a call or a payment sends `table.updated` on `GET /table-session/events`. Load the party again; the event carries no names.
- `SESSION_CLOSED` on any call: the party is over. Show "thank you", not an error.

## Rounds
- Everybody changes only their own dishes. Anybody sends the whole basket.
- After sending there is a new basket whose version goes on, so an old phone gets `CART_VERSION_CONFLICT` and not somebody else's dishes.
- The first round waits for the waiter when the branch wants that. A party that a waiter opened, or that the staff typed a round for, is approved.
- A round is on the bill when it is approved, not before.

## The bill
- `lineTotalMinor` of a dish holds its part of tax, service and discount. All dishes together are the bill, to the cent.
- A share keeps its dishes for 10 minutes, for cash and the restaurant's own QR code 30. Making a new one replaces the guest's unpaid one.
- Late is not lost: paying still works as long as nobody else took the dishes. Otherwise `ITEM_ALREADY_CLAIMED`.
- `SHARE_LOCKED`: paid, or Whish is working on it.
- Cash: the guest chooses it, the waiter gets a call of type `CASH` with `shareId`, the till takes it with `POST /staff/payments/cash`. The call then ends by itself.

## For the staff
- Closing with money owed: `orders.adjust` and a `reason`. The amount goes into the list of changes.
- Closing drops a round that nobody approved. Other dishes count as served.
- A guest without a phone: `POST /staff/table-sessions/{id}/guests`, then a share or dishes in their name.
- Taking a dish off, a gift, a discount: `docs/team/orders.md`, "Corrections after ordering". A gift stays on the bill for 0.

## Not there yet
The restaurant's setting "pay before the kitchen starts" (`tables.payAt`): the server knows it but does not wait for the money.
