# Order lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> CONFIRMED: staff accept
  PENDING --> REJECTED: staff, or no answer in time
  PENDING --> CANCELLED: customer
  PENDING --> PAYMENT_FAILED: provider says failed
  PAYMENT_FAILED --> PENDING: customer retries
  PAYMENT_FAILED --> CANCELLED: 15 min passed
  CONFIRMED --> PREPARING: first dish in the oven
  CONFIRMED --> CANCELLED: customer or staff
  PREPARING --> READY: all dishes ready
  PREPARING --> CANCELLED: staff with orders.cancel
  READY --> OUT_FOR_DELIVERY: rider picked up
  READY --> PREPARING: kitchen took a dish one step back
  READY --> DELIVERED: collected or served
  READY --> CANCELLED: staff with orders.cancel
  OUT_FOR_DELIVERY --> DELIVERED: code accepted
  OUT_FOR_DELIVERY --> CANCELLED: failed delivery
  REJECTED --> REFUNDED: full refund done
  CANCELLED --> REFUNDED: full refund done
  DELIVERED --> REFUNDED: full refund done
```

Every other change is refused with `ORDER_STATE_INVALID`.

| Change | Who | Condition |
|---|---|---|
| create → PENDING | customer, guest, table, staff | cart valid, price confirmed |
| → CONFIRMED | `orders.accept`; automatic for tables after the first approved round, and for orders typed by staff | online payment captured, if online |
| → REJECTED | `orders.accept`, system | refund starts by itself if paid |
| → CANCELLED | customer: BR-32. Staff: `orders.cancel` | reason needed |
| → PAYMENT_FAILED | system only | provider status checked |
| → PREPARING, READY | system, from dish stages (`kitchen.progress`) or `orders.progress` | |
| READY → PREPARING | system, from a dish stage one step back (`kitchen.progress`) | within 5 minutes, not yet with a rider, collected or served |
| → OUT_FOR_DELIVERY | assigned rider, `orders.progress` | delivery orders only |
| → DELIVERED | rider with code, `orders.progress`, `tables.serve` | |
| → REFUNDED | system only | whole captured amount returned |

## Dish stages
`QUEUED → OVEN → SLICE → PACK → READY → SERVED`. Stations without an oven go QUEUED → READY. PACK is shown as "Box" or "Plate". One step back is allowed for 5 minutes.

## One dish taken off
The whole order is calculated again from the dishes that are left, at the prices they were ordered at. A percentage counts on the new subtotal. A discount with a minimum falls away when the new subtotal is below it. Money already paid above the new total becomes a refund request; it is never moved to another guest's part.

## A round of a table is cancelled
Like a dish that is taken off: not while somebody pays a part of it (`SHARE_LOCKED`), parts whose time is over end, and what guests paid for the round becomes a refund request for each of them.

## Half and half
Both halves have the same size. The dearer half sets the price, and what is added is paid once. Halal, allergens and stock follow both halves.

## What people read
| Status | Delivery | Pickup | Table |
|---|---|---|---|
| PENDING | Waiting for the restaurant | same | Waiting for the waiter |
| CONFIRMED | Order placed | same | Sent to the kitchen |
| PREPARING | In the oven / Slicing / Boxing it up | same | In the oven / Slicing / Plating |
| READY | Waiting for the rider | Ready to collect | Coming to your table |
| OUT_FOR_DELIVERY | On its way | none | none |
| DELIVERED | Delivered | Collected | Served |

## Technique
One function `transition(order, to, actor)` in `orders.rules.ts` holds the table above. The update runs as `UPDATE … WHERE id = ? AND version = ?`, and writes history, outbox event and audit in the same transaction. No other code sets `status`.
