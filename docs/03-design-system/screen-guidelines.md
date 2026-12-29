# Screen guidelines

## The ordering promise
**A returning customer orders in 3 taps. A new one in under 60 seconds.** We test both.

### What makes it easier
1. **Open straight on the menu.** No sign-in, no onboarding. Phone number is asked only at checkout.
2. **"Your usual"** is the first card for returning customers. One tap adds it with the same choices.
3. **One screen to choose.** Size, crust and the 4 most popular extras are on the card. Everything else is behind "Customise".
4. **Good defaults.** Medium and Classic are chosen already. You can add at once.
5. **The basket bar** stays at the bottom with count and total. Adding does not throw you out of the menu; the sheet opens only for the first item.
6. **Address first, quietly.** We ask for the location once, before checkout, so nobody fills a basket we cannot deliver.
7. **One checkout page.** Address, time, payment, total, button. The last choices are filled in.
8. **Problems are fixed in place.** Sold out? The line offers the closest swap. Price changed? Old and new are shown side by side.
9. **Never lose a basket.** It survives closing the app, bad signal and signing in.
10. **Undo, not "are you sure?"**, for everything that can be undone.

## Customer app

| Screen | Content | Special states |
|---|---|---|
| Splash | A01 to A07, at most once a day, tap to skip | Slow network: the build loops on the dough, then skeleton |
| Menu | Pills, hero, card, basket bar, tab bar. Grid button top end | Closed: banner with next opening and "Schedule". Sold out: grey card, "Tell me when it is back" |
| All pizzas | Grid with style, spice, meat-free, price filters | No result: clear filters |
| Builder | Live pizza on top; steps Size → Crust → Sauce → Cheese → Toppings → Extras; free jumping between steps; whole or halves; running price; "Surprise me" | Limits are explained, never silent |
| Product details | Description, allergens, calories, reviews, gallery | |
| Search | Recent, popular, results while typing, Arabic and English together | |
| Order sheet | Lines, code, tip, totals | Empty |
| Checkout | One page, as above | Out of area: offer pickup. Below minimum: amount missing |
| Payment | Whish or card opens the provider page; cash goes straight on | Waiting, failed with retry or switch to cash, unknown: "We are checking, do not pay again" |
| Tracking | Ticket, oven, slice, box, ride, delivered | Rejected, cancelled, refund on its way |
| Orders | Active on top, then history with "Order again" | |
| Me | Profile, addresses, favourites, notifications, devices, language, delete account | |
| Help | Problem with an order, call, message | |

### Tracking, compared with Toters
Kept: live stages from confirmation to door, map with the rider, scheduling, favourites, repeat order, support, notes with the address. Improved: you can cancel yourself until the kitchen starts, you see the real kitchen stage, and problems are reported from the order itself. Toters' own FAQ says an order cannot be changed after it is placed. Ours can be changed until the kitchen starts: cancel, and the basket comes back with one tap.

## Table page (opened by the QR code, no app needed)

1. **Scan.** Page opens: "Table 7". Type your name. First guest opens the table; the next ones type the 4-digit code shown on the first phone.
2. **Same menu, same card, same builder.** Bottom bar shows everyone's coloured letters.
3. **Shared basket.** Grouped by person. You can change only your own items. "Omar is adding…" shows live.
4. **Send to kitchen.** Anyone can send. A 5-second "Sending… Undo" protects from mistakes. The kitchen gets **one ticket for the table**, with a name beside each dish.
5. **Track.** Each dish shows waiting, oven, ready, served. More rounds any time.
6. **Pay.** Choose:
   - **I pay for all**
   - **Only mine** (default). Tap a shared pizza to split it with chosen people.
   - **Equal parts**
   - **An amount**
   
   Then Whish, card or "Cash to the waiter". Everybody sees live what is paid and what is left.
7. **Help** button: call waiter, water, bill.

## Staff dashboard
Each role opens on its own screen. The owner decides which.

### Chef: kitchen screen (tablet, landscape, dark)
Columns: New, Oven, Slice and pack, Ready. One card per ticket: table or delivery, minutes waiting, dishes, **NO ONION** first, halves drawn as a split circle, allergens boxed. Tap moves a dish on; a 5-second undo follows. "Finished" button switches an ingredient off everywhere at once. New ticket: sound and flash. Totals strip: "6 × Margherita in the queue".

### Waiter: tables (phone)
Floor plan coloured by state, with a word on each: Free, Ordering, Waiting, Eating, Bill, Needs help. Calls on top. Inside a table: approve the party, add items for a guest, see dish status, mark served, take payment, move table, close.

### Cashier: till (tablet or PC)
Left: product buttons. Right: current order. Tabs: Counter, Tables, Pickup, Delivery. Payment pad with USD and second currency, change calculated. Split a table bill for guests without phones. Open and close the drawer with a count.

### Order desk: online orders
Columns: New (with countdown to automatic rejection), Preparing, Ready, On the way. Accept with one tap and choose minutes. Assign a rider.

### Rider (phone)
My deliveries, address and note, open in maps, call, "Picked up", "Arrived", customer's 4-digit code, cash to collect.

### Manager
| Page | What |
|---|---|
| Overview | Today: sales, orders, average time, late orders, best sellers |
| Menu | Pizzas, sizes, prices, options, photos. Import from the catalogue. Preview on a phone |
| Looks | Colours, logo, home layout, live phone preview, draft, publish, go back |
| Promotions | Automatic deals, codes, dates, limits |
| Staff | People, shifts, PINs, devices |
| Roles | Permission switches, personal exceptions with an end date |
| Settings | Branches, hours, holidays, zones, tables and QR printing, payments, currency rate |
| Money | Payments, refunds, drawer history, reports |
| Audit | Who changed what, and when |

Every table has search, filters, empty, loading and error states. Every dangerous action says exactly what it will do.
