# Entity relationships

Diagrams: [ERD](../04-architecture/database-erd.md). Columns: [data dictionary](../04-architecture/data-dictionary.md).

## The ideas behind the model
1. **Live menu and sold history are separate.** `order_items` copies names and prices. The link to the product is only for "Order again" and may become empty.
2. **Orders never change their money.** Corrections: `order_adjustments`. Money back: `refunds`.
3. **A payment pays one thing**: an order or a bill share. PostgreSQL checks that exactly one is set.
4. **A basket has one owner**: customer, guest token or table party.
5. **A dish at a table knows its guest**, by link and by copied name.
6. **Ingredients connect the kitchen to the menu.** Off in one place, off everywhere.
7. **Roles are data**, with personal exceptions.

## What happens on delete
| Choice | Used for |
|---|---|
| Restrict | Everything with money or history, and what it points to |
| Cascade | Parts that mean nothing alone: basket lines, sessions, product photos |
| Set null | Links kept for comfort: product of an old order line |

Products, addresses and users are not deleted but marked (`deleted_at`, `status`).
