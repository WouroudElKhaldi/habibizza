# Handover, 29 December 2026

The owner asked the lead session to stop and hand its work to the VS Code sessions. The session "Hello" was told the same, so two sessions carry on: "Pizza blueprint open decisions" (everything except the phone app, and the final summary) and "App idea review" (the phone app). Nothing is committed (this is not a git repository). Unit tests: 237 of 237 passed on the last full run by the lead; files changed after that.

## What the owner asked for, in their words
- "keep going until the design and front end are finished"
- "it should have a home page and not every pizza on the menu should be displayed or even here. only related items or in same category pizzas can be shown next to each other as options"
- "add english arabic of course and dark and light theme and fix this section design" (the top of the phone's first page with "Your usual")
- "when adding my address i need to add the exact location on map"
- "add some animations in the home page and transition from page to page as well"
- Earlier: pizzas must look real, like in the screenshots, but not be photos.

Backend work (Phase 7 and later) starts only after the owner writes "design approved".

## Built and seen by the lead
- Phone: Home, Menu with categories, pizza page with one category or closest relatives, dark and light, language and theme buttons, new top part, page transitions, parts that arrive on scroll, a pizza that grows from the small picture into the big one.
- A complete order at http://localhost:3000/app in English and light, from category to slicing, with the map in checkout.
- In Arabic and dark: Home, Menu, pizza page, basket and checkout. The address sheet, map, payment and tracking were NOT reached: the lead's script did not find the "تغيير" button by its name.
- Web home page in English and light at 1366 and 390. Kitchen in dark.
- Decisions: ADR-021 to ADR-023. Review list: docs/design-review/checklist.md. Contract gaps 7 and 8 are new.

## Open: phone app (App idea review), now all of apps/mobile
1. Arabic and dark from checkout on: address sheet, map, payment, tracking. Check the spoken name of the "Change" button in Arabic.
2. Pizza page in Arabic: the chosen category is not scrolled into view (app/(tabs)/pizza.tsx, `pills.scrollTo`; the position counts from the other side).
3. Speed of the new animations on the built version, not the development version: Home scroll, page change, growing pizza. Not measured. Also with "less motion".
4. Opening animation after the move to Home: seen before dark mode and the scroll animation were added, not after. Check that the pizza lands on its place, both languages.
5. Location on a real phone cannot be tested here.

## Open: web home page, dashboard, demo and one address (was Hello, now Pizza blueprint open decisions)
1. Hello reports as written, with types and house rules clean: dark theme, Looks preview, map for rider, desk, till and settings, movement on the home page. Hello did NOT check: the maps, the movement, the full round of pages in both themes and languages, creating and deleting a role, adding and suspending a person, saving a dish. Unit tests were not run after these changes.
2. scripts/phone-web.mjs was changed so that /app never disappears during a build. Hello restarted dev.mjs with it and /app answers; not checked while a build runs.
3. Packages: expo-location was copied into node_modules by hand and is in package.json and the lock file. One full `pnpm install` is still needed, with all servers stopped (Windows locks files in use). In the lead's try it downloaded nearly everything again, about 500 MB, although `pnpm fetch` had finished; the reason is not known. Then check that a first `pnpm dev` works as README.md says.
4. Builds with everything in: dashboard, table, phone.
5. At the end: one honest summary to the owner, and the question whether the design is approved.

## Open: table page and tests (Pizza blueprint open decisions)
1. Table page: categories first, similar dishes, dark theme, language and theme buttons.
2. Full round at the end: `tsc` in all apps, all unit tests, `scripts/lint.mjs`, `tokens:check`, all Playwright flows, CI file.
3. docs/design-review/checklist.md: check that every "How to see it" is still true.

## Known limits
- Arabic needs a native reader.
- OpenStreetMap pictures are not for heavy use.
- Memory: one test browser at a time.
- The servers stop when the session that started them is closed. Start again with `node scripts/dev.mjs`.

## Phone app: result of the last round (App idea review, 29 December 2026)
Points 1 to 4 of "Open: phone app" are done. Checked in a real Chrome, on a built web version, not on a phone.
- 73 screens and states photographed and looked at in English and Arabic at 320, 375 and 430 wide, normal and large text, light and dark. Not every mix of these: English 375 dark, Arabic 375 light and dark, English 320 large light, Arabic 320 large dark, English 430 light, Arabic 430 large light. Screens changed afterwards were photographed again where the change shows.
- Faults found and fixed in this round: names broken in the middle with large text (menu cards, order card, extras); "Customise" touching its button; long button words without room; the favourites sheet stayed open over the pizza page; "$1.00+" instead of "+$1.00" in Arabic.
- Passed: opening animation lands on its place in both languages; every sheet of "Me" and the main pages with and without "less motion"; map (drag, wheel, arrows, keyboard, refused location, no pictures, old address without a pin); cancel, tip once, rating, order again.
- Speed at 390 wide: 58 to 60 pictures a second, except the pizza that grows into the pizza page: 36 to 49 the first time and 50 to 56 after that, with one or more stops of 67 to 133 ms.
- Not checked: a real iPhone or Android phone (location, vibration, speed), a screen reader, Arabic by a native reader.
- For prices inside an Arabic sentence use `moneyInText` from `@hbz/shared`, not `formatMoney`.

## Everything else: result of the last round (Pizza blueprint open decisions, 29 December 2026)
All points of the two "Open" lists above are done.
- Passed with all changes in: 242 unit tests, 6 browser flows, types of every part, lint, tokens:check, builds of table and phone. The dashboard build passed too.
- Checked by picture and by an automatic scan: every staff page, the home page and /demo, light and dark, English and Arabic, 1366 and 390 wide.
- /app answered 85 of 85 requests while the phone app was rebuilt.
- The full `pnpm install` is done. A clean copy, installed and started as README.md says, passed all unit tests, types, browser flows and builds. The install used to end with an error on a new computer: pnpm 12 does not read `onlyBuiltDependencies`, so pnpm-workspace.yaml now says `allowBuilds`.
- Not checked: the CI file on GitHub (its actions still need commit hashes), a real phone, a screen reader, printing, the kitchen sound.
- Known: `WHISH_QR` is missing in the payment methods of openapi.yaml (tests/unit/contract.test.ts names it). Names of roles and promotions exist in one language only.
- Ports 3000 to 3002 run in this session now.

## Floor plan, ordering, website and logo (both sessions, evening of 29 December 2026)
- New: floor plan editor (`/dashboard/floor-plan`), the plan for waiters, cashiers, guests at a table and in the phone app; new orders for any table; open and closed bills at the till; About us and Contact us; staff pages under `/dashboard`; the whole logo with the pizza man. Decisions: ADR-024 and ADR-025.
- Who: phone app and the map on the table page by "App idea review", the rest by "Pizza blueprint open decisions".
- Examples to replace: the address of the restaurant (Settings; phone and email are the owner's since the same evening), the text of About us, the example floor plan. The new sides and drinks (fries, batata harra, water, cola, orange juice) and their prices are examples too, with simple drawings instead of painted pictures.

## Website animations and the owner's access (Pizza blueprint open decisions, late on 29 December 2026)
- New: `site/Slices.tsx` (one pizza, eight real pizzas from the menu that are halal and in stock), new sections on About us and Contact us, scroll scenes about half as long as before, values that glide after the wheel. With "less motion" everything is shown finished.
- The owner's access cannot be changed by anyone; there is exactly one owner. Handing over the business is a later step.
- For the backend: login on `/dashboard` without a list of staff (ADR-026). The owner asked to leave the front end open until then.
- Not checked: Safari and Firefox, a real phone.
