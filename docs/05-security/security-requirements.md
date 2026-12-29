# Security requirements

Target: OWASP ASVS 5.0 level 2, OWASP API Security Top 10 (2023), OWASP MASVS for the app. Chapter numbers point to ASVS 5.0 chapters; confirm the exact requirement numbers at Gate 5.

| ID | Requirement | ASVS chapter | Threats |
|---|---|---|---|
| SR-01 | Every route has a permission mark or is marked public | V8 | T-13 |
| SR-02 | Unknown fields are refused | V2 | T-11 |
| SR-03 | Ownership in the query | V8 | T-10 |
| SR-04 | Argon2id, leaked-password check | V6 | T-01 |
| SR-05 | Access token 15 min, refresh rotation and reuse detection | V7 | T-02 |
| SR-06 | TOTP for staff; fresh sign-in for refunds, roles, settings | V6 | T-05, T-12 |
| SR-07 | Same answer for known and unknown accounts | V6 | T-03 |
| SR-08 | Limits by route, IP and person | V2 | T-01, T-04, T-63 |
| SR-09 | Server-side price, discount, fee, tax | V2 | T-20 |
| SR-10 | Idempotency on all create and money calls | V2 | T-21 |
| SR-11 | Payment confirmed only by asking the provider or by signature | V2 | T-30 |
| SR-12 | Financial rows cannot be deleted; order money cannot change | V2 | T-32 |
| SR-13 | Audit row in the same transaction as a privileged change | V16 | T-12, T-32 |
| SR-14 | Structured logs with an allow-list, no secrets or personal data | V16 | T-41 |
| SR-15 | TLS 1.2 or newer, HSTS | V12 | T-40 |
| SR-16 | CSP without inline script, no framing, nosniff, strict referrer | V3 | T-50, T-51 |
| SR-17 | Upload checks and separate domain | V5 | T-52 |
| SR-18 | Secrets from the environment or store, never in code or app | V13 | T-60 |
| SR-19 | Containers without root, read-only file system | V13 | T-61 |
| SR-20 | No critical or high finding at release | V15 | T-61 |
| SR-21 | App: no secret, secure storage, no sensitive data in backups or screenshots of payment | MASVS | T-02 |

## API Security Top 10 coverage
| Risk | Covered by |
|---|---|
| API1 Object access | SR-03 |
| API2 Authentication | SR-04 to SR-07 |
| API3 Object properties | SR-02, separate output DTOs |
| API4 Resource use | SR-08, page limits, body limits |
| API5 Function access | SR-01 |
| API6 Sensitive flows | SR-08, SR-10, phone code, coupon limits |
| API7 Server-side requests | No user-given address is ever fetched; provider hosts are fixed |
| API8 Misconfiguration | SR-15, SR-16, SR-19 |
| API9 Inventory | Contract test, only `/v1` public |
| API10 Unsafe use of other APIs | SR-11, time limits, checked answers |
