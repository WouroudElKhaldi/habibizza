# Repository structure

```
pizzeria/
  CLAUDE.md                 Rules for Claude Code
  docs/                     This package, unchanged
  apps/
    api/                    NestJS: src/modules/*, src/common, src/worker.ts, prisma/
    dashboard/              Next.js, staff
    table/                  Next.js, QR page
    mobile/                 Flutter
  packages/
    contracts/              openapi.yaml and generated TypeScript client
    tokens/                 tokens.json, build to CSS and Dart
    ui/                     Shared React components
    config/                 TypeScript, ESLint, Prettier settings
  infra/                    Compose, Dockerfiles, Caddy, backup scripts
  tests/
    e2e/                    Playwright: dashboard and table
    load/                   k6
  scripts/                  Development helpers
  .github/workflows/
```

## Boundaries
| From | May import |
|---|---|
| `apps/*` | `packages/*`, never another app |
| `packages/ui` | `packages/tokens` |
| `packages/contracts`, `packages/tokens`, `packages/config` | nothing here |
| API module | Other modules' exported service only |
| `*.rules.ts`, Flutter `domain/` | No framework, no database, no network |

ESLint boundaries and a Dart import lint check this in CI. No folder deeper than 5 levels under `src`. Make a shared package only when two apps really use it.
