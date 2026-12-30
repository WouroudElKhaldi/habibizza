# Functional requirements

Must = needed for launch. Should = soon after. IDs are used in tests and prompts.

| ID | Area | Requirement | Priority |
|---|---|---|---|
| FR-01 | Account | Register with email and phone; confirm both by 6-digit code | Must |
| FR-02 | Account | Sign in by email code or password, sign out, stay signed in, reset password | Must |
| FR-03 | Account | See and end signed-in devices | Must |
| FR-04 | Account | Order as a guest after confirming the phone by code | Must |
| FR-05 | Account | Edit profile, download my data, delete account | Must |
| FR-06 | Account | English and Arabic, with right-to-left layout | Must |
| FR-07 | Discover | Animated menu home with featured, best sellers, new, offers | Must |
| FR-08 | Discover | Filter by category, dietary need, spice, price | Must |
| FR-09 | Discover | Search in English and Arabic, tolerant of spelling | Must |
| FR-10 | Discover | "Your usual", recently viewed, recommendations from own orders | Should |
| FR-11 | Discover | Restaurant info, hours, contact, terms, privacy | Must |
| FR-12 | Choose | Sizes, crusts, edges, sauces, cheeses, toppings, extras from server data only | Must |
| FR-13 | Choose | Groups with required or optional choices, minimum and maximum | Must |
| FR-14 | Choose | Remove ingredients; light, normal or extra; whole, left or right half | Must |
| FR-15 | Choose | Live price and allergen list while choosing | Must |
| FR-16 | Choose | Sold-out products, options and ingredients cannot be ordered | Must |
| FR-17 | Basket and checkout | Add, edit, remove, undo; same pizza with different choices is a different line | Must |
| FR-18 | Basket and checkout | Basket follows the customer across devices | Must |
| FR-19 | Basket and checkout | Codes and automatic promotions | Must |
| FR-20 | Basket and checkout | Delivery or pickup, now or scheduled, address checked against zones | Must |
| FR-21 | Basket and checkout | Cash, Whish or online card | Must |
| FR-22 | Basket and checkout | Server confirms the final total before the order is made | Must |
| FR-23 | Track | Live stages by Server-Sent Events, push as backup | Must |
| FR-24 | Track | Rider name, position and arrival time | Should |
| FR-25 | Track | Cancel until the kitchen starts | Must |
| FR-26 | Track | Receipt, history, order again, rate, report a problem | Must |
| FR-27 | Table | Join a table by QR code in the browser, without an app or account | Must |
| FR-28 | Table | Several guests share one basket; every item has an owner | Must |
| FR-29 | Table | The basket goes to the kitchen as one table order; more rounds allowed | Must |
| FR-30 | Table | One guest pays all, or each pays own items, equal parts or an amount | Must |
| FR-31 | Table | Whish, card or cash; live view of what is left | Must |
| FR-32 | Table | Call waiter, water, bill; live status per dish | Must |
| FR-33 | Kitchen | Station screens with tickets in due order | Must |
| FR-34 | Kitchen | Move dishes through oven, slice, pack or plate, ready | Must |
| FR-35 | Kitchen | Switch an ingredient or product off and on, with automatic return | Must |
| FR-36 | Kitchen | Works for 10 minutes without internet for reading; changes are sent later | Should |
| FR-37 | Floor and till | Waiter floor plan, party approval, orders for guests, serving, moving, closing | Must |
| FR-38 | Floor and till | Cashier orders for counter, phone, pickup, table | Must |
| FR-39 | Floor and till | Cash with two currencies and change; drawer open, count, close | Must |
| FR-40 | Floor and till | Print kitchen and customer tickets | Must |
| FR-41 | Delivery | Assign riders; rider screen with map link, status, code at the door | Must |
| FR-42 | Delivery | Cash collected by riders is settled at the till | Must |
| FR-43 | Manage | Products, prices, options, photos, stock; import from the catalogue | Must |
| FR-44 | Manage | Looks: colours, logo, home layout with preview, publish and go back | Must |
| FR-45 | Manage | Staff, shifts, PINs, paired devices | Must |
| FR-46 | Manage | Roles built from permissions; personal exceptions; per branch | Must |
| FR-47 | Manage | Promotions, zones, hours, tables, settings, currency rate | Must |
| FR-48 | Manage | Payments, refunds with two people, reports, audit log | Must |
