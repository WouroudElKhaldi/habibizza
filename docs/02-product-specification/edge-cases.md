# Edge cases

| Case | What happens |
|---|---|
| Guests move to another table | Waiter moves the party; shares, rounds and links stay |
| Someone keeps a photo of the QR code | First-round approval, and one tap replaces the code |
| A guest leaves without paying | Their dishes stay on the bill; waiter sees who |
| Guest's phone battery dies | Rejoin with same name and code; waiter confirms |
| Two guests with one name | Second becomes "Omar 2" |
| Paid share, then a dish is cancelled | Refund for that share; the bill never becomes negative |
| Payment arrives after the share expired | If the dishes are free: accept. If taken: refund automatically and tell the guest |
| Payment arrives after the order was cancelled | Refund automatically, alert staff |
| Whish callback never comes | Worker asks at 15 s, 30 s, 1, 2, 5, 10, 20 and 30 min |
| Ingredient ends while in a basket | Line is marked at next read; order is refused |
| Price edited during checkout | PRICE_CHANGED |
| Code used up between basket and order | COUPON_INVALID, order not made, basket kept |
| Closing after midnight | Hours may pass 24:00; day belongs to opening time |
| Clock change in Lebanon | Hours are kept in local time with a named zone |
| Kitchen screen offline | Shows time of last update in red; paper ticket printing continues if set |
| App opened from an old push message | Shows the current state |
| Account deleted with history | Orders stay without personal data |
| Rider's phone loses position | Last point fades after 60 s, then only time |
| Very long Arabic names | Two lines, then cut with full text for screen readers |
| Customer changes phone language in a basket | Names change, choices stay |
