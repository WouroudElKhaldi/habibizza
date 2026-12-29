# Seed data

| Set | Where it runs | Content |
|---|---|---|
| Base | Everywhere, can run again safely | 37 permissions, 8 roles from [`seed-roles.json`](seed-roles.json), settings, built-in theme |
| Catalogue | On request, everything switched off | 326 ingredients and 195 pizzas from [`catalogue.json`](../10-pizza-catalogue/catalogue.json) |
| Demo | Local and staging only | 1 branch, 12 tables, 16 pizzas, staff for each role, orders in every state, one table of four with a half-paid bill |
| Load | Load test only | Baseline sizes from [non-functional requirements](../02-product-specification/non-functional-requirements.md) |

- The seed refuses to run Demo or Load when `NODE_ENV=production`.
- The first owner is made by `pnpm api owner:create`, which prints a one-time link. No default password exists.
- Demo prices follow the video: M $14 to $16, L +$4, extras $1 to $3, delivery $2.
