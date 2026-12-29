# Design first: how fake data works

The app and dashboard are built completely with fake data, reviewed by the owner, and connected to the server later without changing a screen.

## Rules
1. **Shape of the data = the contract.** Fixtures in `packages/fixtures/*.json` must pass the schemas in `openapi.yaml`. So the real server fits later.
2. **Screens never know.** They talk to an interface such as `MenuRepository`. `FixtureMenuRepository` answers now, `ApiMenuRepository` in Phase 14. One setting (`DATA=fixtures`) chooses.
3. **Feel real.** Answers take 300 ms. Loading, empty and error states can be seen.
4. **Behave real.** The fake basket adds up, limits work, the fake table is shared between browser windows (`BroadcastChannel`), the fake kitchen moves dishes.
5. **Fake prices are only for show.** The small calculator lives in the fixture folder. It is thrown away in Phase 14 and never copied to the server. The server gets its own, tested one.
6. **Label it.** A small "Demo" mark is visible in every fixture build. A release build with fixtures must fail.
7. **Fake people only.** Invented names, +961 70 000 000 numbers, no real portraits, nothing from the reference video.

## Demo panel
Shake the phone or triple-tap the logo; `Ctrl + .` on the web.
- State: normal, loading, empty, offline, server error, sold out, closed
- Payment: paid, failed, slow, unknown
- Order: next stage, late, rejected, cancelled
- Time: 1 ×, 5 ×, 20 ×
- Language, text size, reduced motion
- Role (dashboard)

## The review
For each screen and animation the owner writes one word: **keep**, **change** (and what), or **remove**. "I do not like it" is a fine answer; Claude Code then shows two different versions to choose from.

Changing a design now costs minutes. After the server is connected it costs days. So be picky here.
