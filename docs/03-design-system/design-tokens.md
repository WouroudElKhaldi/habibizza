# Design tokens

[`tokens.json`](tokens.json) is the only place values are defined. Flutter, the table page and the dashboard all generate their own code from it. A raw colour, size or duration inside a widget is a review failure.

## Rules
- Components use names (`tomato`), never values (`#C5411F`).
- The **Looks** screen can change only: `brand`, `tomato`, `ember`, `bg`, `surface`, logo, photos, corner style and home layout. The server refuses a look when text contrast falls under the limits in [colours](colors.md).
- Dark cooking pages use the `night…` tokens, for everyone. It is part of the story, not a dark mode setting.

## Sizes
| Group | Values |
|---|---|
| Icons | sm 16, md 20, lg 24, xl 32 |
| Components | touch 48, button 56, input 52, tabBar 64, pill 40, stepper 48, heroM 224, cartThumb 84 |
| Screen widths | compact from 0, medium from 600, expanded from 905, large from 1240 |

## Shadows
| Level | Used for | Definition |
|---|---|---|
| 0 none | Flat parts | none |
| 1 card | Raised cards on cream | y 2, blur 8, text colour at 6 % |
| 3 sheet | Bottom sheets | y −4, blur 24, text colour at 10 % |
| 5 pizza | Pizza and box only | y 14, blur 28, text colour at 22 % |

## Responsive rules
- Under 360 wide: hero pizza is 200, card padding 12.
- Under 700 high: hero shrinks first; the "Add to order" button always stays visible.
- 600 and wider: menu becomes two columns, pizza left, card right. Sheets become 480-wide side panels.
- Text grows with the phone's setting up to 200 %. The card scrolls inside when it must.
