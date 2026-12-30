# Authentication specification

The design is in [authentication architecture](../04-architecture/authentication.md). This page holds the exact values.

| Item | Value |
|---|---|
| Access token | JWT, EdDSA (Ed25519), 15 min, claims `sub`, `sid`, `kind`, `iat`, `exp`, `iss`, `aud`. No name, email or permission inside |
| Signing keys | Two keys at a time with `kid`; new key every 90 days |
| Refresh token | 32 random bytes, base64url; 30 days from last use; 180 days at most |
| Staff cookie | `__Host-staff`; Secure; HttpOnly; SameSite=Strict; Path=/; 12 h with PIN, 8 h with full sign-in |
| CSRF | Random value tied to the session, header `X-CSRF-Token`, on everything except GET |
| Argon2id | m=19456, t=2, p=1 at least; saved with its settings; rehash at sign-in when settings change |
| Code | 6 digits, HMAC-SHA-256, 10 min, 5 tries. Made for one purpose: a code to sign in cannot delete the account |
| TOTP | 30 s, 6 digits, one step of tolerance, a code works once |
| Table guest token | 32 random bytes, SHA-256 saved, ends with the party |

## Limits
| Action | Per account or number | Per IP |
|---|---|---|
| Sign-in with a password | 5, then growing wait | 30 per 15 min |
| Sign-in with a code | 5 tries per code | 30 per 15 min, together with the password |
| Register | | 5 per hour |
| Send code | 1 per min, 5 per hour | 20 per hour |
| Password reset | 3 per hour | 10 per hour |
| Refresh | 30 per min | 120 per min |
| Place order | 5 per 10 min | 20 per 10 min |
| Join table | 10 wrong codes per party | 60 per 10 min |
| Other reads | 120 per min | 600 per min |

Restaurant Wi-Fi puts many guests behind one IP. So table routes are limited mainly by guest token, and the IP limits above for joining are set high.
