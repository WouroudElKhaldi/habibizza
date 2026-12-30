# Payment architecture

## Adapter
```ts
interface PaymentProvider {
  createPayment(p: { paymentId; amountMinor; currency; returnUrl; callbackUrl }): Promise<{ redirectUrl; reference }>;
  getStatus(reference): Promise<{ status: 'CAPTURED'; amountMinor; currency } | { status: 'PENDING' | 'FAILED' | 'REFUNDED' | 'UNKNOWN' }>;
  refund(p: { reference; refundId; amountMinor }): Promise<'SUCCEEDED' | 'PROCESSING' | 'NOT_SUPPORTED' | 'FAILED'>;
}
```

## Online payment
```mermaid
sequenceDiagram
  participant C as Customer
  participant S as API
  participant W as Whish
  C->>S: POST /orders (Whish)
  S->>S: transaction: order, payment PENDING, history, outbox
  S->>W: create payment with our payment id
  W-->>S: link
  S-->>C: link
  C->>W: pays
  W-->>S: callback (not trusted)
  S->>W: what is the status?
  W-->>S: success
  S->>S: transaction: lock payment, CAPTURED once, outbox
  S-->>C: live update
```

## As built
`apps/api/src/modules/payments`. Only a pretended Whish exists; the real one waits for their document and test account.
- The app gets a link to **our own** address, `/pay/<ticket>`. When the guest opens it, the server asks the provider for its page and sends the guest there. So no provider is called inside the transaction that saves the order, and tapping twice makes one payment.
- `/pay/<ticket>/back` is where the guest returns, `/pay/<ticket>/told` is what the provider calls. Both only make the server ask, at most once in 2 seconds.
- The worker asks every 5 seconds for 3 minutes, every 30 seconds up to 30 minutes, then every 10 minutes. After 30 minutes an unfinished link is over (`EXPIRED`); "unknown" is not, and the staff is told once. Closed payments are still asked about every hour for 2 days, because of money that comes late.
- Late money goes back by itself. When the order was already paid by another payment, the late one stays `CANCELLED` with `LATE_MONEY`, and has its refund.
- An alarm is a line in the list of changes (`payment.alarm.…`: `amount`, `late`, `unknown`, `by-hand`, `refund-failed`), a live event for the branch and a line in the log.
- A wrong amount or currency (`AMOUNT_MISMATCH`): what arrived is saved and stands in the alarm and in the list of payments (`toSendBack`). Until it is back, nobody can pay in another way (`WRONG_AMOUNT`), or the guest could pay twice. Somebody with `refunds.approve` sends it back outside of this system and confirms the same sum with a reason. Then the payment is `FAILED` with `AMOUNT_RETURNED` and can be tried again. When the order is cancelled first, the staff is told once more (`by-hand`).
- Every notice to `/payments/webhook/{provider}` is refused until a provider exists that signs.
- Cash with pounds needs a rate that somebody confirmed today. The day of the till ends at 4 in the morning. Otherwise: `VALIDATION_FAILED`, field `tendered`, rule `rateOfToday`. A refund uses the newest rate, also an old one: it is only the rest below one dollar, and the rate is saved with it.
- A refund that still waits for a second person goes out with the rest when the order is cancelled or rejected.

## Whish: what we know, and how sure we are
| Fact | Source | Trust |
|---|---|---|
| Create returns a link; status is asked separately | Several public code projects | Good |
| Sent once, no repeat; none when a link expires | README of the unofficial `whishpay-sdk` | Medium |
| Anyone can request your callback address | same | Medium |
| One reference is one payment; repeat only with the same data | same | Medium |
| Refund only from registered server addresses, not proven | same | Low |
| Public projects show two different sandbox and live addresses | GitHub | **Conflicting. Ask Whish** |

The official specification PDF could not be opened. **Before Phase 12, get the current document and test account from Whish.** Do not write the adapter from this table.

## Cards
Lebanese merchants commonly use a local gateway such as Areeba. One local source says Stripe does not support businesses registered in Lebanon. Choose the provider first, then write the adapter. Rules for any provider: their page collects the card, we never see it, notifications must be signed or checked by status.

## Rules
1. Only `getStatus`, or a signed webhook, can make a payment CAPTURED. Never the app, never a return address.
2. Amount and currency from the provider must equal ours. If not: stop, alert, do not confirm.
3. Lock the payment row, then check the state. A second message does nothing.
4. UNKNOWN is not FAILED. Keep asking.
5. A new try is a new payment row with a new reference, only after the old one is final.
6. Money for something already cancelled is refunded by itself and staff are alerted.
7. Provider calls never happen inside a database transaction.

## Table bill
Bill = rounds − adjustments. Shares cover it. Each share has its own payment, so four people can pay in four ways. Cash: guest asks, waiter confirms, amount goes into the waiter's or cashier's open drawer.

## Cash in two currencies
Bill in USD. The guest may give any mix of USD and LBP. One payment row stores what was given per currency (`tendered`), what was handed back per currency (`change_given`) and the rate. The drawer total per currency is float + given − handed back ± movements. The cashier chooses the change currency; the screen suggests USD notes first, then LBP. Rounding to the nearest 1,000 LBP is a setting.

## Refunds
Request, approval by another person, provider refund. If the provider cannot, staff transfer by hand and type the reference; the refund stays PROCESSING until then. Cash refunds come from an open drawer: that of the person who asked, else of the person who approves, else `NO_OPEN_SHIFT`. When an order paid in cash is cancelled, the money leaves the drawer that took it; if that one is already counted, a line for the manager says that it must be given back by hand.

## Daily check
At 04:00 the worker compares yesterday's captured payments with provider status. Differences go to the manager and to the alert channel.
