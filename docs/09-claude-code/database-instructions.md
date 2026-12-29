# Database instructions

1. Copy `schema.prisma` and both SQL files from [`07-database`](../07-database/migration-plan.md) into `apps/api/prisma`. Folder names need a timestamp each.
2. `npx prisma@7 validate`, then `migrate deploy` on an empty database, then `migrate diff`. Report every difference before changing anything.
3. Prisma 7 needs a driver adapter (`@prisma/adapter-pg`) and `prisma.config.ts` for the address. Check its current guide.
4. Rebuild the 19 rule tests listed in the Phase 7 prompt as Jest tests.
5. Names in the database are snake_case, in code camelCase, by `@map`.
6. New CHECKs, partial indexes and triggers go in SQL, with a test that proves they refuse.
7. Raw SQL only for locking, atomic counters, reports and search. Always the tagged form.
8. Turn on query logging in tests and fail when an endpoint passes its number of queries.
