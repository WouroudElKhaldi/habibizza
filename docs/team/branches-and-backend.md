# Branches and backend: who does what

29 December 2026. Two sessions: **A** = "Pizza blueprint open decisions", **B** = "App idea review".

## What the owner wrote
- "i like everything now / one note that we could have different branches / like tripoli and beirut and jbeil or many more"
- "work with the other claude session on these edits / and let the claude code 2 sessions work on the back end"

The second message is the owner's order to start the backend. The owner did not write the exact words "design approved"; this order is what we go by. Still true: no commits unless asked, everything free (portfolio project), Whish only simulated, one test browser at a time.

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
| 7 Database | B, after step 1 | `apps/api/prisma`, `apps/api/test/db`, `docs/07-database` |
| 8 Foundations | A, after step 1 | `apps/api/src`, `infra/`, `.env.example` |
| 9 and later | split here when 7 and 8 are done | |

- Contract gaps in `docs/design-review/contract-changes.md`: the database half goes into the schema in phase 7 (B), the `openapi.yaml` half in phase 8 (A). Tell each other the names.
- `package.json` files, the lock file and `pnpm install`: one session at a time. Say so first; A stops the servers on 3000 to 3002 for it.
- `docs/OPEN-DECISIONS.md` has the owner's answers. Do not guess the three that must be asked.
- Update the table below when something is finished, with what was really run.

## Status
| Date | Session | Done and checked |
|---|---|---|
| 29 Dec | A | Branch core in `packages/fixtures`; 70 of 70 tests in branches and orders |
