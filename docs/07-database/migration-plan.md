# Migration plan

The living files are in `apps/api/prisma`. The copies in this folder show the plan as it was approved and do not change any more.

| File in `apps/api/prisma` | Content |
|---|---|
| `schema.prisma` | Tables, enums, relations |
| `migrations/20261229200000_init` | Tables, enums, foreign keys, indexes |
| `migrations/20261229200100_constraints` | Checks, partial unique indexes, triggers. Written by hand |
| `grants.sql` | What the users `app`, `migrate` and `report` may do. Runs after every migration |

**Checked on 29 December 2026, on PostgreSQL 18.7:** both migrations run on an empty database. `prisma migrate diff` between that database and the schema is completely empty; the partial indexes and `pg_trgm` do not show up either. The 19 rule tests pass, one of them with two connections at once, and 15 of them fail when the constraints file is taken out (the other 4 are what is allowed, and a rule from the first file).
**Not checked:** a managed PostgreSQL, and Linux.

## On your computer, without Docker
The owner wants no Docker. PostgreSQL 18 comes with `pnpm install` as a normal program, listens on 127.0.0.1 only, port 5433 (`LOCAL_DB_PORT` changes it), and keeps its data in `infra/local`, which git ignores.

| Command | What it does |
|---|---|
| `pnpm --filter @hbz/api db` | Starts it, runs missing migrations and prints the address. Ctrl+C stops it, the data stays |
| `pnpm --filter @hbz/api db:seed demo` | Fills it; also `base`, `catalogue`, `load`. Needs `DATABASE_URL` |
| `pnpm --filter @hbz/api db:migrate` | Migrations and rights on any database. `DATABASE_URL` is the address of the user `migrate` |
| `pnpm --filter @hbz/api test:db` | All database tests, about 25 seconds, on a database that they make and remove themselves |

## Rules
1. Once merged, a migration is never edited.
2. Expand, move, contract: add the new column, write both, fill old rows in small steps, read the new one, remove the old one in a later release. The old app version keeps working all the time.
3. `SET lock_timeout = '5s'` in every migration. New indexes on big tables with `CONCURRENTLY`, in their own file.
4. The deployment runs migrations before new code, with the `migrate` user.
5. Going back means a new migration forward. Dropping something needs a backup from the same day.
6. CI runs all migrations on an empty database and on a copy of last release's structure with test data.
7. Money and history tables: no `DELETE`, no `DROP`, except by the retention procedure with two people.
