# CLAUDE.md

Pizza restaurant platform: Expo (React Native) customer app, Next.js table page (QR), Next.js staff dashboard, NestJS API.

## Before any work
1. Read the phase file you were given in `docs/09-claude-code/prompts/`. Do only that phase.
2. Read the documents it lists. They decide. If two disagree, stop and ask.
3. Order of truth: `docs/OPEN-DECISIONS.md` answers, then `docs/06-api-specification/openapi.yaml` and `docs/07-database/`, then the other documents.

## Never
- Calculate or trust a price in a client. The API decides.
- Mark a payment paid because of a callback, return address or client message. Ask the provider.
- Change or delete rows in orders, payments, refunds, history or audit, except as `docs/04-architecture/order-lifecycle.md` allows.
- Set an order status outside `transition()`.
- Add a route without `@RequirePermission()` or `@Public()`.
- Put a raw colour, size, duration or curve in a component. Use tokens.
- Put a secret, real phone number or real customer in code, tests or logs.
- Start backend work (Phase 7 or later) before the owner wrote "design approved" in Phase 6.
- Use a fake (payment, SMS, fixture data) when `NODE_ENV=production`. The start must fail.
- Say something works without having run it. Show the command and result.
- Use the name "forno", its logo, or pictures from `docs/01-reference-analysis`. They belong to someone else.

## Versions
Node 24, TypeScript 6.0.x (**not 7**), NestJS 12, Next 16, `prisma` and `@prisma/client` **both 7.10.1**, always `npx prisma@7`. PostgreSQL 18, Redis 8, Expo SDK 58 with React Native 0.88. Reasons: ADR-008, ADR-009 and ADR-018.

## Commands
`README.md` has the steps to start everything. `package.json` at the root has the commands. Pizza artwork: `node packages/pizza/render/make.mjs`, never edit the pictures by hand.

## Style
- Strict types. No `any`, no `!` without a comment.
- Business rules in pure functions with tests. UI only shows.
- Money: minor units, never a float. Only `formatMoney` and the price components format it.
- Texts through translations, English and Arabic together. Use start and end, not left and right.
- Small commits: `feat(orders): …`. Tests in the same commit.
- Always show what is not halal, and why, wherever a dish is shown. Pork and alcohol stay on the menu.
- Fewer files and less abstraction over more. No interface with one implementation, except payment, SMS, push and storage.

## Finished means
`docs/09-claude-code/definition-of-done.md`. End each session with: what was done, what was run, what failed, what is open.
