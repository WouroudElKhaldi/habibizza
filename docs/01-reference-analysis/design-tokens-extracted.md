# Design tokens read from the video

Median samples from compressed video, so expect ±3 per channel. The cleaned-up values we build with are in [design tokens](../03-design-system/design-tokens.md).

| Name (ours) | Value | Where |
|---|---|---|
| Cream | `#F6EAE0` | Main background |
| Sheet | `#FAF6F3` | Order sheet |
| Button cream | `#FFF5ED` | Add to order button, selected pill |
| Tomato | `#D04A2C` | Order card |
| Tomato light | `#D96246` | Size control track on the card |
| Tomato active | `#CB3F2E` | Active tab |
| Espresso | `#1D1817` | Selected pill, badge, tab bar |
| Night | `#160F0F` | Dark pages |
| Night card | `#201919` | Cards on dark |
| Night chip | `#2E281F` | Buttons on dark |
| Ember | `#FF7930` | Tracker, route, ticks |
| Star | `#FFCE86` | Rating star on red |
| Kraft | `#CAA374` | Box |
| Paper | `#F6F4F0` | Ticket |
| Seal top | `#66DC94` | Seal gradient start |
| Seal bottom | `#22A25B` | Seal gradient end |
| Green light | `#72CB92` | Printer light |

Forest green, used for the wordmark and the selected tip, was read by eye as about `#1F4A35` **[I]**.

## Type

Compared letter by letter with open fonts:

| Use | Best match | Confidence |
|---|---|---|
| Wordmark, titles, prices, countdown | **Fraunces**, optical size 144, softness about 50, weight 600, tight spacing | High. Same curled f, flag on the 1 and $ shape |
| Interface text | **Inter** or Apple's SF Pro | Medium. They look alike at this size. We use Inter because it is free on both systems |
| Ticket | **JetBrains Mono** | Medium |

## Shape
Card radius about 28, sheet about 36, controls fully round, box 6. Screen margin about 20. Shadows are soft and wide; only the pizza and the box have strong ones.
