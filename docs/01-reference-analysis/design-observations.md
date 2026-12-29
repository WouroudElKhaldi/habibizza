# Design observations

## Why it works
1. **One object tells the whole story.** The same pizza is built, chosen, sized, topped, carried into the order, baked, cut, boxed and delivered. It is never replaced by an icon. **[V]**
2. **Light means choosing, dark means cooking.** The switch happens once, right after paying. **[V]**
3. **The price is always beside the action**, and it rolls when something changes. **[V]**
4. **No second page before paying.** Choice, size, crust and extras are on one screen. **[V]**
5. **Waiting is the reward.** Tracking is the best part. **[V]**

## What would fail in a real restaurant
| Problem | Our answer [P] |
|---|---|
| Browsing 40 pizzas one swipe at a time is slow | Swipe stays, and a grid button shows all. Search and filters are always there |
| Text on the card is about 9 to 11 points | Nothing under 13 points |
| Only 4 extras, no removing, no halves | "Customise" opens the full builder |
| Tip already selected | Starts at None |
| 90 seconds shown in 4.5 | Real kitchen steps drive the pictures |
| The payment sheet is a mock-up | Real provider page, Whish or cash |
| No way out during tracking | "Back to menu" on every stage |
| Only one address, one item, one happy path | All other states are designed |

## Open questions the video cannot answer
1. What do the filters, crust arrow, search, bag and profile do?
2. Is the splash shown every time? We show the full version once a day at most, and skip it on tap.
3. Is the ticket pull required to continue? We also continue by ourselves after 6 seconds.
4. Does "Tip Marco" add to the first tip? Ours adds, and says so.
5. Is there vibration or sound? The visible code mentions a haptic call as the dough lands, so vibration is likely **[I]**.
