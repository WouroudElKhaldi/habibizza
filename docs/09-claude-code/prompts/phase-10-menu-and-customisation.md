# Phase 10: Menu and customisation

**Goal:** Products, options, ingredients, availability, looks.

**Needs first:** phase 9.

Copy everything below the line into Claude Code.

---

Do Phase 10 ("Menu and customisation") of the pizzeria platform. Do only this phase.

Read first:
- `CLAUDE.md`
- [Rules BR-01 to BR-08, BR-50 to 53](../../02-product-specification/business-rules.md)
- [Catalogue](../../10-pizza-catalogue/README.md)
- [Validation](../../06-api-specification/validation-rules.md)

Before you start, check that the phases it needs are done: run the full test suite. If it is red, stop and tell me.

Show me a short plan (at most 15 lines), then build:
1. Modules restaurant, branches, catalog, customization, inventory, looks
2. Endpoints under Restaurant and branches, Menu, Menu management, Looks and settings
3. `CustomizationService.validate()` as pure rules
4. `/menu` with ETag, renewed in under 5 s after a change
5. Search in English and Arabic: letters أ إ آ ا equal, ة equals ه, diacritics ignored
6. Catalogue import, switched off

Write tests together with the code.

Done when, each shown by a command and its output:
- AC-13 and AC-22 pass
- Turning off one ingredient hides its options and required products
- Import of all pizzas works twice without doubles
- `/menu` with 200 products under 300 ms p95 on a developer machine
- Everything in `docs/09-claude-code/definition-of-done.md`

Finish with: what you built, what you ran and the results, what is missing or not checked, and what you need from me.
