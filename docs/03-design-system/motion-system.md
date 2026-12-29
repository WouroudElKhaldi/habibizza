# Motion system

One rule: **motion explains what happened.** If removing an animation loses no information and no joy, remove it.

## Tokens
| Duration | ms | Use |
|---|---|---|
| `instant` | 100 | Press |
| `quick` | 170 | Pills, price digits |
| `base` | 250 | Fades, small moves |
| `slow` | 400 | Swipe, stage change |
| `docking` | 600 | Splash to menu |
| `ticketStep` | 67 | One printer step |
| `oneCut` | 480 | One slice cut |
| `confetti` | 1400 | Delivered |

| Curve | Values | Use |
|---|---|---|
| `out` | (0.2, 0, 0, 1) | Things arriving |
| `inOut` | (0.4, 0, 0.2, 1) | Things moving across |
| `route` | (0.37, 0.09, 0.2, 1) | Scooter, measured |

| Spring | Response | Damping | Flutter stiffness | Flutter damping |
|---|---|---|---|---|
| `sheet` | 0.49 | 0.92 | 164 | 23.6 |
| `pay` | 0.44 | 0.96 | 204 | 27.4 |
| `dock` | 0.61 | 0.94 | 106 | 19.4 |
| `box` | 0.31 | 0.96 | 411 | 38.9 |
| `press` | 0.2 | 0.9 | 987 | 56.5 |

Formula with mass 1: stiffness = (2π / response)², damping = 4π × damping ratio / response.

## Reusable building blocks
| Block | Does | Used by |
|---|---|---|
| `SpringValue` | A number that moves to a target by spring and keeps its speed when the target changes | A07, A10, A13, A23 |
| `PizzaCanvas` | One `CustomPainter` that draws dough, sauce mask, cheese, toppings, bake blend, cuts and halves from a `PizzaScene` | A02 to A08, A11, A20, A21 |
| `RollingPrice` | Rolls only changed digits | A09 |
| `FlyTo` | Overlay that carries a widget to a moving target | A13 |
| `SteppedReveal` | Height grows in steps | A17 |
| `TearGesture` | Pull with resistance, threshold, fall | A18 |
| `BlurSwitcher` | Old text blurs out, new one blurs in | titles, counters |
| `StageTimeline` | Turns server stages into pictures, and catches up when the app opens late | A19 to A26 |
| `PathMorph` | Circle to seal | A25 |
| `Confetti` | Fixed pool of 50 bits, one draw call | A26 |

## Real time, not show time
The server sends `stage`, `stageStartedAt` and `stageExpectedSec`. `StageTimeline` calculates progress from the clock.
- Opened late: finished stages show as done, without replaying.
- Stage late: progress slows and stops at 95 %. It never claims to be finished.
- Stage early: the rest plays in 400 ms, then the next stage starts.
- Dine-in replaces Box and Ride with "Plating" and "To your table". The pizza lands on a plate, not in a box.

## Vibration
Dough lands, extra lands, tear, seal: one light tap. Printer: a very light tick per step, on iPhone only. A phone setting turns all of it off.

## Performance budget
- Build and draw under 8 ms each on the baseline Android phone in [non-functional requirements](../02-product-specification/non-functional-requirements.md).
- `PizzaCanvas` sits in its own `RepaintBoundary` and repaints from a `Listenable`, without rebuilding widgets.
- Decode pictures at the size they are drawn. Pre-load the next and previous pizza only.
- No blur on moving pictures bigger than 120 points. Use a pre-blurred image.
- Every `AnimationController` is created in `initState` and disposed in `dispose`. Leak tests check it.
- Never lock the screen to 60. Time comes from the ticker, so 120 Hz works by itself.

## Reduced motion
When the phone asks for less motion: every movement becomes a 150 ms fade, the ticket has a button, there is no confetti, and the tracker still shows every stage. Nothing is hidden.

## Artwork each pizza needs
Transparent WebP, 1,024 × 1,024, same centre and size: raw dough, sauce, raw cheese, baked pizza, and 3 to 5 cut-outs per topping. Extras need cut-outs only. **This is real production work.** Until a pizza has its layers, it uses one baked photo and skips A03 to A06. Start with 5 hero pizzas.
