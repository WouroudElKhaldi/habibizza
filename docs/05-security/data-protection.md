# Data protection

| Data | Why we need it | Kept | Then |
|---|---|---|---|
| Name, phone, email | Account, contact | Until deletion | Removed at once |
| Addresses | Delivery | Until deleted by the customer | Removed |
| Address and phone in orders | Delivery, disputes | 12 months | Blanked; `anonymized_at` set |
| Orders and payments without personal data | Accounting | 10 years (**ask the accountant**) | Deleted by a written procedure |
| Rider position | Live map | 24 hours | Removed |
| Guest names at tables | Split bill | 30 days | Replaced by "Guest" |
| Messages in the app's inbox | What happened to an order or its money | 12 months | Deleted |
| Codes, repeat keys | Safety | 24 hours | Deleted |
| Sessions with IP | Safety | 90 days after end | Deleted |
| Audit log | Control | 24 months | Archived |
| Logs | Finding errors | 30 days | Deleted |

- **In transit:** TLS everywhere, also to the database.
- **At rest:** encrypted disks and backups. TOTP secrets are encrypted again by the API with AES-256-GCM; the key is not in the database.
- **Account deletion:** password or a fresh code by email ([ADR-029](../04-architecture/architecture-decisions.md)), active orders must be finished, sign-out everywhere, personal fields blanked in 24 hours, backups forget after 35 days. Orders stay with no name.
- **Copy of my data:** JSON file, link by email for 24 hours, once a day.
- **Marketing messages** only with a clear yes, and one-tap stop.
- **Database users:** `app` (read and write, cannot change structure), `migrate` (structure, only in deployment), `report` (read, no personal columns).
- Which privacy laws apply depends on where customers live. Lebanon has Law 81/2018. A lawyer should confirm. The rules above aim at the stricter European level.
