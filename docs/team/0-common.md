# Common rules for everyone

The owner asked to split the design and front end across sessions, so they can see it soon.
Repo: `C:\Users\wouro\Desktop\projects\pizza-blueprint\habibizza`. pnpm workspace, TypeScript 6, React 19.3.0, Next 16.5.3, Expo SDK 58 (React Native instead of Flutter; the owner agreed). Design phase only: live FAKE data, no backend.

| Who | Owns only |
|---|---|
| "App development from plan" (lead) | packages/fixtures, shared, pizza, tokens, contracts; apps/mobile except the folders below; root files; docs |
| "Hello" | apps/dashboard |
| "Pizza blueprint open decisions" | apps/table, packages/ui |
| "App idea review" | apps/mobile/src/pizza, apps/mobile/src/motion, apps/mobile/src/tracking |

- Edit only your folders. Need a change elsewhere? Message the lead.
- Only the lead runs `pnpm install` and makes git commits. All package.json files exist already.
- Stop only processes you started. Ports: dashboard 3000, table 3002, phone app on web 8081.

## Data
`packages/fixtures/src/types.ts` is the contract: `World`, every `Action`, error codes. `menu.ts`: products, groups, `Pick`, `sceneOf()`, `halalFor()`, `allergensFor()`. `api.ts` lists the helpers. `world.ts` and `pricing.ts` are being written now, so running fails until the lead messages you; build against the types meanwhile.
Pattern: one store per window, `createStore(browserStorage())`, made only in the browser, read with `useSyncExternalStore`. `dispatch(action)` returns `{ok:true}` or `{ok:false, code}`. All windows on http://localhost:3000 share the world live through localStorage.

## The owner's own decisions
- Mark all halal food. Make non-halal unmistakable and say what it contains (pork, alcohol). In the builder the mark changes live.
- Tables order several rounds and people join late, so they pay at the END. Receipts print only at payment.
- USD main, LBP second, more currencies possible later.
- Tax inside prices or added on top: a setting. Whish: simulation, demo API or real API: a setting. The owner's Whish QR code can take payments without integration; staff confirm it (`qr.confirm`). Codes by email first.
- Everything free. No photos: pizzas come from `pizzaSvg(sceneOf(product))` in `@hbz/pizza`.

## Look
- Brand: `brand/habibizza-brand-board.png`. Cream pages, deep green cards, tomato main button, gold accents. "Made with love, habibi."
- Only values from `packages/tokens` (web: `tokens.css` variables, phone: `tokens` and `springOf`). Never a raw colour, size or duration.
- Plus Jakarta Sans; IBM Plex Sans Arabic for Arabic; JetBrains Mono on tickets. Web: `next/font` as `--font-sans`, `--font-mono`.
- English and Arabic always together: `const t = translator(lang); t('Send', 'إرسال')`. Start and end, never left and right. The pizza never mirrors.
- Money only through `formatMoney`. Smallest text 13. Touch targets 48, staff screens 64. Visible focus. Reduced motion respected.
- Loading, empty, error and offline states. Texts from `docs/02-product-specification/error-states.md`.
- Never use the name "forno" or pictures from `01-reference-analysis`; frame sheets are for timing only.

## When finished
Message the lead: what works, what you ran and the result, what is missing or not checked. Do not call something working that you have not run.
