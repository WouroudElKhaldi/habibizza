# Migration plan

The living files are in `apps/api/prisma`. The copies in this folder show the plan as it was approved and do not change any more.

| File in `apps/api/prisma` | Content |
|---|---|
| `schema.prisma` | Tables, enums, relations |
| `migrations/20261229200000_init` | Tables, enums, foreign keys, indexes |
| `migrations/20261229200100_constraints` | Checks, partial unique indexes, triggers. Written by hand |
| `migrations/20261229230000_new_kinds` | Two new values: pay by `WHISH_QR`, call for `CASH` |
| `migrations/20261229230100_branches_and_tables` | Second round: branch details, floor plans, half and half, Arabic names, and the rules between branches |
| `migrations/20261229233000_jobs_and_limits` | For the base of the server: retries in `outbox_events`, and `rate_limits` |
| `migrations/20261229235000_shares_of_the_whole_price` | A guest may pay a dish with its part of tax and service, which is more than the menu price when tax is on top |
| `migrations/20261229235500_sign_in` | Sessions that belong to one tablet, and recovery codes |
| `migrations/20261229235900_menu_for_the_screens` | Arabic label of a dish, options shown first, which half an ingredient is on, groups that may go on one half |
| `migrations/20261230003000_numbers_of_tables_taken_away` | A table that was taken away stays for its history, and its number is free again |
| `migrations/20261230010000_till` | The till: what was in the drawer before, what rounding kept, and which drawer a cash refund left from |
| `migrations/20261230020000_look_brings_its_first_page` | A look keeps the first page that belongs to it, so that going back brings both back |
| `migrations/20261230030000_terms_of_an_order` | A dish that is taken off is calculated again at the terms of its order, and an answer to a guest is kept |
| `migrations/20261230040000_who_called` | The waiter sees who called and which guests have no phone, and the till lists the parties of a day |
| `migrations/20261230050000_sign_in_by_code` | Two purposes for a code: sign in, and delete the account |
| `grants.sql` | What the users `app`, `migrate` and `report` may do. Runs after every migration |

**Checked on 29 December 2026, on PostgreSQL 18.7, on Windows:** all nine migrations run on an empty database, and the second round also on a first-round database that was full of demo orders. `prisma migrate diff` between the database and the schema is empty. All 66 database tests pass. With the triggers and checks of the second round taken out, 17 of them fail; with only the two locks taken out, the two tests with two people at the same moment fail.
**Not checked:** a managed PostgreSQL, and Linux.

## On your computer, without Docker
The owner wants no Docker. PostgreSQL 18 comes with `pnpm install` as a normal program, listens on 127.0.0.1 only, port 5433 (`LOCAL_DB_PORT` changes it), and keeps its data in `infra/local`, which git ignores.

| Command | What it does |
|---|---|
| `pnpm --filter @hbz/api db` | Starts it, runs missing migrations and prints the address. Ctrl+C stops it, the data stays |
| `pnpm --filter @hbz/api db:seed demo` | Fills it; also `base`, `catalogue`, `load`. Needs `DATABASE_URL` |
| `pnpm --filter @hbz/api db:migrate` | Migrations and rights on any database. `DATABASE_URL` is the address of the user `migrate` |
| `pnpm --filter @hbz/api test:db` | All database tests, about 25 seconds, on a database that they make and remove themselves |

## Second round: what differs from the list, and why
The list is [backend-second-round](../team/backend-second-round.md).

- **Two migrations, not one.** PostgreSQL does not let a new enum value be used in the step that adds it.
- **`accept_timeout_min` moved** from `restaurants` to `branches`; the value was copied, and kept between 2 and 60 minutes like in the contract. `area` and `layout` of `dining_tables` were dropped at once, without the three steps of rule 2, because no version of the app used them yet.
- **Added, because the screens need it:** `cart_items.removed_ingredient_ids` and `order_items.removed_names` (in both languages), and `product_variants.name_ar`.
- **Halal has no default.** `order_items.is_halal` must be given with every dish, and halal together with a reason against it is refused. Dishes from before the column count as "not written down".
- **The last open branch** is guarded by a trigger with a lock on the restaurant, not by the API, so no other way into the database goes around it.
- **One owner** is a trigger too. The role is handed over by changing `user_id` on that one row; deleting the row is refused.
- **The plan** is refused by the database when the version is not exactly one higher, a table is of another branch, or a table stands on it twice. The API still checks the shape of the drawing with `planProblem`.
- **Between branches** the database also refuses money in the till of another branch, and a party that moves to a table of another branch.

## Rules
1. Once merged, a migration is never edited.
2. Expand, move, contract: add the new column, write both, fill old rows in small steps, read the new one, remove the old one in a later release. The old app version keeps working all the time.
3. `SET lock_timeout = '5s'` in every migration. New indexes on big tables with `CONCURRENTLY`, in their own file.
4. The deployment runs migrations before new code, with the `migrate` user.
5. Going back means a new migration forward. Dropping something needs a backup from the same day.
6. CI runs all migrations on an empty database and on a copy of last release's structure with test data.
7. Money and history tables: no `DELETE`, no `DROP`, except by the retention procedure with two people.
