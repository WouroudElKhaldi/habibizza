# Flutter instructions

Read: [Flutter architecture](../04-architecture/flutter-architecture.md), [components](../03-design-system/components.md), [screen guidelines](../03-design-system/screen-guidelines.md).

1. `design/` first, with a gallery page (`/dev/gallery`, not in release builds) that shows every component in every state, in English and Arabic, at text size 100 % and 200 %.
2. One feature at a time: model, repository with fake JSON, notifier with tests, screen with tests. The real API comes in Phase 14.
3. Every screen has loading, empty, error and offline before it counts as done.
4. `ref.watch(provider.select(...))` in lists. `const` where possible. Lists are always lazy.
5. Never do heavy work in `build`. Parse the menu in an isolate when it takes more than 8 ms.
6. Errors: repositories return a typed failure; notifiers turn it into a state; widgets show it. No `print`.
7. Golden tests run on one fixed platform (Linux in CI) with bundled fonts.
8. Permissions (location, notifications) are asked at the moment they help, with a sentence before.
