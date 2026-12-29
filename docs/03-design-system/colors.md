# Colours

| Token | Value | Notes |
|---|---|---|
| `bg` | `#F6EAE0` |  |
| `surface` | `#FFFAF5` |  |
| `surfaceRaised` | `#FFFFFF` |  |
| `text` | `#1D1817` |  |
| `textMuted` | `#6B5D55` |  |
| `border` | `#E4D5C8` |  |
| `brand` | `#1F4A35` | Wordmark, selected choices |
| `onBrand` | `#FFFAF5` |  |
| `tomato` | `#C5411F` | Slightly darker than the video so white text is readable |
| `tomatoTrack` | `#D25B3A` |  |
| `onTomato` | `#FFFFFF` |  |
| `ember` | `#FF7930` |  |
| `onEmber` | `#1D1817` |  |
| `star` | `#8A5A00` | On light pages. On the red card the star is white |
| `success` | `#1B7F47` |  |
| `onSuccess` | `#FFFFFF` |  |
| `warning` | `#8A5A00` |  |
| `danger` | `#B3261E` |  |
| `onDanger` | `#FFFFFF` |  |
| `info` | `#1F5F8B` |  |
| `nightBg` | `#160F0F` |  |
| `nightSurface` | `#201919` |  |
| `nightRaised` | `#2E2724` |  |
| `nightText` | `#FFF5ED` |  |
| `nightTextMuted` | `#B8A89E` |  |
| `nightBorder` | `#3A302C` |  |
| `scrim` | `#160F0F99` |  |
| `kraft` | `#CAA374` |  |
| `paper` | `#F6F4F0` |  |

## Contrast, calculated

White on the red in the video is **4.47:1**, under the 4.5:1 that WCAG AA asks for small text. That is why our red is a little darker.

| Text | On | Ratio | Needed |
|---|---|---|---|
| `text` | `bg` | 14.86 | 4.5 |
| `textMuted` | `bg` | 5.35 | 4.5 |
| `textMuted` | `surface` | 6.09 | 4.5 |
| `brand` | `bg` | 8.50 | 4.5 |
| `onBrand` | `brand` | 9.69 | 4.5 |
| `onTomato` | `tomato` | 5.06 | 4.5 |
| `onTomato` | `tomatoTrack` | 3.96 | 3 |
| `onEmber` | `ember` | 6.72 | 4.5 |
| `ember` | `nightBg` | 7.24 | 4.5 |
| `nightText` | `nightBg` | 17.61 | 4.5 |
| `nightTextMuted` | `nightBg` | 8.23 | 4.5 |
| `nightTextMuted` | `nightRaised` | 6.38 | 4.5 |
| `onSuccess` | `success` | 5.03 | 4.5 |
| `danger` | `bg` | 5.53 | 4.5 |
| `onDanger` | `danger` | 6.54 | 4.5 |
| `warning` | `bg` | 5.01 | 4.5 |
| `info` | `bg` | 5.79 | 4.5 |

`onTomato` on `tomatoTrack` is for large or bold text only (15 bold and up, checked as large text at 3:1). Ordinary small text goes straight on `tomato`.

## Guest colours at a shared table
Eight colours, always shown with the guest's name or first letter, never alone: `#1F5F8B`, `#8A3FA0`, `#1B7F47`, `#A34700`, `#B02A5B`, `#4B5FA8`, `#5B6B00`, `#7A4B2A`.

## Meaning
Colour never carries meaning alone. Sold out has a label, errors have an icon and text, order stages have names.
