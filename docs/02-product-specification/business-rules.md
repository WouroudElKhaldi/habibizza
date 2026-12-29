# Business rules

## Money
| ID | Rule |
|---|---|
| BR-01 | The server calculates every price. Client totals are only compared, never used |
| BR-02 | Money is whole minor units. Percentages round half up, once per order, at the end |
| BR-03 | Unit price = size price + sum(option price × quantity). "Light" costs the same as normal. "Extra" costs double |
| BR-04 | An option on one half costs half, rounded up to the next minor unit. Half-and-half of two pizzas uses the higher size price |
| BR-05 | Total = subtotal − discount + delivery + added tax + tip + service charge |
| BR-06 | Discounts never reduce tip, tax or service charge, and never go below zero |
| BR-07 | One code per order. It can combine with one automatic promotion. The better order for the customer is used |
| BR-08 | Removing an ingredient does not lower the price |
| BR-09 | Tips start at zero and go to the person, not to the restaurant |
| BR-10 | An order's money never changes after it is made. Corrections are adjustments or refunds |
| BR-11 | LBP cash uses the newest rate at the moment of payment, and the rate is saved with the payment |

## Basket
| ID | Rule |
|---|---|
| BR-20 | Two lines are the same only if product, size, options, halves, amounts, note and guest are the same |
| BR-21 | Every change sends the version it was based on. Wrong version: 409 with the new basket |
| BR-22 | At sign-in the guest basket is merged: same lines add up (maximum 20), others are kept. Guest branch and delivery choice win |
| BR-23 | Baskets are kept 30 days, table baskets until the table closes |
| BR-24 | Prices are refreshed on every read. Baskets store choices, not prices |

## Orders
| ID | Rule |
|---|---|
| BR-30 | States and who may change them: [order lifecycle](../04-architecture/order-lifecycle.md) |
| BR-31 | Unanswered orders are rejected after 10 minutes (setting), and refunded if paid |
| BR-32 | Customers can cancel while PENDING, or CONFIRMED with nothing in the oven |
| BR-33 | Scheduled orders reach the kitchen preparation time + 15 minutes before |
| BR-34 | Guests need a phone confirmed in the last 30 minutes |
| BR-35 | Cash on delivery limit: 100 USD (setting). A phone with 2 refused deliveries must pay online |

## Tables
| ID | Rule |
|---|---|
| BR-40 | One open party per table. Rescanning on the same phone returns to it |
| BR-41 | First round needs waiter approval by default. This stops orders from a photo of the QR code |
| BR-42 | The whole basket is sent as one order. Rounds are numbered |
| BR-43 | A dish can be covered only once. Shared dishes are divided to the cent; the first person takes the extra cent |
| BR-44 | Tax, service charge and discount are divided in proportion to dishes, by largest remainder, so parts always add up |
| BR-45 | A reserved share expires after 10 minutes unless the provider still says pending |
| BR-46 | A table closes only when nothing is owed, or with `orders.adjust` and a reason |
| BR-47 | Codes and scheduled orders are not for tables. Automatic promotions are |

## Kitchen and stock
| ID | Rule |
|---|---|
| BR-50 | An ingredient that is off hides its options, and products that require it |
| BR-51 | Counted stock is taken when the order is made and returned if it ends before the oven |
| BR-52 | Order stage = the slowest dish |
| BR-53 | Due time = order time + preparation time, or the scheduled time |
