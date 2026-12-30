# Till, payments and refunds: how to use them

Phase 12, first half, 30 December 2026. Rules: `docs/04-architecture/payment-architecture.md`.

## In a module
| You need | Use |
|---|---|
| Change the status of an order | `moveOrder(db, id, to, by, how)` from `modules/orders/move.ts`. The only place that writes it. It saves status, version, history, audit and the live event together |
| The order as the rules see it, locked | `lockOrder(db, id)` |
| A payment for a new order or a part of a bill | `payments.start({ orderId }, method, amount, currency)`, inside the transaction that saves the order. Its answer is `PaymentStart` of the contract |
| Give everything back after a cancel or reject | `books.giveBackOrder(orderId, reason)`. Cash leaves the drawer that took it, Whish goes to the worker |

An order that pays in cash also has a payment from the start, `PENDING`. Taking the money completes it.

## For the screens
- **Drawer:** `expectedCash` is `null` until it is counted, except for `audit.read`. Taking out more than there is, is not refused: a refusal would tell the sum. It can be below zero, when more pounds were handed out than came in.
- **Opening:** the server remembers what the drawer before was counted at, and writes a difference into the list of changes.
- **Cash:** `changeCurrency` USD, or none: whole dollars, the rest in pounds. LBP: all in pounds. 422 with `rateOfToday` means that somebody must confirm the rate first; sending the same rate again is enough.
- **Our own Whish QR code:** `GET /staff/branches` gives its text as `whishQrText` to who may take money, else `null`. The guest pays, you see the money on the restaurant's account, then `POST /staff/payments/qr` with `orderId` or `billShareId`. A payment that waited for cash becomes this one. No drawer is needed. Not for deliveries.
- **A forgotten drawer:** `POST /staff/cash-shifts/{id}/close` with the count and a `reason`, by somebody with `refunds.approve`, never for the own drawer (`SAME_PERSON`). `NO_OPEN_SHIFT`: it was counted meanwhile. The list of changes says `cash.closedFor`, with who counted and why.
- **While the guest pays on the phone** cash and the QR code are refused with `SHARE_LOCKED`.
- **Whish:** open `redirectUrl` in the browser. When it closes, ask `GET /payments/{id}`. Never show "paid" because the browser came back.
- **Refunds:** `SAME_PERSON` when who asked also approves. `NO_OPEN_SHIFT` when neither of the two has an open drawer in that branch; the request then stays open. `PROCESSING` means that Whish is working on it or that somebody gives it back by hand.
- **Live events of a branch:** `payment.captured`, `payment.failed`, `payment.alarm`, `refund.requested`, `refund.done`, `cash.difference`. Orders: `docs/team/orders.md`.

## On a developer's computer
Whish is pretended: a page with four buttons (pay, refuse, pay one cent less, Whish is away). Its payments are files in `infra/local/whish`. Production refuses to start with it.

## Not there yet
- The real Whish and a card company.
- The daily comparison at 4 in the morning.
- Guests without an account cannot read their payment yet, because their token comes with the basket.
