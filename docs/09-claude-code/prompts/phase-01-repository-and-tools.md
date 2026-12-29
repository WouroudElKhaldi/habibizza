# Phase 1: Repository and tools

**Goal:** Empty but working project; every check runs in CI.

**Needs first:** nothing.

Copy everything below the line into Claude Code.

---

Do Phase 1 ("Repository and tools") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [System architecture](../../04-architecture/repository-structure.md)
- [Decisions ADR-001, 002, 008, 009](../../04-architecture/architecture-decisions.md)
- [Compose and CI](../../08-infrastructure/ci-cd-pipeline.md)

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- Exact versions of Flutter, Riverpod, GoRouter, Dio, Freezed; whether Material is a separate package

Show me a short plan (at most 15 lines), then build:
1. pnpm workspace with the folders in repository-structure.md; Flutter project in `apps/mobile`
2. This package copied to `docs/`, `CLAUDE.md` to the root
3. Shared TypeScript, ESLint and Prettier settings, strict, with module boundary rules
4. Empty dashboard and table page
5. `packages/contracts`: generator for TypeScript and Dart clients, `contracts:check`
6. CI from `ci.yml`, secret scan before commit
7. `packages/fixtures`: fake data as JSON, checked against the schemas in `openapi.yaml`, read by Flutter and by the web pages
8. API folder only as an empty NestJS project with `/v1/health/live`

Write tests together with the code.

Done when, each shown by a command and its output:
- `pnpm install && pnpm dev` and `flutter run` work on a clean machine
- CI is green, and red when a type error is added on purpose
- A fixture with a wrong field fails the check
- TypeScript is 6.0.x
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
