# Database, second round: what the finished screens need

29 December 2026. Compared: `packages/fixtures/src/types.ts`, `floor.ts` and `branches.ts` with `apps/api/prisma/schema.prisma`. One new migration, never a change to the two that exist. Every new rule gets a test that proves it is refused.

## Already there, use it as it is
Branches with hours, pause, cooking time and place; stock per branch; roles limited to a branch (`user_roles.branch_id`); tables, parties, guests, shares; coordinates of a customer's address.

## To add
| # | Where | What | Why |
|---|---|---|---|
| 1 | `restaurants`, `branches` | `name_ar`; for a branch also `address_line_ar` and `email` | Everything is shown in English and Arabic; Contact us shows each branch's own phone, email and address |
| 2 | `branches` | `delivery_km`, `delivery_fee_minor`, `min_order_minor`, `cod_limit_minor`, `accept_timeout_min` | Delivery is a circle around the branch (ADR-023), and each branch sets its own. Leave `delivery_zones` in place for later; the circle counts while a branch has no zone |
| 3 | `branches` | `is_active` starts as false | A new branch is hidden until the owner shows it |
| 4 | New `floor_plans` | One row per branch: `branch_id` (unique), `version`, `floors` as JSON, who and when | The plan is saved whole with a version number (ADR-024). Shape: `Floor` and `Spot` in `floor.ts` |
| 5 | `dining_tables` | `area` and `layout` go: both come from the plan. A table on the plan must be of the same branch | One truth. The API checks the JSON, a test proves it |
| 6 | `payment_method` | `WHISH_QR` | The owner's own Whish QR code, confirmed by staff |
| 7 | `service_request_type` | `CASH`, with an optional share | "Call the waiter to pay in cash" is its own request, for one share of the bill |
| 8 | `cart_items`, `order_items` | The second pizza of a half and half. On the order also its name at that time | Gap 2. Price rule: `packages/fixtures/src/pricing.ts` |
| 9 | `order_items`, `order_item_customizations` | Arabic names next to the English ones, and allergens and halal at order time | The kitchen and the receipt show them, also after the menu has changed |
| 10 | `customization_options` | Nothing new if every option with food in it has an ingredient: tags and allergens come from there. Check it in the seed with a test | Gap 1, the halal mark follows a changed pizza |
| 11 | `audit_logs` | `branch_id`, empty for what counts everywhere | The change list can be read per branch |
| 12 | `home_section` type | `best` | Gap 7 |
| 13 | Seeds | Three branches: Beirut, Tripoli, Jbeil, with the plans, tables and people of `packages/fixtures` | The demo shows the same restaurant as the screens |

## Rules the database must refuse
1. A second plan for one branch, and saving over a newer version.
2. A payment, share or order of a table in another branch than the order itself.
3. No active branch left. (A trigger, or a check in the API with a lock: say which and why.)
4. A second owner. There is exactly one (ADR-026).

## Open, with the answer to use until the owner says otherwise
- `approve_first_round` is per branch in the database and one setting for all on the screens. Keep the column and write the same value to all branches.
- `staff_profiles.branch_id` holds one branch, a person may have several. The rights come from `user_roles`; treat the profile's branch as "usual place" only.
- Prices are the same in every branch.
- Order numbers are unique over all branches, as they are now.
