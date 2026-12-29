# Your design review

Write **keep**, **change** (and what) or **remove** in the last column. Backend work starts only after you write "design approved".

Everything runs on made-up data, and no payment is real. `README.md` says how to start it. The Demo panel (on the phone: tap the logo three times, or Me; elsewhere: "Demo") forces states such as offline, sold out or payment failed.

## Pizza artwork
| # | Screen or animation | How to see it | Keep, change or remove |
|---|---|---|---|
| P1 | Pizzas on the menu | Phone app, Menu | |
| P2 | Toppings landing and lifting off | Customise, tap toppings | |
| P3 | Half and half | Customise | |
| P4 | Crusts, sauces and cheeses | Customise | |
| P5 | Salad, toum and drinks | Phone app, search or order sheet | |

## Home page and themes
| # | Screen or animation | How to see it | Keep, change or remove |
|---|---|---|---|
| W1 | Web home page | http://localhost:3000 | |
| W2 | Light and dark, everywhere | Sun or moon button at the top. On a staff screen on a phone: the ☰ menu | |
| W3 | English and Arabic, everywhere | ع or EN button at the top | |
| W4 | The whole restaurant side by side | http://localhost:3000/dashboard/demo | |
| W5 | About us | http://localhost:3000/about. The text is a draft: is it true for your restaurant? | |
| W6 | Contact us | http://localhost:3000/contact. Phone and email are yours; the address is still an example, change it under Dashboard, Settings | |
| W7 | The whole logo, the pizza man with the word | Top of every page | |
| W8 | One pizza, eight slices | Home and About us, top. Move over a slice or tap it: it comes out with its name and price. Scroll: the slices come apart | |
| W9 | About us: slices fly together, layers, toppings, "which half are you" | http://localhost:3000/about. Press Naples or Beirut, tap a layer, tap a topping, tap the pizza man | |
| W10 | Contact us: map, clock, letter, road | http://localhost:3000/contact. Pull the red pin on the road, also past 6 km | |
| W11 | From page to page | Click Home, About us, Contact us. With "less motion" on the device everything stands still and is complete | |
| W12 | Nobody can change the owner | Dashboard, Staff and Roles, as manager and as owner | |

## Phone app: http://localhost:3000/app
| # | Screen or animation | How to see it | Keep, change or remove |
|---|---|---|---|
| A1 | Opening: the pizza is built, then lands on Home | First visit of the day | |
| A2 | Home: your usual, pizza of the moment, categories, best sellers | First button in the bar | |
| A3 | Home movement: parts arrive while you scroll, the pizza turns | Scroll | |
| A4 | Menu: categories first, never every pizza at once | Second button in the bar | |
| A5 | Pizza page: swipe within one category, small pictures as options | Tap a category | |
| A6 | One pizza with its closest relatives; the small picture grows into the big one | Tap a pizza on Home | |
| A7 | Pages slide in from the side you go to | Change between the buttons in the bar | |
| A8 | Pizza flies to the order | Add to order | |
| A9 | Order sheet, code, tip | Basket button | |
| A10 | Builder | Customise | |
| A11 | Search | Search field on Home | |
| A12 | Address with the exact place on a map | Home, delivery time; Add an address | |
| A13 | Sign in with a code by e-mail | Demo: become a new customer, then check out | |
| A14 | Checkout | Order sheet, Checkout | |
| A15 | Whish payment (simulated) and Whish QR | Checkout | |
| A16 | Ticket prints and tears | Place an order | |
| A17 | Oven, slicing, box, ride, delivered, rating | Place an order, demo speed 5x | |
| A18 | Orders and order again | Third button in the bar | |
| A19 | Profile, halal only, large text, help | Fourth button in the bar | |
| A20 | Loading, empty, offline, error, sold out, closed | Demo panel | |

## Table page
| # | Screen or animation | How to see it | Keep, change or remove |
|---|---|---|---|
| T1 | Welcome and joining with the 4-digit code | http://localhost:3000/t/habibi-1 opens a free table. http://localhost:3000/t/habibi-7 has guests and asks for the code; Demo lets you sit as one of them | |
| T2 | Menu: categories first, then one category; search and filters look through everything | After joining | |
| T3 | Pizza builder, with similar pizzas at the end | Tap a category, then a pizza | |
| T4 | Shared basket of all guests | Basket | |
| T5 | Live orders | Orders | |
| T6 | Bill: pay for all, equal parts, your own dishes or an amount | Bill, after a round was sent | |
| T7 | Call the waiter, ask for water or the bill | Bell in the green bar | |

## Dashboard
| # | Screen or animation | How to see it | Keep, change or remove |
|---|---|---|---|
| D1 | Kitchen | http://localhost:3000/dashboard/demo, Staff, Kitchen. The other screens are in the ☰ menu; tap the name at the top to become the owner and see them all | |
| D2 | Tables (waiter): the plan, all orders, a list | Tables, then Plan, Orders or List | |
| D3 | Till | Till | |
| D3a | Waiter takes an order for any table: pizzas, sides, drinks | Tables, New order | |
| D3b | Cashier: every open bill, check out, print, bills closed today | Till, Tables | |
| D4 | Online orders | Online orders | |
| D5 | Deliveries (rider) | Deliveries | |
| D6 | Overview | Overview | |
| D7 | Menu and halal marks | Menu | |
| D8 | Looks | Looks | |
| D9 | Promotions | Promotions | |
| D10 | Tables and QR codes | Tables and QR | |
| D11 | Money and refunds | Money | |
| D12 | Staff | Staff | |
| D13 | Roles | Roles | |
| D14 | Settings: tax, Whish mode, service charge | Settings | |
| D15 | Audit | Audit | |
| D16 | Floor plan: floors, tables, kitchen, bar, waiters, toilets, storage, walls; drag, turn, resize | Floor plan (as owner or manager) | |

## Questions for you
1. A waiter approves the first round at a table. Keep it? (We used: yes)
2. Service charge at tables? (We used: 0 %, can be changed in Settings)
3. Own riders? (We used: yes)
4. Someone who reads Arabic well should check all Arabic texts. Is that you?
5. The green Halal mark comes from the ingredient list. It is not a certificate: suppliers and a shared oven matter too. Is the wording right for you?
6. Delivery reaches 6 km in a straight line from an example spot in Beirut. Where is the restaurant, and how far do you deliver? (Settings)
7. The map uses the free OpenStreetMap pictures. They are fine for a portfolio, not for a busy shop. Keep them for now? (We used: yes)
