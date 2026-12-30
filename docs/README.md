# Pizzeria platform: engineering blueprint

A complete plan for a pizza ordering system: customer app, QR ordering at the table, staff dashboard, server. It is a **plan with tested parts, not a finished app**. Claude Code builds the app from it, step by step.

## Start here
1. Read this page.
2. Answer the first 5 questions in [OPEN-DECISIONS](OPEN-DECISIONS.md).
3. Follow [project initialization](09-claude-code/project-initialization.md).
4. Phases 1 to 5 build the full design with fake data. Phase 6 is **your review**. The backend starts only after your yes.
5. Paste the [Phase 1 prompt](09-claude-code/prompts/phase-01-repository-and-tools.md) into Claude Code.

## What is inside
| Folder | What |
|---|---|
| [01 Reference analysis](01-reference-analysis/video-access-report.md) | The Reel, frame by frame: screens, 26 animations, measured timings |
| [02 Product](02-product-specification/product-requirements.md) | What we build, rules, use cases, tests |
| [03 Design system](03-design-system/design-tokens.md) | Colours, type, components, motion, [every screen](03-design-system/screen-guidelines.md) |
| [04 Architecture](04-architecture/system-architecture.md) | Structure, [decisions](04-architecture/architecture-decisions.md), payments, permissions |
| [05 Security](05-security/threat-model.md) | Threats, requirements, tests |
| [06 API](06-api-specification/endpoint-inventory.md) | 196 endpoints and the OpenAPI file |
| [07 Database](07-database/entity-relationships.md) | 66 tables, SQL, seed |
| [08 Infrastructure](08-infrastructure/deployment-guide.md) | Docker, CI, deployment, backup, monitoring |
| [09 Claude Code](09-claude-code/implementation-roadmap.md) | Rules and 20 prompts, design first |
| [10 Pizza catalogue](10-pizza-catalogue/README.md) | Styles, pizzas, crazy pizzas, ingredients |

## What was checked, and what was not
| Checked by running it | Not checked |
|---|---|
| Video read frame by frame | Sound, and anything the video does not show |
| Prisma schema valid (7.10.1) | Prisma's own migration comparison |
| SQL runs on PostgreSQL 16; 19 rule tests | PostgreSQL 18 |
| OpenAPI file valid | No server exists yet |
| Compose files valid | Dockerfiles, CI file and scripts were not run |
| Contrast of colours | Flutter code snippets |
| Links between documents | Speed goals, prices of services |
| | Whish API: no official document |
| | Arabic texts, recipes, allergens: need a person |
