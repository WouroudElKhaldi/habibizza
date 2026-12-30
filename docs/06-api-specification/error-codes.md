# Error codes

Every error has the same shape. The app switches on `code`, never on `message`.

```json
{
  "error": {
    "code": "OUT_OF_ZONE",
    "message": "We do not deliver there yet.",
    "requestId": "req_8f2c",
    "details": {}
  }
}
```

| Code | HTTP | Meaning | What the app does |
|---|---|---|---|
| `VALIDATION_FAILED` | 422 | A field is missing or wrong | Show the message next to the field |
| `INVALID_CREDENTIALS` | 401 | Wrong details. Same answer whether or not the account exists | Clear the password, keep the email |
| `ACCOUNT_LOCKED` | 429 | Too many wrong tries | Show the wait time |
| `UNAUTHENTICATED` | 401 | No valid access token | Refresh once, then sign in |
| `SESSION_EXPIRED` | 401 | Refresh token expired or revoked | Go to sign-in, keep the cart |
| `TOKEN_REUSED` | 401 | An old refresh token was used. All sessions from it are ended | Go to sign-in and explain |
| `FORBIDDEN` | 403 | Signed in but not allowed | Hide the action |
| `NOT_FOUND` | 404 | Missing, or belongs to someone else | Show the empty state |
| `RATE_LIMITED` | 429 | Too many requests | Wait for Retry-After |
| `CODE_INVALID` | 422 | Wrong code or ticket | Shake the field, show tries left |
| `CODE_EXPIRED` | 422 | Code too old | Offer a new code |
| `ORDER_IN_PROGRESS` | 409 | Account has an active order | Explain |
| `CART_VERSION_CONFLICT` | 409 | Cart changed elsewhere. Body has the new cart | Replace the cart, tell the user |
| `CART_EMPTY` | 422 | Nothing to order | Go to the menu |
| `OPTION_RULE_VIOLATED` | 422 | Too few or too many choices in a group | Scroll to that group |
| `ITEM_UNAVAILABLE` | 409 | Something sold out | Mark the line, offer a swap |
| `COUPON_INVALID` | 422 | Code cannot be used. details.reason says why | Show the reason |
| `OUT_OF_ZONE` | 422 | We do not deliver there | Offer pickup |
| `BELOW_MINIMUM` | 422 | Under the minimum order | Show how much is missing |
| `BRANCH_CLOSED` | 409 | Closed or paused | Offer scheduling |
| `PRICE_CHANGED` | 409 | Total differs from the one shown. Body has the new quote | Show old and new, ask again |
| `IDEMPOTENCY_MISMATCH` | 422 | Same key used with different content | Bug. Make a new key |
| `IDEMPOTENCY_IN_PROGRESS` | 409 | First request still running | Retry after 1 second |
| `ORDER_NOT_CANCELLABLE` | 409 | Kitchen already started | Offer to call |
| `ORDER_STATE_INVALID` | 409 | That step is not allowed now | Reload the order |
| `SIGNATURE_INVALID` | 400 | Webhook not from the provider | Log and alert |
| `TABLE_INACTIVE` | 404 | QR code replaced or table off | Ask a waiter |
| `TABLE_OCCUPIED` | 409 | Table already open | Choose another |
| `JOIN_CODE_REQUIRED` | 409 | Table already has guests | Ask for the 4-digit code |
| `JOIN_CODE_INVALID` | 422 | Wrong table code | Try again |
| `SESSION_CLOSED` | 410 | The table was closed | Thank the guest, show the receipt |
| `ITEM_ALREADY_CLAIMED` | 409 | Someone else is paying for it | Refresh the bill |
| `NOTHING_LEFT_TO_PAY` | 409 | Bill is covered | Show paid |
| `SHARE_LOCKED` | 409 | Payment in progress | Wait or cancel |
| `WRONG_AMOUNT` | 409 | A wrong amount came in and must go back first | A manager sends it back and confirms that |
| `BILL_NOT_SETTLED` | 409 | Money is still owed | Show the amount |
| `SHIFT_ALREADY_OPEN` | 409 | Drawer already open | Go to it |
| `NO_OPEN_SHIFT` | 409 | Open the drawer first | Open drawer dialog |
| `AMOUNT_TOO_LOW` | 422 | Cash given is less than the bill | Show the missing amount |
| `ALREADY_PAID` | 409 | Paid already | Reload |
| `HANDOVER_CODE_INVALID` | 422 | Wrong delivery code | Ask again |
| `VERSION_CONFLICT` | 409 | Someone else edited it | Show both versions |
| `FILE_NOT_ALLOWED` | 422 | Wrong type or too big | Explain limits |
| `CONTRAST_TOO_LOW` | 422 | Text would be hard to read | Suggest a colour |
| `LAST_OWNER` | 409 | The last owner cannot be removed | Explain |
| `PRIVILEGE_ESCALATION` | 403 | You cannot give access you do not have | Explain |
| `ROLE_IN_USE` | 409 | Role still has people | List them |
| `REFUND_TOO_LARGE` | 422 | More than was paid | Show the maximum |
| `SAME_PERSON` | 409 | The person who asked cannot approve | Ask someone else |
| `REVIEW_NOT_ALLOWED` | 409 | Only after delivery, once per product | Hide the button |
| `INTERNAL_ERROR` | 500 | Something broke. Has a requestId | Offer retry |
