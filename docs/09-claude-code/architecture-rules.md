# Architecture rules

| Rule | Checked by |
|---|---|
| Layers and modules as in [repository structure](../04-architecture/repository-structure.md) | ESLint boundaries, Dart import lint |
| A table is used only by its owner module | Test that searches Prisma calls per folder |
| Code equals contract | `pnpm contracts:check` |
| Tokens are generated | `pnpm tokens:check` |
| Every route has a permission mark | Unit test over all routes |
| Matrix equals code | Test made from the [authorisation matrix](../04-architecture/authorization-matrix.md) |
| No provider call in a transaction | Review, and a test helper that throws |
| Change plus outbox in one transaction | `withTransaction()` is the only way to write events |

**Changing a decision:** write a new ADR with reason and cost, ask the owner, then change the code. Never in silence.

**Changing the API:** edit `openapi.yaml` first, generate, then code.
