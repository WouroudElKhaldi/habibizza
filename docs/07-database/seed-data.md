# Seed data

| Set | Where it runs | Content |
|---|---|---|
| Base | Everywhere, can run again safely | 37 permissions, 8 roles from [`seed-roles.json`](seed-roles.json), settings, built-in theme |
| Catalogue | On request, everything switched off | 326 ingredients and 195 pizzas from [`catalogue.json`](../10-pizza-catalogue/catalogue.json) |
| Demo | Local and staging only | 1 branch, 12 tables, 16 pizzas, staff for each role, orders in every state, one table of four with a half-paid bill |
| Load | Load test only | Baseline sizes from [non-functional requirements](../02-product-specification/non-functional-requirements.md) |

- The seed refuses to run Demo or Load when `NODE_ENV=production`.
- Base and Catalogue only add what is missing, so they never undo what the owner or the chef changed. The one exception: the owner role always gets every permission.
- Catalogue pizzas have no price yet. Demo switches on the pizzas it needs, whether Catalogue ran or not. A second Demo changes nothing, because orders cannot be deleted.
- Load needs an empty database of its own and takes about 80 seconds and 280 MB.
- Whish has no row in `settings`: `PAYMENT_WHISH_MODE` decides it, and production refuses to start on a pretend payment.
- **Not built yet (phase 9):** the first owner is made by `pnpm api owner:create`, which prints a one-time link. No default password exists.
- Demo prices follow the video: M $14 to $16, L +$4, extras $1 to $3, delivery $2.
