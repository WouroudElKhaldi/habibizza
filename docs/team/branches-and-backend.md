# Branches and backend: who does what

29 December 2026. Four sessions: **A** = "Pizza blueprint open decisions" (coordinates), **B** = "App idea review", **C** = "Hello", **D** = "App development from plan".

## What the owner wrote
- "i like everything now / one note that we could have different branches / like tripoli and beirut and jbeil or many more"
- "work with the other claude session on these edits / and let the claude code 2 sessions work on the back end"

- "give these 2 work on backend please" (with the ids of "Hello" and "App development from plan")
- To the session "App development from plan", when it asked for approval of phase 8: "do not ask me check with vs code sessions"
- To the session "Hello" on 30 December, about the phone app on tablets and open foldables: "Yes, use the width" (reported by "Hello")
- "tell the backend to start with the base backend that is not related to the changes u are doing now / and do nto ask me about anything / you should coordinate the 4 together"

These are the owner's orders to start the backend. The owner did not write the exact words "design approved"; these orders are what we go by. Later the owner added "no docker pleasee" (ADR-028) and "u should commit each small part alone on github". Still true: everything free (portfolio project), Whish only simulated, one test browser at a time.

## Step 1: branches in the front end
Core is done in `packages/fixtures/src/branches.ts` (owner of all `packages/fixtures` and `packages/shared` changes: A; B asks or reports faults).

| Part | Session |
|---|---|
| `apps/dashboard` (staff pages and website), `packages/fixtures`, `packages/shared`, `tests/unit/branches.test.ts` | A |
| `apps/mobile`, `apps/table` | B |

How it works
- One menu, prices, offers, looks and roles for all. Own per branch: floor plan, tables, orders, till, sold-out list, hours, address, delivery.
- `store.get(branchId?)` gives a World that looks like one branch only; `store.dispatch(action, branchId?)` changes that branch. Without an id: the main branch (Beirut).
- Helpers from `@hbz/fixtures`: `openBranches(all)`, `branchName(all, id)`, `branchOfToken(all, token)`, `branchOfOrder(all, orderId)`, `branchFor(all, address)` (nearest open branch that delivers there), `viewOf(all, id)`. Read the file for exact types.
- Table codes: `habibi-N` (Beirut), `tripoli-N`, `jbeil-N`.
- Never raise `SCHEMA` in `store.ts`: it wipes the floor plan the owner made.

B builds
- Table page: world and actions by the branch of the table code; the page of all tables grouped by branch; the branch on the receipt.
- Phone: delivery goes to `branchFor(address)` with a clear message when no branch reaches it; pickup and "in the restaurant" let the guest choose the branch; the basket checks what is sold out in the chosen branch; my orders come from every branch; actions on an order go to `branchOfOrder`; the branch name shows on Home, checkout and tracking. English and Arabic.

## Step 2: backend
| Phase | Session | Files |
|---|---|---|
| 7 Database | C, now | `apps/api/prisma`, `apps/api/test/db`, `docs/07-database` |
| 8 Foundations | D, done | `apps/api/src`, `.env.example`; task in `backend-phase-8.md` |
| 7, second round | C, done | `docs/team/backend-second-round.md` |
| Contract, `openapi.yaml` | A | `docs/06-api-specification/openapi.yaml`, `packages/contracts` |
| Pure rules of 10 to 13 | C, done | `*.rules.ts`, `apps/api/test/rules`; task in `backend-rules.md` |
| 9 Sign-in and permissions | D, done | modules auth, users, access. Codes by email (free), no SMS. The open staff list goes away only in phase 14 (ADR-026) |
| 10 Menu, 11 Basket | C, done; `basket.md` says how to use it | modules catalog, customization, inventory, looks, branches, pricing, cart, promotions, addresses |
| 12 Payments, 13 Orders and tables | D, both done: `till-and-payments.md`, `orders.md`, `tables.md`, `riders.md` | Whish only simulated, own QR code confirmed by hand |
| 14 Connect the screens | A dashboard and website, B phone and table page | one screen at a time. The website is first: `NEXT_PUBLIC_API_URL` switches it to the server, without it everything stays pretend |

- Contract gaps in `docs/design-review/contract-changes.md`: not in the first round. C and D build the base first: what does not depend on branches, the floor plan or ordering at a table. When A and B are done with those, A writes here what the schema and the contract need.
- `package.json` files, the lock file and `pnpm install`: one session at a time. Say so first; A stops the servers on 3000 to 3002 for it.
- `docs/OPEN-DECISIONS.md` has the owner's answers. Do not guess the three that must be asked.
- Update the table below when something is finished, with what was really run.

## Status
| Date | Session | Done and checked |
|---|---|---|
| 29 Dec | A | Branch core in `packages/fixtures`; 70 of 70 tests in branches and orders |
| 29 Dec | A | Branches in the dashboard and on the website; a restaurant saved before branches keeps its floor plan, tables and orders (checked in a browser) |
| 29 Dec | B | Branches on the phone and the table page; "In the restaurant" from the app to a table, ordering and three ways to pay. 14 of 14 browser tests over everything. Scanner: tested with camera films in Chrome, never on a real phone |
| 29 Dec | C | Phase 7, first round: schema, migrations, database users, seeds. 41 of 41 database tests on Windows. Left out: branch extras, floor plan, ordering at a table, `contract-changes.md` |
| 29 Dec | B | Seven faults at the table and in the app, each payment way in Arabic with large text. 24 of 24 browser tests |
| 29 Dec | C | Second database round, five rules files. 398 server and database tests with D, on Windows |
| 29 Dec | D | Phase 8 complete with picture upload. 68 tests on real PostgreSQL; on Linux by GitHub |
| 29 Dec | A | Contract for branches, plan, own QR code and staff sign-in; typed client; blind count and cash refunds at the till; faster website pizza |
| 30 Dec | D | Phase 9: customers with email codes, staff with password and second step, tablets with a PIN, one owner. `sign-in.md` |
| 30 Dec | C | Phase 10: menu, prices, branches, plan and looks for guests and for staff |
| 30 Dec | A | The website reads from the server when it is told to. The three pages say the same words as the pretend restaurant (compared in a browser, only the demo phone and email differ); every dish, price and halal mark is compared in a test |
| 30 Dec | D | Phase 12: drawer, cash, refunds with two people, pretended Whish. The bottom bar of the phone with the cart in the middle |
| 30 Dec | C | Phase 11: basket, offers, codes, addresses, delivery areas. 629 of 629 server tests in a clean copy |
| 30 Dec | A | Staff sign-in and the menu page on the server, tried in a browser. The other staff pages still show the pretend restaurant |
| 30 Dec | C, D | Phase 13 and what the screens asked for: orders, kitchen, tables, riders, corrections, refunds by hand, reports, reviews, complaints. Each with its tests on real PostgreSQL |
| 30 Dec | A | Every page of the office on the server: overview, branches, menu, looks, promotions, floor plan, tables, money, staff, roles, settings, history; also kitchen and online orders. Each tried in a browser |
| 30 Dec | A, D | Till, waiter and rider on the server; two new pages that the example does not have: messages and reviews, customers |
