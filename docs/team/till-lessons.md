# The till: what we take over from two earlier apps

29 December 2026. The owner asked how the till works in two earlier projects: a shop till, and a stock and invoice app. Read in the code; nothing was run or changed there. No code is copied here, only rules.

## Two faults in our own till, found while comparing
| # | Fault | Where | Owner |
|---|---|---|---|
| 1 | **The count is not blind.** Our threat model (T-33) says the cashier must not see the expected sum. The till shows it on the main button, under "Now", and as a live difference while closing. Whoever sees it can type that number and keep the rest | `apps/dashboard/src/app/dashboard/till/page.tsx`, `DrawerDialog` in `apps/dashboard/src/orders/Pay.tsx` | front end |
| 2 | **A cash refund never leaves a drawer.** `refund.decide` changes the payment only, so the drawer is short at closing. `payment-architecture.md` says cash refunds come from an open drawer | `packages/fixtures/src/world.ts` | front end; later phase 12 |

## Take over from the shop till
| Rule | Why | What we have |
|---|---|---|
| Blind close: type the count, send, only then see the difference. Only who has `audit.read` may see the sum before | Theft and honest mistakes become visible | Missing, see fault 1. `expectedCash` may already be null in the contract |
| Count when opening too. A difference is written to the drawer before the shift starts | A gap stays with the shift where it happened | Opening amount is typed, never compared |
| Both currencies must be counted, also when one is zero | A forgotten currency hides a loss | We have it |
| Drawer = a list of movements per currency, each with kind, person, rate and what it belongs to. The balance is always their sum | Nothing can be changed quietly | Payments and movements are in two tables; the sum must come from both |
| The rate is confirmed every morning by a person. No confirmation, no cash sale | An old rate loses money on every sale | The rate is a setting without a date check. `exchange_rates` already keeps date and person |
| Every sale keeps its rate, what was given and what was handed back per currency | A receipt can be checked later | We have it (`tendered`, `change_given`, `exchange_rate`) |
| Change: the cashier picks dollars, pounds, or whole dollars with the rest in pounds. What rounding gave or kept is saved with the sale | The drawer still balances | Two choices, and the rounding is not saved |
| Smallest note per currency is a setting (there: 1 dollar, 5,000 pounds) | Notes disappear | Fixed at 1,000 pounds in our code |
| Cancelling after payment only while that drawer is open; later it is a refund | A closed day never changes | Not decided here |
| A message to the manager when a drawer closes with a difference | Nobody reads reports every night | Missing; fits the new job queue |
| One number per checkout: a second tap returns the first sale | No double sale | We have it for every money call |
| Prices come from the database; a different total stops the sale | The till cannot invent a price | We have it as a rule (`PRICE_CHANGED`) |
| Safe, bank and wallet are places like a drawer; moving money between them is one transfer with two sides | Money taken from the drawer is not "gone" | We have `DROP` without a place it goes to |
| Notes can be counted by kind (3 × 100,000 …), and the sum must match | Fewer typing mistakes | Missing, optional |

Not needed in a restaurant: wholesale prices, vans, quotes, cartons, customer debts.

## From the stock and invoice app
- **Good:** quick buttons for the dishes sold most; the receipt prints by itself after the sale; Arabic receipts on a small Bluetooth printer from the phone app. Printing needs its own app build, it does not work in Expo Go. The owner's answer for us stays: no printing until they pay.
- **Do not repeat:** prices and totals are calculated on the screen and sent to the server; amounts are decimal fractions instead of whole cents; invoice lines are changed afterwards without a trace; no drawer and no shift.

## Proposed order
1. Front end now: faults 1 and 2.
2. Contract and database, in one round before phase 12, still open: opening count next to the expected amount; what rounding kept on a payment; which drawer a cash refund left from; smallest note per currency. No new permission: whoever has `audit.read` sees the expected sum, because the closing line in the audit log shows it anyway (decided by the coordinating session).
3. Phase 12: the rate confirmed each day, change in three ways, message to the manager.
4. Later: safe and bank as places, counting by note.
