# Authentication architecture

## Customer
```mermaid
sequenceDiagram
  participant A as App
  participant S as API
  A->>S: login
  S-->>A: access (15 min) + refresh (30 days)
  Note over A: refresh in secure storage, access in memory
  A->>S: any request, 401
  A->>S: refresh with R1
  S-->>A: new access + R2, R1 is now "previous"
  A->>S: R1 again, later than 30 s
  S-->>A: TOKEN_REUSED, session ended, email sent
```
- Refresh tokens are 256 random bits. Only the SHA-256 is saved. Each use replaces it.
- A 30-second grace answers a repeat of the last token with the same result, because mobile networks drop answers. Later use counts as theft.
- Every request checks the session's state in PostgreSQL, so sign-out works at once.

## Life of a session
| Event | Result |
|---|---|
| Sign-out | This session ends |
| Password changed or reset | All other sessions end |
| Token reuse | That session ends, user is told |
| Address confirmed for the first time by a sign-in code | All earlier ones end |
| Account suspended or deleted | All end |
| 30 days unused, or 180 days old | Ends |

## Codes
6 digits, saved as HMAC, 10 minutes, 5 tries, 60 s between sends, 5 per hour for one address, 20 per hour for one IP. The answer is the same whether the account exists or not.

## Sign-in with a code
Customers only, beside the password (ADR-029). Purpose `SIGN_IN`; name, phone and accepted terms come with the code every time.

| The address | After the right code |
|---|---|
| New | The account is made, without a password |
| Confirmed account | Signed in; only a missing name or phone is filled in |
| Account that nobody confirmed | Password, details and sessions of the earlier try are gone |
| Staff, or suspended | No code is sent and none works |

## Password
10 to 128 characters, checked against a list of leaked passwords, no other rules. Argon2id with 19 MiB, 2 passes, 1 lane, the OWASP minimum; raise until a check takes about 250 ms on the server.

## Lock-out
5 wrong tries: 1 minute, then doubling up to 1 hour, counted per account **and** per IP. The owner of the account can still sign in by code, so nobody can lock out someone else.

## Staff
1. Manager invites; the person sets a password from a 24-hour link.
2. TOTP is required at first sign-in. 10 recovery codes, shown once.
3. In the restaurant, a manager pairs a tablet. Then a 6-digit PIN is enough on that tablet, in that branch, with the limits in [dashboard architecture](admin-architecture.md).
4. PIN: 5 wrong tries lock it for 15 minutes on all devices.

## Table guest
Token of 256 bits, valid for this party only, ends when the table closes. The join code is no secret; it only stops mistakes and strangers. It locks after 10 wrong tries.
