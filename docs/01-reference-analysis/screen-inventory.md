# Screen inventory

Labels: **[V]** verified in the video, **[I]** inferred, **[P]** our proposal. Sizes are in video pixels; multiply by 1.09 for points on a 402-point-wide phone **[I]**. Positions are from the top-left of the phone image.

## S00 Phone home screen, 0.00 to 0.47 s
App icons on a sunset wallpaper. The pointer taps the first icon **[V]**. Not part of our app.

## S01 Splash: the pizza builds itself, 0.47 to 2.7 s
- **Purpose:** brand moment that turns loading time into a show **[I]**.
- **Layout [V]:** cream background `#F6EAE0`. Wordmark centred at y 185, about 188 wide, dark green with a red dot. Pizza centred at y 398, 294 wide. Name "Diavola" at y 600, 30 high. Ingredient words at y 632.
- **States [V]:** ingredient words start pale and turn dark as each layer lands: Dough, Tomato, Mozzarella, Hot pepperoni.
- **Goes to:** S02 with no cut. The same pizza and wordmark travel there **[V]**.

## S02 Menu, 2.7 to 10.6 s
- **Purpose:** choose, customise and add on one screen **[V]**.
- **Header [V]:** small wordmark left at y 71; scooter icon and "25–30 min" right.
- **Filter pills [V]:** All (selected: dark pill, cream text), Classic, Meat, Veggie with leaf, Spicy with flame, y 105. The row runs to the right edge, so it probably scrolls **[I]**.
- **Hero pizza [V]:** 224 wide for size M, 250 for L, centred at x 184, y 261, soft shadow. Part of the L pizza gets close to the pills.
- **Page dots [V]:** 7 dots, y 410. The active one is a 16-wide dark bar. So there are probably 7 pizzas **[I]**.
- **Order card [V]:** red `#D04A2C`, 328 wide, from y 421 to 685, about 28 radius, with a folder-tab cut in the top-left. A dark badge sits in the cut: Spicy, New or Veggie.
- **Card content [V]:** rating, review count and calories; name and price; three outlined ingredient chips; size control S 10", M 12", L 14"; crust button "Classic" with arrow; Extras "Tap to add" with four round photos and prices +$3, +$2, +$1, +$2; a white "Add to order" button that repeats the price.
- **Tab bar [V]:** four dark circles joined by bridges, like beads: menu (red, active), search, order bag with a red dot, profile.
- **Never shown:** what the crust arrow, filters, search, bag and profile open.

## S03 Order sheet, 10.6 to 15.7 s
- **Layout [V]:** cream sheet `#FAF6F3`, top at y 313, about 36 radius, small handle. Title "Your order", round close button. Line: 84-wide round pizza photo, name, "Large 14" · Classic", "+ Basil", stepper, price.
- **Then [V]:** address "Marina Gate, Tower 2", "Arrives in about 25 min · Leave at the door"; "Tip your rider" None / $2 (selected) / $3 / $5; Subtotal $19, Delivery $2, Rider tip $2, Total $23; black Apple Pay button.
- **Behind [V]:** menu dimmed to `#A5A099`. The red card and the hero pizza are gone from view.
- **Note:** the tip is already set to $2 when the sheet opens **[V]**. We start at None **[P]**, because a pre-selected charge is unfair to customers.

## S04 Payment sheet, 12.1 to 15.6 s
White sheet over S03, top at y 408: card "Everyday Debit", delivery address, "PAY FORNO $23.00". States **[V]**: "Confirm with Side Button" with the hint "Double-click to pay", then "Face ID", then a ring that turns into a tick, "Done". This copies the look of Apple's own payment sheet **[I]**. We cannot build or restyle that sheet; see [ADR-010](../04-architecture/architecture-decisions.md#adr-010-payment-sheet).

## S05 Order placed: the ticket, 15.7 to 19.8 s
- **Layout [V]:** near-black `#160F0F`. "ORDER #434" in small caps, "Order placed" in serif. A dark printer slot, 277 wide at y 172, with a green light.
- **Ticket [V]:** 236 wide, off-white `#F6F4F0`, zigzag bottom edge, monospace text: order, date, items, totals, "Paid with Apple Pay", "OVEN 2 · 450°C · 90 SEC", barcode, "grazie!".
- **Prompt [V]:** arrow and "Pull the ticket to tear it off".

## S06 In the oven, 19.8 to 24.6 s
Title changes to "In the oven". Four-step tracker: Oven, Slice, Box, Ride. Raw pizza 209 wide in the centre, glow from above, ring of about 90 ticks **[I]**, countdown 1:30 to 0:00, "Wood-fired at 450°C" **[V]**. The 90 seconds are played in about 4.5 s **[V]**.

## S07 Slicing, 24.6 to 27.5 s
Same layout. A cutter with a wooden handle crosses five times. Counter "0 of 10" to "10 of 10" in twos, "Slices, cut by hand" **[V]**.

## S08 Boxing, 27.5 to 28.8 s
Open cardboard box appears around the pizza, the lid closes, brand stamp shows. "Boxing it up", then "Sealed · Boxed hot, straight from the oven" **[V]**.

## S09 On its way, 28.8 to 31.7 s
Box shrinks to 163 wide under the tracker. Three dark cards: route line with scooter and house, "On the way to you", minutes left; rider "Marco ★ 4.9 · Vespa" with chat and call buttons; "Tip Marco · All of it goes to him" $2, $3, $5, $8. Cream button "Back to menu" **[V]**.

## S10 Delivered, 31.7 to 34.3 s
Box centred at 248 wide. A green scalloped seal with a white tick lands on it. "Delivered", "Arrived 10:02 AM · 2 min early", paper confetti **[V]**.

## Not shown in the video
Sign-in, search, cart with several items, account, addresses, history, any error, loading or empty state, and everything for restaurant staff. All of these are our own design **[P]**, described in [screen guidelines](../03-design-system/screen-guidelines.md).
