# QR table page: apps/table and packages/ui

Read `0-common.md`, then docs/03-design-system/screen-guidelines.md (Table page), use-cases.md UC-03 and UC-04, business-rules.md (Tables), edge-cases.md, error-states.md.

Route `/t/[token]` on port 3002, also reached as http://localhost:3000/t/<token> through the dashboard (`assetPrefix: '/table-assets'`, working both ways). The guest id lives in sessionStorage, so four windows are four guests.

Flow: "Table 7" and a name; the first guest opens it, the next type the 4-digit code. Menu with search and filters (halal only, veggie, spicy, categories). Builder: size, crust, sauce, cheese, toppings, extras, whole or halves, half-and-half with a second pizza, light / normal / extra, removals, live price, allergens. Shared basket grouped by person. "Send to kitchen" with 5-second undo. Live status per dish, more rounds. Pay at the end: all, only mine (default; tap a shared pizza to split it), equal parts, an amount. Then fake Whish page (follows `world.demo.payment`), the owner's Whish QR if `settings.whishQr`, or cash to the waiter. Live paid and left. Help: waiter, water, bill. Receipt when closed. Demo panel (Ctrl + . or triple-tap the logo) and a small "Demo" mark.
packages/ui: only what this page needs, driven by props, no store access.

Done when: typecheck passes for both, two browser tabs as two guests share a basket and split a bill, no console errors, and you have looked at 390 px screenshots in English and Arabic and fixed what looked wrong.
