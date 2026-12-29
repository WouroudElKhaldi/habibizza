# Phase 2: Design system

**Goal:** All components and the pizza canvas, before any screen.

**Needs first:** phase 1.

Copy everything below the line into Claude Code.

---

Do Phase 2 ("Design system") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Reference screens](../../01-reference-analysis/screen-inventory.md)
- [Tokens](../../03-design-system/design-tokens.md)
- [Components](../../03-design-system/components.md)
- [Motion system](../../03-design-system/motion-system.md)
- [Instructions](../../09-claude-code/design-system-instructions.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

You need these answers from me. Ask now, all at once, with your suggestion. Go on with parts that do not depend on them:
- Brand name, logo and who makes the pizza pictures

Show me a short plan (at most 15 lines), then build:
1. `packages/tokens` with generator and contrast test
2. Fonts, English and Arabic
3. Flutter components with gallery page
4. `packages/ui` for the web with the same names
5. Motion blocks: `SpringValue`, `RollingPrice`, `BlurSwitcher`, `PizzaCanvas` in a still version
6. Motion lab page
7. Art for one pizza in layers (simple own drawings are fine)

Write tests together with the code.

Done when, each shown by a command and its output:
- Gallery shows every component in every state, both languages, 200 % text
- Contrast test passes
- Golden tests exist for all components
- Grep finds no raw colour outside tokens
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
