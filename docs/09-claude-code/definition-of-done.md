# Definition of Done

A phase is done when **all** are true:

1. Everything under "Build" in its prompt exists. No TODO left without a number in the issue list.
2. Every line under "Done when" was checked by running something, and the output is in the summary.
3. `pnpm lint`, `pnpm typecheck`, `pnpm test`, `flutter analyze`, `flutter test` are green.
4. The [review checklist](code-review-checklist.md) is ticked.
5. No fake is presented as real. Fakes are named `Fake…` and cannot start in production.
6. Nothing from an earlier phase broke.
7. The summary says honestly what does not work or was not checked.
8. The owner has seen it run and said yes.
