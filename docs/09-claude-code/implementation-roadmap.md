# Implementation roadmap

```mermaid
flowchart LR
  P1["1 Repository and tools"]
  P2["2 Design system"]
  P3["3 Customer app design"]
  P4["4 Motion"]
  P5["5 Dashboard and table page design"]
  P6["6 Your design review"]
  P7["7 Database"]
  P8["8 Backend foundations"]
  P9["9 Sign-in and permissions"]
  P10["10 Menu and customisation"]
  P11["11 Basket and prices"]
  P12["12 Checkout and payments"]
  P13["13 Orders, kitchen, tables"]
  P14["14 Connect the design to the server"]
  P15["15 Notifications"]
  P16["16 Security hardening"]
  P17["17 Test completion"]
  P18["18 Performance"]
  P19["19 Servers and releases"]
  P20["20 Ready to open"]
  P1 --> P2
  P2 --> P3
  P3 --> P4
  P2 --> P5
  P3 --> P6
  P4 --> P6
  P5 --> P6
  P6 --> P7
  P7 --> P8
  P8 --> P9
  P9 --> P10
  P10 --> P11
  P11 --> P12
  P12 --> P13
  P6 --> P14
  P13 --> P14
  P14 --> P15
  P14 --> P16
  P15 --> P16
  P14 --> P17
  P15 --> P17
  P16 --> P18
  P17 --> P18
  P16 --> P19
  P18 --> P19
  P17 --> P20
  P18 --> P20
  P19 --> P20
```

| Phase | Goal | Needs | Prompt |
|---|---|---|---|
| 1. Repository and tools | Empty but working project; every check runs in CI. | none | [open](prompts/phase-01-repository-and-tools.md) |
| 2. Design system | All components and the pizza canvas, before any screen. | 1 | [open](prompts/phase-02-design-system.md) |
| 3. Customer app design | The whole app, every screen, with fake JSON data. No server. | 2 | [open](prompts/phase-03-customer-app-design.md) |
| 4. Motion | All 26 animations in the app, still with fake data. | 3 | [open](prompts/phase-04-motion.md) |
| 5. Dashboard and table page design | Every staff screen and the QR page, with fake JSON data. No server. | 2 | [open](prompts/phase-05-dashboard-and-table-page-design.md) |
| 6. Your design review | You look at everything and give your opinion. Nothing else starts before your yes. | 3, 4, 5 | [open](prompts/phase-06-your-design-review.md) |
| 7. Database | Schema, rules, seed. | 6 | [open](prompts/phase-07-database.md) |
| 8. Backend foundations | The parts every module needs. | 7 | [open](prompts/phase-08-backend-foundations.md) |
| 9. Sign-in and permissions | Customers, guests, staff, devices, dynamic roles. | 8 | [open](prompts/phase-09-sign-in-and-permissions.md) |
| 10. Menu and customisation | Products, options, ingredients, availability, looks. | 9 | [open](prompts/phase-10-menu-and-customisation.md) |
| 11. Basket and prices | Server basket and one pricing engine. | 10 | [open](prompts/phase-11-basket-and-prices.md) |
| 12. Checkout and payments | Orders are made once and paid once. | 11 | [open](prompts/phase-12-checkout-and-payments.md) |
| 13. Orders, kitchen, tables | The live heart. | 12 | [open](prompts/phase-13-orders-kitchen-tables.md) |
| 14. Connect the design to the server | Replace fake data with the real API. The look does not change. | 6, 13 | [open](prompts/phase-14-connect-the-design-to-the-server.md) |
| 15. Notifications | The right message once. | 14 | [open](prompts/phase-15-notifications.md) |
| 16. Security hardening | Prove every security requirement. | 14, 15 | [open](prompts/phase-16-security-hardening.md) |
| 17. Test completion | Fill the gaps, run everything together. | 14, 15 | [open](prompts/phase-17-test-completion.md) |
| 18. Performance | Measure, then improve. | 16, 17 | [open](prompts/phase-18-performance.md) |
| 19. Servers and releases | Staging, then production. | 16, 18 | [open](prompts/phase-19-servers-and-releases.md) |
| 20. Ready to open | A last honest look. | 17, 18, 19 | [open](prompts/phase-20-ready-to-open.md) |

**Design first.** Phases 1 to 5 make everything you can see and touch, with fake data. Phase 6 is your review: nothing on the server starts before you say "design approved". Phases 7 to 20 build the real system behind it.

Phases 3 and 5 can run side by side. Phases 4 and 5 are the biggest; their prompts split them into sessions.

## What each phase must deliver

### Phase 1: Repository and tools

**Objective:** Empty but working project; every check runs in CI.  
**Before it:** nothing.

**Build**
- pnpm workspace with the folders in repository-structure.md; Flutter project in `apps/mobile`
- This package copied to `docs/`, `CLAUDE.md` to the root
- Shared TypeScript, ESLint and Prettier settings, strict, with module boundary rules
- Empty dashboard and table page
- `packages/contracts`: generator for TypeScript and Dart clients, `contracts:check`
- CI from `ci.yml`, secret scan before commit
- `packages/fixtures`: fake data as JSON, checked against the schemas in `openapi.yaml`, read by Flutter and by the web pages
- API folder only as an empty NestJS project with `/v1/health/live`

**Tests and acceptance**
- `pnpm install && pnpm dev` and `flutter run` work on a clean machine
- CI is green, and red when a type error is added on purpose
- A fixture with a wrong field fails the check
- TypeScript is 6.0.x

**Owner must decide**
- Exact versions of Flutter, Riverpod, GoRouter, Dio, Freezed; whether Material is a separate package

**Done:** [Definition of Done](definition-of-done.md).

### Phase 2: Design system

**Objective:** All components and the pizza canvas, before any screen.  
**Before it:** phase 1.

**Build**
- `packages/tokens` with generator and contrast test
- Fonts, English and Arabic
- Flutter components with gallery page
- `packages/ui` for the web with the same names
- Motion blocks: `SpringValue`, `RollingPrice`, `BlurSwitcher`, `PizzaCanvas` in a still version
- Motion lab page
- Art for one pizza in layers (simple own drawings are fine)

**Tests and acceptance**
- Gallery shows every component in every state, both languages, 200 % text
- Contrast test passes
- Golden tests exist for all components
- Grep finds no raw colour outside tokens

**Owner must decide**
- Brand name, logo and who makes the pizza pictures

**Done:** [Definition of Done](definition-of-done.md).

### Phase 3: Customer app design

**Objective:** The whole app, every screen, with fake JSON data. No server.  
**Before it:** phase 2.

**Build**
- Repository interfaces with a `Fixture…` version that reads JSON and waits 300 ms like a real network
- Fixtures: 16 pizzas from the catalogue, half of them Arabic, crusts, extras, addresses, past orders, reviews
- Menu, all pizzas, builder with halves, search
- Order sheet, one-page checkout, fake Whish page with "paid", "failed" and "slow" buttons
- Tracking where time can run at real speed or 20 times faster
- Orders, "Your usual", account, addresses, favourites, language, help
- **Demo panel** (shake or triple-tap the logo): sold out, closed, offline, payment failed, order rejected, empty, Arabic, large text

**Tests and acceptance**
- Every screen in the guidelines can be reached by hand
- Every state in the demo panel shows a finished screen
- Order from menu to delivered works without a server
- Arabic at 200 % text is not broken
- A list of all screens with screenshots is in `docs/design-review/app.md`

**Done:** [Definition of Done](definition-of-done.md).

### Phase 4: Motion

**Objective:** All 26 animations in the app, still with fake data.  
**Before it:** phase 3.

**Build**
- Splash A02 to A07
- Menu A08 to A12
- Order sheet A13
- Ticket A15 to A18
- Oven, cutting, box A19 to A23, also the plate for tables
- Route and delivered A24 to A26
- `StageTimeline` with late, early and reopened cases
- Reduced motion, vibration setting

**Tests and acceptance**
- Each animation compared with its frame sheet; pictures in the summary
- Interruption tests pass
- Under 1 % slow frames on the baseline phone, or the exact numbers if not
- No leaked controllers
- Do it in 6 sessions, one per line above

**Owner must decide**
- Layered pictures for at least 5 pizzas

**Done:** [Definition of Done](definition-of-done.md).

### Phase 5: Dashboard and table page design

**Objective:** Every staff screen and the QR page, with fake JSON data. No server.  
**Before it:** phase 2.

**Build**
- 5a Shell with a role switcher: owner, manager, cashier, waiter, chef, desk, rider
- 5b Kitchen
- 5c Waiter and table page together: open several browser windows as different guests; they share one fake table live
- 5d Till and drawer
- 5e Order desk and rider
- 5f Menu, catalogue import, promotions
- 5g Looks with live preview
- 5h Staff, roles with permission switches that really hide things, settings, QR print
- 5i Payments, refunds, reports, audit
- Same demo panel as the app

**Tests and acceptance**
- Four windows at one table: shared basket, one kitchen ticket, one pays all, and each split mode
- Switching a permission changes the screen of that role at once
- Kitchen moves a dish and the table page shows it
- Screenshots of every screen in `docs/design-review/dashboard.md`
- One session per line, a to i

**Done:** [Definition of Done](definition-of-done.md).

### Phase 6: Your design review

**Objective:** You look at everything and give your opinion. Nothing else starts before your yes.  
**Before it:** phase 3, 4, 5.

**Build**
- A test build for my phone (Android APK; iPhone by simulator or TestFlight) and one command that starts the dashboard and table page
- `docs/design-review/checklist.md`: one line per screen and animation with "keep", "change", "remove" for me to fill in
- After I answer: a numbered list of changes with small, medium or large, and what each does to the API or database
- Make the changes, show before and after, ask again. Repeat until I say yes
- Update screen guidelines, tokens, `openapi.yaml` and the schema when a change needs it
- Then mark the state in Git: `design-approved`

**Tests and acceptance**
- I wrote "design approved" in the chat. Only I can say it
- Every "change" line is done or refused with a reason
- Contract, database plan and design say the same
- Tag `design-approved` exists

**Owner must decide**
- My opinion on every line of the checklist

**Done:** [Definition of Done](definition-of-done.md).

### Phase 7: Database

**Objective:** Schema, rules, seed.  
**Before it:** phase 6.

**Build**
- Schema and both migrations in place
- `migrate diff` report
- Base, catalogue, demo and load seeds
- Database users `app`, `migrate`, `report`
- Jest tests that these are **refused**: dish covered twice; second captured payment for a share; payment without a target; total that does not add up; cash on delivery for pickup; delivery without address; delivery without payment method; changed order total; deleted order; changed history; two open parties at one table; same person asking and approving a refund; refund above the payment; negative stock; double round number; two connections claiming one dish. And these are **allowed**: a shared dish split in two; a status change; a new party after closing

**Tests and acceptance**
- All 19 tests pass
- Difference is empty except partial indexes and `pg_trgm`
- Base seed runs twice with the same result
- Demo seed refuses production

**Done:** [Definition of Done](definition-of-done.md).

### Phase 8: Backend foundations

**Objective:** The parts every module needs.  
**Before it:** phase 7.

**Build**
- Local Compose with PostgreSQL, Redis, storage, mail; `.env.example`; health check `/v1/health/ready`
- Checked environment settings that stop the start when wrong or fake in production
- Validation, `DomainError` and error answers, request id, logging with allow-list
- `withTransaction`, `Clock`, id maker
- Idempotency for marked routes
- Outbox and worker with BullMQ, repeat-safe jobs, failed-job alert
- Rate limits by route, person, IP
- Event streams with Redis, heartbeat, `Last-Event-ID`
- Storage with signed upload, picture check and re-encoding
- Audit service, typed settings
- Contract test that checks answers against `openapi.yaml`

**Tests and acceptance**
- 20 parallel calls with one key run the code once
- Killing the worker in a job loses nothing and doubles nothing
- With Redis stopped, requests still work
- Log test finds no phone, token or body

**Done:** [Definition of Done](definition-of-done.md).

### Phase 9: Sign-in and permissions

**Objective:** Customers, guests, staff, devices, dynamic roles.  
**Before it:** phase 8.

**Build**
- Modules auth, users, access
- All endpoints under Authentication, Users, Staff access, People and permissions
- Refresh rotation with reuse detection
- TOTP, recovery codes, paired devices, PIN
- `AccessService.can()` with branch limits and personal exceptions, 5-second cache
- `owner:create` command
- Generated tests: role matrix, two users, extra fields, unmarked routes

**Tests and acceptance**
- AC-01, AC-14, AC-15, AC-20 pass
- Old refresh token after 31 s ends the session
- A manager cannot give `roles.manage`
- The last owner cannot be suspended

**Owner must decide**
- SMS sender for Lebanon

**Done:** [Definition of Done](definition-of-done.md).

### Phase 10: Menu and customisation

**Objective:** Products, options, ingredients, availability, looks.  
**Before it:** phase 9.

**Build**
- Modules restaurant, branches, catalog, customization, inventory, looks
- Endpoints under Restaurant and branches, Menu, Menu management, Looks and settings
- `CustomizationService.validate()` as pure rules
- `/menu` with ETag, renewed in under 5 s after a change
- Search in English and Arabic: letters أ إ آ ا equal, ة equals ه, diacritics ignored
- Catalogue import, switched off

**Tests and acceptance**
- AC-13 and AC-22 pass
- Turning off one ingredient hides its options and required products
- Import of all pizzas works twice without doubles
- `/menu` with 200 products under 300 ms p95 on a developer machine

**Done:** [Definition of Done](definition-of-done.md).

### Phase 11: Basket and prices

**Objective:** Server basket and one pricing engine.  
**Before it:** phase 10.

**Build**
- `pricing.rules.ts`: pure, whole numbers only
- Modules pricing, cart, promotions, addresses, delivery-zones
- Endpoints under Cart, Addresses and delivery, Promotions
- Merging at sign-in, versions, sold-out marks

**Tests and acceptance**
- AC-04 passes
- 10,000 random baskets: total equals its parts, never negative
- Order of lines and choices does not change a price
- 100 parallel uses of a 10-use code: exactly 10

**Owner must decide**
- Tax rate, and whether prices include it

**Done:** [Definition of Done](definition-of-done.md).

### Phase 12: Checkout and payments

**Objective:** Orders are made once and paid once.  
**Before it:** phase 11.

**Build**
- Order creation as in backend instructions, point 5
- Provider interface, `FakeProvider` with all modes, Whish adapter **from the official document**
- Status checking job, callback route, automatic refund for late money
- Cash, drawer, two currencies
- Refund with two people
- Daily comparison

**Tests and acceptance**
- AC-05 to AC-09, AC-16, AC-21 pass
- Forged callback changes nothing
- Wrong amount stops and alerts
- Whish sandbox: paid, failed and expired, with output. Without an account, say clearly "Whish not verified"

**Owner must decide**
- Whish merchant account and document
- Card provider, or none

**Done:** [Definition of Done](definition-of-done.md).

### Phase 13: Orders, kitchen, tables

**Objective:** The live heart.  
**Before it:** phase 12.

**Build**
- `transition()` with the full table
- Modules orders, kitchen, tables, deliveries
- Endpoints under Orders, Table ordering, Order desk, Kitchen, Waiter and tables, Cashier, Riders
- Bill and shares: pure rules, then database
- Automatic rejection, scheduled orders, stage roll-up
- Events for customer, table, staff

**Tests and acceptance**
- AC-10 to AC-12, AC-17 to AC-19 pass
- Every forbidden status change is refused (test over all pairs)
- A script plays a table of four from scan to closed
- Events reach listeners in under 2 s

**Owner must decide**
- Does a waiter approve the first round?
- Service charge

**Done:** [Definition of Done](definition-of-done.md).

### Phase 14: Connect the design to the server

**Objective:** Replace fake data with the real API. The look does not change.  
**Before it:** phase 6, 13.

**Build**
- Real repositories behind the same interfaces, feature by feature: menu, basket, checkout, tracking, orders, account
- Sign-in, token refresh, saved basket, offline menu, repeat keys
- Dashboard and table page on the real API and live events
- Fake repositories stay for tests and demo, and are not in release builds

**Tests and acceptance**
- AC-02 to AC-05, AC-11 to AC-22 pass against the local API
- Golden pictures are the same as at `design-approved`
- A release build contains no fixture (search the package)
- Four real browsers and the app at one table

**Owner must decide**
- Map provider

**Done:** [Definition of Done](definition-of-done.md).

### Phase 15: Notifications

**Objective:** The right message once.  
**Before it:** phase 14.

**Build**
- Push (Firebase), in-app, email, SMS or WhatsApp behind one interface
- Texts in both languages
- Settings per type; order messages always on
- Dead push tokens removed
- Tap opens the right place

**Tests and acceptance**
- Same event twice gives one message
- Customer order, one per stage at most
- Marketing only with consent
- Sent on a real iPhone and Android, or say it was not

**Owner must decide**
- Firebase project

**Done:** [Definition of Done](definition-of-done.md).

### Phase 16: Security hardening

**Objective:** Prove every security requirement.  
**Before it:** phase 14, 15.

**Build**
- `docs/security-status.md`: SR-01 to SR-21 with proof
- CSP and headers, upload tests, log scan
- Retention jobs, deletion, data copy
- ZAP against staging or local
- Image and package scans

**Tests and acceptance**
- No open critical or high finding
- Every threat T-01 to T-64 has a test or a written reason
- Deletion test: no personal field left

**Owner must decide**
- How long the accountant needs records

**Done:** [Definition of Done](definition-of-done.md).

### Phase 17: Test completion

**Objective:** Fill the gaps, run everything together.  
**Before it:** phase 14, 15.

**Build**
- List: every AC and FR with its test
- Missing tests
- End-to-end for all 16 scenarios of the brief plus tables
- Usability test script for 8 people

**Tests and acceptance**
- AC-01 to AC-22 green in one CI run
- Whole suite three times without a flaky test
- Coverage goals of NFR-11 met or reported

**Done:** [Definition of Done](definition-of-done.md).

### Phase 18: Performance

**Objective:** Measure, then improve.  
**Before it:** phase 16, 17.

**Build**
- Load seed, all k6 scenarios
- Failure tests
- Query plans
- App profile: start, five hero flows, memory after 30 minutes

**Tests and acceptance**
- Report with machine, version, data and raw output
- NFR-01 to NFR-06 met, or a list of gaps with causes
- All failure tests keep data right

**Done:** [Definition of Done](definition-of-done.md).

### Phase 19: Servers and releases

**Objective:** Staging, then production.  
**Before it:** phase 16, 18.

**Build**
- Images built, scanned, run without root
- Staging with automatic release
- Production files and steps, run by the owner
- Backups and restore drill
- Alerts, each one caused once
- App builds for TestFlight and Play internal test

**Tests and acceptance**
- Going back to the last version takes under 5 minutes, timed
- Restore drill under 1 hour, timed
- Checklist ticked with proof

**Owner must decide**
- Hosting, domain, store accounts

**Done:** [Definition of Done](definition-of-done.md).

### Phase 20: Ready to open

**Objective:** A last honest look.  
**Before it:** phase 17, 18, 19.

**Build**
- Walk through every FR on staging with the owner
- Staff training page for each role, one page, with pictures
- Paper plan for internet or system failure
- Chef checks allergens and prices; Arabic reader checks texts
- Soft opening plan: staff only, then 10 tables, then all

**Tests and acceptance**
- Owner, chef, cashier and waiter each finish their job without help
- Real Whish payment and refund done
- No open must-have
- Decision "open" or "not yet", written with reasons

**Owner must decide**
- Opening date

**Done:** [Definition of Done](definition-of-done.md).

## Smallest version that can open
After your review, connect only menu, checkout, tracking, tables, kitchen, waiter and till in Phase 14. Looks, promotions and reports can follow after opening. Phases 16, 17 and 19 may not be skipped.
