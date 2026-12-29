# Testing instructions

| Level | Tool | Covers |
|---|---|---|
| Rules | Jest | Price, options, states, split bill. Also random tests with fast-check |
| API with database | Jest, supertest, real PostgreSQL and Redis | Every endpoint: success, refusals, rights |
| Contract | Answers checked against `openapi.yaml` | Every endpoint |
| Parallel | `Promise.all` with separate connections | AC-08, AC-09, AC-19, coupon, stock |
| Flutter | unit, widget, golden, integration | Notifiers, states, languages, main flows |
| Motion | `tester.pump(duration)` | Values at 0, 50, 100 %, interruption, disposal (`leak_tracker`) |
| Web | Vitest, Playwright, axe | Roles, live updates, table of four with four browsers |

- Test names say the rule: `BR-43 first guest takes the extra cent`.
- Every acceptance row from AC-01 to AC-22 has a test with its number.
- No sleeping, no real network, no shared data. Fake clock, fake provider with modes: success, fail, slow, silent, twice, wrong amount.
- A flaky test is a bug. Fix or remove it the same day.

### Random tests for the split bill
For any table (1 to 8 guests, 1 to 30 dishes, any mix of modes, discounts, service charge): parts add up exactly to the bill; no part is negative; order of paying changes nothing.
