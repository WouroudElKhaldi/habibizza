# Threat model

Method: STRIDE on the data flows in [system architecture](../04-architecture/system-architecture.md). Review again when a provider, role or public endpoint is added.

**What matters most:** money, staff accounts, customer phones and addresses, being open on Friday night.

**Who might attack:** a dishonest guest, a dishonest employee, a password bot, someone who bought leaked data, a harmful package.

**Trust borders:** phone → API, guest page → API, staff browser → API, provider → API, API → database, worker → providers.

## Authentication

| ID | Attack | Harm | Protection | How we check |
|---|---|---|---|---|
| T-01 | Password guessing with leaked lists | Account taken over | Argon2id, growing lock-out per account and IP, leaked-password check, new-device email | AC-01; 1,000 tries in a load test |
| T-02 | Refresh token stolen from a phone | Long access | Secure storage, rotation, reuse detection, device list | Replay test after 31 s |
| T-03 | Finding out who has an account | Privacy, targeted fraud | Same answer and similar time everywhere | Timing test, 200 samples each |
| T-04 | SMS flooding (paid by us) | Cost | Limits per number, IP and day; country allow-list; spending alarm | Limit test |
| T-05 | Staff PIN seen by a guest | Fake actions | PIN works only on paired devices; no refunds or settings by PIN; 5-try lock | Role tests with a PIN session |

## Authorisation

| ID | Attack | Harm | Protection | How we check |
|---|---|---|---|---|
| T-10 | Changing an id to read someone else's order | Personal data leak | Owner in every query, NOT_FOUND, UUIDs | Automatic two-user test on every id route |
| T-11 | Extra fields such as role or price in a request | Privilege or money loss | DTOs refuse unknown fields; mapping by hand | Test adds fields to every body |
| T-12 | Manager gives himself owner rights | Full control | Cannot give what you do not have; full sign-in needed; audit; owner is told | Matrix test |
| T-13 | Forgotten check on a new route | Open door | Build fails when a route has no permission mark | Unit test over all routes |

## Orders and tables

| ID | Attack | Harm | Protection | How we check |
|---|---|---|---|---|
| T-20 | Changed price in the app | Loss | Server price only; expected total is compared | Manipulated client test |
| T-21 | Double tap or retry makes two orders | Loss, angry guests | Idempotency key, one order per cart, database unique | AC-09 |
| T-22 | Orders from a photo of a table QR | Wasted food | First-round approval, join code, replaceable QR, branch open check, limits | Rescan test after closing |
| T-23 | Guest changes another guest's items or reads another table | Disputes, privacy | Token belongs to guest and party; ownership check | Two-table test |
| T-24 | Two phones pay for one dish | Double payment | Row lock and trigger in PostgreSQL | AC-19, tested in this package |
| T-25 | Coupon used many times | Loss | Atomic counter, limit per phone hash | 100 parallel uses |
| T-26 | Fake cash orders | Wasted food | Phone code, cash limit, refusal count, staff accept | Rule tests |

## Payments

| ID | Attack | Harm | Protection | How we check |
|---|---|---|---|---|
| T-30 | Fake "paid" message | Free food | Message is only a hint; ask the provider; compare amount and currency | Forged callback test |
| T-31 | Same message again | Double confirmation | Unique event, row lock, final states | AC-08 |
| T-32 | Staff refund to themselves | Theft | Two people, limit, audit, daily report | Database check and AC tests |
| T-33 | Cash taken without a record | Theft | Drawer per person, blind count (cashier does not see the expected sum), voids need a reason and permission | AC-21 |
| T-34 | Card data reaches our server | Legal and PCI duties | Only the provider's own page; log filter for card-like numbers | Log scan in CI |

## Customer data

| ID | Attack | Harm | Protection | How we check |
|---|---|---|---|---|
| T-40 | Database copy stolen | Large leak | Private network, encrypted disks and backups, short retention, no card data | Restore drill, config scan |
| T-41 | Personal data in logs | Leak | Allow-list logging, masked phone | Log test |
| T-42 | Rider keeps customer data | Privacy | Only open deliveries, masked after completion, position deleted after 24 h | Rider view test |
| T-43 | Rider followed by customers | Safety | Position only between pick-up and arrival | Event test |

## Dashboard

| ID | Attack | Harm | Protection | How we check |
|---|---|---|---|---|
| T-50 | Script in a customer note | Staff session stolen | React escaping, no raw HTML, strict CSP, HttpOnly cookie | Payload tests, CSP check |
| T-51 | Click from another site | Unwanted action | SameSite=Strict, CSRF token, no framing | CSRF test |
| T-52 | Dangerous file as pizza photo | Attack on visitors | Type by content, re-encode, other domain, 8 MB | Upload tests |
| T-53 | Bad colours or logo by a taken-over account | Damage | looks.publish separate, history, one-click back | AC-22 |

## Infrastructure

| ID | Attack | Harm | Protection | How we check |
|---|---|---|---|---|
| T-60 | Secret in the repository | Everything | Secret scan before commit and in CI, secret store, rotation plan | Gitleaks |
| T-61 | Harmful npm or pub package | Everything | Lock files, no install scripts by default, 7-day delay for new versions, scans | CI |
| T-62 | Open Redis or database | Everything | No public port, password, TLS, firewall | Outside port scan |
| T-63 | Flood of requests | Closed shop | CDN, proxy limits, cached menu, limits per person | Load test |
| T-64 | Lost server | Closed shop | Managed database, scripts, backups elsewhere | Drill |

## Risks we accept for now
| Risk | Why | Look again |
|---|---|---|
| One application server | Cost | When an hour closed costs more than a second server |
| A guest can still walk out | True for every restaurant | |
| Whish details not confirmed | No official document yet | Before Phase 12 |
