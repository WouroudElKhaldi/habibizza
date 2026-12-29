# Backend instructions

Read: [modules](../04-architecture/backend-modules.md), [API architecture](../04-architecture/api-architecture.md), [business rules](../02-product-specification/business-rules.md).

1. Start a module with its rules file and tests. Then repository, service, controller.
2. DTO in, DTO out. Never return a Prisma object.
3. Transactions through `withTransaction(fn, { isolation })`. Lock in this order to avoid deadlocks: table session, cart, order, payment, coupon, stock.
4. Money operations use `SELECT … FOR UPDATE` on the row they decide about.
5. Create order, in one transaction: claim the idempotency key; lock cart; check version, branch, zone, stock; quote; compare with `expectedTotalMinor`; redeem coupon with one `UPDATE … WHERE redeemed_count < max`; insert order, lines, history, payment; close cart; outbox; store answer. Then call the provider **outside**.
6. Jobs are safe to run twice. Each has a key, a limit of tries, a growing wait and a place for failed jobs with an alert.
7. Time comes from an injected `Clock`. Tests never sleep.
8. Integration tests use a real PostgreSQL and roll back or use a fresh schema.
9. Log one line per request, one per job. Errors with the request id.
