# Validation rules

The exact limits for every field are in [`openapi.yaml`](openapi.yaml). The API checks them first (422 `VALIDATION_FAILED`, with `details.fields`). Then come the rules a schema cannot express:

| Input | Rule | Error |
|---|---|---|
| Text | Trimmed, Unicode NFC, control characters refused. Shown as text, never as HTML | `VALIDATION_FAILED` |
| Email | Lower case before saving | |
| Phone | E.164; numbers typed without country code use the restaurant's country | `VALIDATION_FAILED` |
| Option choices | Option belongs to a group of this product; group minimum and maximum; option maximum; halves only if `allowsHalves` | `OPTION_RULE_VIOLATED` |
| Two halves | LEFT and RIGHT of the same option become WHOLE | |
| Cart size | 50 lines at most | `VALIDATION_FAILED` |
| Schedule | A free slot in opening hours, up to 7 days ahead | `BRANCH_CLOSED` |
| Address | Point inside an active zone | `OUT_OF_ZONE` |
| Zone polygon | Closed, 4 to 200 points, does not cross itself | `VALIDATION_FAILED` |
| Bill share | Only the fields of its mode; dishes from this party; amount not more than what is left | `ITEM_ALREADY_CLAIMED`, `NOTHING_LEFT_TO_PAY` |
| Theme | Only known tokens, `#RRGGBB`, contrast limits | `CONTRAST_TOO_LOW` |
| Role | Known permissions that the editor has | `PRIVILEGE_ESCALATION` |
| Setting | Known key, shape of that key | `VALIDATION_FAILED` |
