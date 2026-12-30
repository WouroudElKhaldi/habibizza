# Components

Every component has these states unless marked: idle, pressed (scale 0.97, 100 ms), focused (2-wide outline in `brand`), disabled (40 % plus a reason for screen readers), loading. All have an English and Arabic golden test.

| Component | Variants | Rules |
|---|---|---|
| `AppButton` | primary, dark, quiet, danger; with price | 56 high, full round. Loading keeps its width. Price is on the end side |
| `AppIconButton` | plain, filled, on dark | 48 square; always has a spoken label |
| `AppTextField` | text, phone, password, code, multi-line | Label stays above. Error under the field with icon. Never cleared on error |
| `SearchField` | inline, full page | Searches after 250 ms. Clear button. Recent searches |
| `ProductCard` | grid, row, small | Photo, name, from-price, badge. One-tap "+" when no choice is required |
| `HeroCard` | light | The red tabbed card. Shape from one `ShapeBorder`, not an image |
| `FilterPill` | text, with icon | Single row, scrolls, selected first |
| `PromoBanner` | photo, colour | At most one on screen. Always closable |
| `SizeControl` | 2 to 4 sizes | Moving pill. Sizes drawn to scale |
| `OptionGroupView` | single, multiple, removal | Shows "Choose 1" or "Up to 5 · 2 chosen". A full group disables the rest and says why |
| `ToppingTile` | idle, light, normal, extra | Tap adds normal. Tap again opens light / normal / extra |
| `HalfSelector` | whole, left, right | Pizza picture is the control; also three buttons for screen readers |
| `QuantityStepper` | normal, compact | 1 to 20. At 1 the minus becomes a bin |
| `PriceText` | normal, struck, free | Takes minor units and currency. The only place money is formatted |
| `CartLine` | normal, sold out, with guest | Tap to edit. Removing offers undo for 5 s |
| `GuestAvatar` | first letter, colour | Always with the name for screen readers |
| `Dock` | 5 places | Home, Menu, Cart, Orders, Me. A plain bar over the full width, each with an icon and a word. The cart shows how many items are in it and opens the order sheet |
| `AppBarSimple` | back, close | Title in `title`. Large text never cuts it |
| `AppSheet` | auto, half, full | Drag, scrim tap and back all close it, unless money is moving |
| `AppDialog` | info, confirm, danger | Two buttons at most. The button says the action: "Delete address", not "Yes" |
| `AppSnack` | info, undo, error | One at a time, 4 s, above the tab bar |
| `Skeleton` | card, line, hero | After 200 ms, never sooner. Same size as the content |
| `EmptyState` | cart, orders, favourites, search | One sentence and one button |
| `ErrorState` | offline, server, not found | What happened, what to do, retry |
| `StageTracker` | delivery, pickup, dine-in | Names always visible |
| `TicketView` | animated, still | Can be shared as an image |
| `BillSplitView` | by item, equal, amount, all | Total of all parts always equals the bill |

## Staff components (web)
| Component | Rules |
|---|---|
| `KitchenTicket` | Colour and text for age: on time, soon late, late. Removals first and in capitals. Allergens in a box |
| `TableTile` | State, minutes, guests, unpaid amount |
| `CashPad` | Big keys, quick notes, second currency, change in both currencies |
| `PermissionMatrix` | Grouped switches with plain explanations; shows what changed before saving |
| `LiveBadge` | Green live, amber reconnecting, red offline with time |
