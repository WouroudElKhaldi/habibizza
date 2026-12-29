# Security testing plan

| When | What | Tool or method | Stops the release |
|---|---|---|---|
| Every commit | Secrets | Gitleaks | Yes |
| Every pull request | Code patterns | Semgrep, ESLint security rules | High |
| | Packages | `pnpm audit`, OSV-Scanner for pub and npm | High, critical |
| | Routes without permission mark | Own unit test | Yes |
| | Role matrix: every staff route × every role | Generated from the contract | Yes |
| | Two users: every id route | Generated | Yes |
| | Extra fields on every body | Generated | Yes |
| Every build | Container image | Trivy | High, critical with a fix |
| Weekly on staging | Running system | OWASP ZAP with the contract | High |
| Before launch | Parallel tests: orders, coupons, shares, callbacks | k6 and Jest | Yes |
| | App package | MASVS list, search for secrets in the build | Yes |
| | Outside test by a person who did not build it | Money, roles, tables | High |
| Each quarter | Restore, key change, access review | Runbook | |

A found problem gets a test that fails first, then the fix.
