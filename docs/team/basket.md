# Basket, offers and delivery: how to use them

Phase 11, 30 December 2026. Rules: BR-01 to BR-24 in `docs/02-product-specification/business-rules.md`.

## In a module
| You need | Use |
|---|---|
| The basket for a new order: locked, priced again and complete | `baskets.forOrder(cartId, version, place?)` from `modules/cart/baskets.ts`, inside the transaction that saves the order. `place` is needed for a delivery |
| Prices for an order typed by the staff | `baskets.lines(branchId, items)`, then `baskets.sum(lines, terms)`. No saved basket is needed |
| The basket of a table | `baskets.add`, `edit`, `drop` and `shown`, with the id of the table's basket and of the guest. Everybody changes only their own dishes |
| Use up a code | `promotions.redeem({ couponId, orderId, userId, phone, discountMinor })` in the same transaction, after the order is saved |
| Give a code back after a cancel or reject | `promotions.giveBack(orderId)`. Twice does no harm |
| Check an address typed for one order | `checkAddress(body)` from `modules/addresses/addresses.ts` |

`forOrder` refuses with `CART_VERSION_CONFLICT`, `CART_EMPTY`, `ITEM_UNAVAILABLE`, `COUPON_INVALID`, `OUT_OF_ZONE` or `BELOW_MINIMUM`. Left to the order: opening hours, the way to pay, the cash limit, and comparing the total with what the guest saw (`PRICE_CHANGED`). Afterwards the order sets the basket to `CONVERTED`.

Its lines are named like the columns of `order_items`, and their `choices` like those of `order_item_customizations`. `quote` has the sums of the order; `quote.offers` are the offers that counted.

## For the screens
- **Guest without an account:** `guestToken` comes once, with the first `POST /carts`. Send it as `X-Guest-Token`. After sign-in send it to `POST /carts/merge`.
- **Versions:** every change of lines sends `cartVersion`. With an old one the answer is 409, and `details.cart` is the basket as it is now.
- **Ran out:** the line stays with `isAvailable: false`. It can be lowered or removed. `missing` on the line names what ran out. So does `ITEM_UNAVAILABLE`: `details.missing` when adding, and `details.items` (`id`, `guestId`, `missing`) when ordering.
- **Codes:** `COUPON_INVALID` has `details.reason`: `unknown`, `notStarted`, `ended`, `usedUp`, `alreadyUsed`, or `minimum` with `needMinor`. A code that stops fitting stays in the basket without a discount.
- **Delivery fee in the basket:** to the customer's default address when the branch goes there. Otherwise the highest fee of the branch, so that nobody pays more at the end than was shown.
- **Areas:** a branch without drawn areas delivers in a circle. With areas only they count, and the highest `priority` wins.
- **Old baskets:** hidden after 30 days, and taken away by the worker once an hour (`dropOld`). Baskets with an order, and those of a table that is still open, stay.

## Not there yet
- Orders use this from phase 13 on.
