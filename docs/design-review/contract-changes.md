# What the design needs from the API contract

Found while building the screens. All of it is in `openapi.yaml` since 29 December 2026. The database half is in `docs/team/backend-second-round.md`.

| # | Gap | Where it is now |
|---|---|---|
| 1 | An option (topping, sauce) has no dietary tags or allergens. Without them the halal mark cannot follow a customised pizza | `Option`, `Ingredient`: `dietaryTags`, `allergens` |
| 2 | Half and half: `CartItemInput` has no second pizza | `otherHalfProductId` in the cart and in staff orders |
| 3 | Undo in the kitchen, READY back to PREPARING, is missing in the order lifecycle | `order-lifecycle.md` |
| 4 | Payment method for your own Whish QR code, confirmed by staff by hand | `WHISH_QR`, `PaymentStart.qrText`, `POST /staff/payments/{id}/confirm` |
| 5 | Staff need the part of a bill that another guest is paying right now, so nobody pays twice | `Bill.reservedMinor`, `paidMinor` per dish |
| 6 | Voiding one dish must have a fixed rule for discounts. The demo recalculates the whole order | `order-lifecycle.md`, "One dish taken off" |
| 7 | Home section type `best` (best sellers) is missing in `HomeSection` | `HomeSection.type` |
| 8 | The place of the restaurant and the delivery distance. A pin outside is refused by the server, not by the phone | `Branch.deliveryKm`, fee and minimum per branch |
| 9 | The floor plan: floors with things on them, read by guests without the staff rooms, saved whole with a version number. `DiningTable.area` then comes from the plan | `/branches/{id}/plan`, `/staff/branches/{id}/plan` |
| 10 | The website's phone, email and address in Settings | `Branch`, `Restaurant`: `nameAr`, `addressLineAr`, `email` |
| 11 | A cashier (`payments.take`) may close a table that is paid, not only a waiter | was already in the contract |

Found while writing it down: nobody could add a branch (`/staff/branches`), staff lists could not say which branch they are about (`branchId`), a guest could not ask to pay cash (`CASH`), and kitchen and bills had no Arabic names. "Without onion" could not be ordered: `removedIngredientIds`, with the list of what can be left out in `Product.ingredients`.

Also: the fake data is TypeScript, not JSON files as the design-first rules say, so that prices and halal rules are checked by the compiler.
