# Non-functional requirements

| ID | Requirement | How it is checked |
|---|---|---|
| NFR-01 | Read requests p95 under 300 ms | k6 under the baseline below |
| NFR-02 | Write requests p95 under 500 ms, without provider time | k6 |
| NFR-03 | Status change visible on other screens in under 2 s (p95) | k6 with event listeners |
| NFR-04 | 60 frames per second: under 1 % slow frames in the five hero flows | Flutter profile run on the baseline phone |
| NFR-05 | App opens to a usable menu in under 2.5 s, warm cache | Profile run |
| NFR-06 | Table page usable in under 3 s on slow 4G, first load under 250 KB of script | Lighthouse |
| NFR-07 | 99.5 % monthly availability in opening hours | Uptime monitor |
| NFR-08 | Lose at most 5 minutes of data, be back within 1 hour | Restore drill each quarter |
| NFR-09 | WCAG 2.2 AA for app, table page and dashboard | Automated checks and one manual screen-reader pass |
| NFR-10 | English and Arabic complete; no missing texts | Build fails on a missing key |
| NFR-11 | Tests: 80 % of lines for domain code, 100 % of money and permission branches | CI |
| NFR-12 | No critical or high known vulnerability at release | CI scan |

## Baseline
Not measured yet. These numbers define the test, they are not results.

| Item | Value |
|---|---|
| API and worker | 1 machine, 4 CPU, 8 GB; 2 API processes, 1 worker |
| Database | PostgreSQL 18, 2 CPU, 4 GB, SSD |
| Redis | 1 GB |
| Data | 200 products, 20,000 customers, 200,000 orders |
| Load | 100 menu requests/s, 5 orders/s for 10 min, 500 open event streams, 40 tables active |
| Android phone | Mid-range 2023 class, for example Galaxy A34 |
| iPhone | iPhone 12 |
