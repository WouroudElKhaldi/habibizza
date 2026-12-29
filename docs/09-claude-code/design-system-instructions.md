# Design system instructions

1. Copy [`tokens.json`](../03-design-system/tokens.json) to `packages/tokens`. Write one generator for CSS variables, a Dart `ThemeExtension` and TypeScript names.
2. A test calculates every contrast pair in [colours](../03-design-system/colors.md) and fails under the limit.
3. Bundle the fonts with their licence files.
4. Build components in the order of [components](../03-design-system/components.md), each with all states and golden tests.
5. A published look from the server replaces only the allowed tokens. A broken or missing look falls back to the built-in one.
6. A missing style is a reason to talk, not to invent a one-off value.
7. Names from the reference are not used in the product. The brand name and logo come from settings; until the owner decides, use "Pizzeria" in Fraunces.
