# Architecture decisions

Status of all: proposed, waiting for the owner at Gate 4.

## ADR-001 Modular monolith
One restaurant does not need microservices. Modules talk through exported services only, so one can be split out later. *Cost:* discipline, checked by a lint rule.

## ADR-002 One repository
pnpm workspace for API, dashboard and table page; Flutter beside it. The OpenAPI file is the shared contract and creates the TypeScript and Dart clients. *Cost:* CI must run only what changed.

## ADR-003 Web page for tables, not the app
Guests will not install an app to eat. The QR code opens a web page. If the app is installed, the same link opens the app. *Cost:* the menu and builder exist twice, in Flutter and React. The complex splash animation is not repeated on the web.

## ADR-004 A round is an order
Every "send to kitchen" at a table is a normal order linked to the table. Kitchen, history and reports need no second system. The table bill is the sum of its rounds minus corrections. *Rejected:* one growing order, because money on an order would then have to change.

## ADR-005 Bill shares
A share says who pays which part. PostgreSQL itself refuses to cover a dish twice; this was tested with two connections at once. *Rejected:* working it out in the app only.

## ADR-006 Money as BIGINT minor units
Whole numbers never lose cents. BIGINT, because Lebanese pound amounts are large. In JSON they are integers, safe up to 9 quadrillion.

## ADR-007 Server-Sent Events
Updates go one way, from server to screen. SSE works over normal HTTPS and reconnects by itself. *Rejected:* WebSockets, more to operate for no gain.

## ADR-008 Version pins, checked on npm on 29 December 2026
| Package | Pin | Why |
|---|---|---|
| NestJS | 12.7 | Current |
| Next.js / React | 16.5 / 19.3 | Current |
| **TypeScript** | **6.0.x, not 7** | Nest CLI depends on 6.0 and typescript-eslint 8.79 supports only below 6.1 |
| **Prisma and @prisma/client** | **7.10.1 both** | See ADR-009 |
| Node.js | 24 LTS | Supported by all of the above |
| BullMQ / ioredis | 6.9 / 6.2 | Current |
| PostgreSQL / Redis | 18 / 8 | SQL here was tested on 16 and uses nothing newer |
| Flutter | 3.50 stable | Listed as released on 11 November 2026 in the Flutter docs |

Flutter has announced that Material moves out of the core SDK. Check in Phase 1 whether it is a separate package.

## ADR-009 Prisma 7, not 8
`npm install prisma` now installs version 8 while `@prisma/client` installs 7. Mixed, they do not fit. Prisma 8 is a rewrite, and its stable release is a week old. We pin 7.10.1 for both and always write `npx prisma@7`. Rules that Prisma cannot express are plain SQL migrations.

## ADR-010 Payment sheet
The Apple Pay sheet in the video belongs to iOS. Apps can open it, not design it. Lebanon is also **not** on Apple's list of Apple Pay countries as read on 29 December 2026. So: Whish first, card through a provider's own page, cash always. Our own animation begins when the payment is confirmed.

## ADR-011 Payment adapters
All providers implement one interface: `createPayment`, `getStatus`, `refund`, `parseNotification`. Adding one touches one folder. Details in [payment architecture](payment-architecture.md).

## ADR-012 Roles are data
Permissions are fixed in code, because code checks them. Roles, and who has them, are data the owner edits. The effective set is cached for 5 seconds at most.

## ADR-013 Cookies for staff, tokens for customers
Dashboard: HttpOnly cookie, CSRF token, two-step sign-in. App: 15-minute access token and rotating refresh token in secure storage. *Why:* a browser script must never be able to read a staff token.

## ADR-014 Hosting
Start with one virtual machine for Caddy, API, worker and web, plus **managed** PostgreSQL with point-in-time recovery. Object storage with CDN. *Why:* cheap, simple to run alone, and the part that must not be lost is managed. *Limit:* a machine failure means up to an hour of downtime. Move to two machines when that costs more than the second machine. Choose a region close to Lebanon, such as Frankfurt or the Gulf. Prices were not checked; ask for quotes before deciding.

## ADR-015 Whish callback is only a hint
From an unofficial open-source client: the callback goes out once and anyone could call the address. So we never believe it. It only makes us ask Whish for the status. A worker asks anyway if no callback comes.

## ADR-016 Real stages
In the video the oven takes 4 seconds. In ours the kitchen screen drives every stage. Late means late.

## ADR-017 UUIDv7 ids made by the API
Sortable by time, not guessable in sequence, known before saving. Order numbers for people come from a sequence.

## ADR-018 Expo instead of Flutter
The owner allowed React Native. API, dashboard, table page and app now share one language, one set of prices, halal rules, tokens and pizza drawings. *Cost:* the documents still say Flutter and Dart in places: read "component" for "widget". Skia draws the moving pizza, as Flutter would have.

## ADR-019 Pizza artwork is computed, not photographed
The owner wants no photos, and the reference pictures belong to someone else. Every crust, sauce, cheese and topping is a formula with height and colour, lit from the top left, saved as WebP by `packages/pizza/render/make.mjs`. One scene model puts them together in every app. *Cost:* about 7 MB of pictures, and a new ingredient needs a formula.

## ADR-020 One fake restaurant for the design phase
All web windows share one restaurant in `localStorage` at one address, so an order from a table shows in the kitchen. It goes when the API comes. Two windows that write within the same milliseconds can lose a change.

## ADR-021 Home first, and never the whole menu at once
The owner asked for a home page, and that only related pizzas stand side by side. The phone opens on Home; the menu shows categories; a pizza page holds one category, or one pizza with at most five relatives (`relatedTo`: same category first, then shared toppings). This replaces the blueprint's single swipe through every pizza.

## ADR-022 Light and dark from one palette
`tokens.json` has a `dark` part with only what differs. `brand` and `tomato` are areas; `brandInk` and `tomatoInk` are the same colours as words, icons and lines. `colorsOf(look, theme)` joins them with the owner's published look, and a look that cannot be read in one of the two themes is not published. Default: what the device uses.

## ADR-023 The pin decides where we deliver
An address keeps latitude and longitude from the map. The server measures the distance to the restaurant and refuses what is too far, whatever the phone says. The map is made of OpenStreetMap pictures without a map package or key: free, and the same on phone and web. *Limit:* their rules exclude heavy use, so a busy shop needs a paid tile service, one line in `packages/shared/src/map.ts`. Only the visible map pictures are requested; the address text is never sent to anyone.

## ADR-024 The restaurant is a drawing, not a list of areas
Staff draw every floor in centimetres: any number of floors, any size, any thing in any place. A table stands on the plan once, and the place it is called by comes from the plan. The plan is saved whole with a version number; whoever saves second is told and chooses. Guests get the same plan without the names of staff rooms, and never a table code or a guest's name. The room is not mirrored in Arabic: the kitchen is where it is.

## ADR-025 The website is three pages, staff work under /dashboard
Home, About us and Contact us are public. Every staff screen, the sign-in page and the demo start under `/dashboard`, so later one rule can protect them all. Old addresses redirect. The phone app (`/app`) and the tables (`/t/...`) keep their addresses, because printed codes point there.

## ADR-026 A real login comes with the backend
Decided by the owner: `/dashboard` must ask for a login, and nobody sees the list of other staff there. While there is only a front end on pretend data, the list "Who is working?" stays, so that the owner can look at every screen. The first backend work on staff access removes that list, "Switch person", `?as=` in the address and the Demo button from the real site, and puts the sign-in from [authentication](authentication.md) in their place. The owner has every permission always, nobody else can change that access, and the server checks it, not only the screen.

## ADR-027 One business, many branches
Beirut, Tripoli, Jbeil and any number more. The menu, prices, offers, looks, roles and staff list are one for all. Each branch has its own floor plan, tables, orders, till, sold-out list, hours, address and delivery. A person works in every branch or only in some; someone limited to a branch sees and changes nothing of the others, and cannot change what counts for all. Order numbers and table codes are different in every branch, so a printed code always finds its own. Delivery goes to the nearest branch that reaches the address. A new branch starts hidden with an example floor plan, and guests see it when the owner shows it. *Limit:* prices cannot differ between branches; that needs a price per branch in the schema.

## ADR-028 The backend runs without Docker and without Redis
Decided by the owner: no Docker, and everything free. On a developer's computer PostgreSQL comes from npm (`embedded-postgres`) and listens on 127.0.0.1 only. Redis has no official Windows program, so jobs, rate limits and live events use PostgreSQL too: a jobs table read with `FOR UPDATE SKIP LOCKED`, counters in a table, and `LISTEN/NOTIFY` for events. This replaces Redis and BullMQ in the documents of phase 8. *Limit:* one database does all the work, which is enough for some branches, not for hundreds. The interfaces stay small, so that Redis can come back later.

## ADR-029 Customers sign in with a code from a letter
The app asks for name, phone and email, then for 6 digits, and has no field for a password. So the server takes a code too: purpose `SIGN_IN` on the two code routes that exist, and the answer holds the same session as a sign-in with a password. The password stays beside it and nothing is removed. Name, phone and accepted terms come with every code, also for a known address, so the app never learns whether there is an account; one with a confirmed address only gets what it does not have yet. A new address becomes an account with the right code and not before.

The code proves the address and nothing else. The phone stays unconfirmed, and a number that somebody else has is left out without a word. Whoever registered with an address that was never confirmed may be a stranger, so the first code removes their password, details and sessions. A staff address gets a letter that points to the dashboard, never a code: staff keep password and second step.

The account can be deleted with the password or with a fresh code (`DELETE_ACCOUNT`), because people who sign in by code have no password. This is not weaker: whoever reads the mailbox could already set a new password with a code and delete with that. A code to sign in never deletes. *Cost:* whoever reads the mailbox gets in, as with a forgotten password, and a new device is told by letter. *Rejected:* a second way beside the code routes, and an answer that says "no account yet", because it would tell who is a customer.
