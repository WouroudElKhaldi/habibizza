# Payment architecture

## Adapter
```ts
interface PaymentProvider {
  createPayment(p: { paymentId: string; amountMinor: bigint; currency: string; returnUrl: string }): Promise<{ redirectUrl: string; reference: string }>;
  getStatus(reference: string, currency: string): Promise<'PENDING' | 'CAPTURED' | 'FAILED' | 'REFUNDED' | 'UNKNOWN'>;
  refund(reference: string, amountMinor: bigint): Promise<{ status: 'SUCCEEDED' | 'PROCESSING' | 'NOT_SUPPORTED'; reference?: string }>;
  parseNotification(req: RawRequest): { reference: string; eventId: string; signatureVerified: boolean } | null;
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
