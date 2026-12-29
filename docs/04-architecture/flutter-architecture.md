# Flutter architecture

```
apps/mobile/lib/
  main.dart  app.dart  router.dart
  core/        api (generated client, interceptors), auth, storage, money, l10n, analytics, errors
  design/      tokens.g.dart, theme.dart, components/, motion/
  features/
    menu/  builder/  cart/  checkout/  tracking/  orders/  table/  account/  search/  support/
      data/          repository, DTO to model
      domain/        Freezed models, pure rules
      presentation/  screens, widgets, Riverpod notifiers
```

| Topic | Rule |
|---|---|
| Direction | presentation → domain ← data. `design/` knows no feature. Features do not import each other; shared data goes through `core/` providers |
| State | Riverpod with code generation. Server data in `AsyncNotifier`. Screen-only state in the widget. No business rule in a widget |
| Navigation | GoRouter with typed routes. Guards: `/account` needs sign-in, `/checkout` needs a non-empty basket, `/t/:token` opens a table |
| Network | Dio. Order of interceptors: request id, token, refresh (one at a time, others wait), retry for GET only (3 times, growing wait), error mapping |
| Contracts | Client is generated from `openapi.yaml`. Never written by hand. Domain models are separate, so a server change breaks in one place |
| Secrets | Refresh token in secure storage. Access token in memory only. Nothing secret in the app |
| Offline | Menu cached on disk with its ETag. Basket changes wait in a queue and replay with the same Idempotency-Key. Orders are never queued |
| Checkout | Key is made when the page opens and saved before sending. After a crash the app asks with the same key |
| Payment | Opens with the system browser tab, returns by app link, then reads `GET /payments/{id}` |
| Live | One SSE connection for the open order. Pauses in background, reloads on return |
| Push | Permission asked after the first order, with a reason |
| Images | Cached, decoded at display size, blurhash first |

`PizzaScene` is the shared model of a pizza (size, crust, sauce, toppings per half, bake level, cuts). Menu, builder, basket and tracking all draw from it, so the pizza is always the same.
