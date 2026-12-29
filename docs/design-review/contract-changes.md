# What the design needs from the API contract

Found while building the screens. Nothing in `openapi.yaml` was changed yet: it changes together with your review.

| # | Gap | Size |
|---|---|---|
| 1 | An option (topping, sauce) has no dietary tags or allergens. Without them the halal mark cannot follow a customised pizza | small |
| 2 | Half and half: `CartItemInput` has no second pizza | medium |
| 3 | Undo in the kitchen, READY back to PREPARING, is missing in the order lifecycle | small |
| 4 | Payment method for your own Whish QR code, confirmed by staff by hand | small |
| 5 | Staff need the part of a bill that another guest is paying right now, so nobody pays twice | small |
| 6 | Voiding one dish must have a fixed rule for discounts. The demo recalculates the whole order | medium |
| 7 | Home section type `best` (best sellers) is missing in `HomeSection` | small |
| 8 | The place of the restaurant and the delivery distance. A pin outside is refused by the server, not by the phone | small |
| 9 | The floor plan: floors with things on them, read by guests without the staff rooms, saved whole with a version number. `DiningTable.area` then comes from the plan | medium |
| 10 | The website's phone, email and address in Settings | small |
| 11 | A cashier (`payments.take`) may close a table that is paid, not only a waiter | small |

Also: the fake data is TypeScript, not JSON files as the design-first rules say, so that prices and halal rules are checked by the compiler.
