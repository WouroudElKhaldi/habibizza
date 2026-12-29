# Authentication requirements

| Who | How | Header or cookie |
|---|---|---|
| Public | nothing | |
| Customer | Access token | `Authorization: Bearer …` |
| Guest | Cart token, or tracking token after ordering | `X-Guest-Token` |
| Table guest | Token from joining | `X-Table-Token` |
| Paired device | Device token, only to sign in by PIN | `X-Device-Token` |
| Staff | Session cookie, plus CSRF on changes | `__Host-staff`, `X-CSRF-Token` |

- Which one each endpoint needs is in the [endpoint inventory](endpoint-inventory.md).
- When a customer token and a guest token are both sent, the customer counts, and the guest token is used only by `/carts/merge`.
- `EventSource` in browsers cannot send headers. The dashboard uses its cookie. The table page and app read the stream with `fetch` or Dio. **Tokens never go in an address.**
- 401 means "sign in again", 403 means "not allowed", 404 means "not there or not yours".
