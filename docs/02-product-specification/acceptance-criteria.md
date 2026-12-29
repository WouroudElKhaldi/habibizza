# Acceptance criteria

Each row is at least one automated test. None may be marked done without a passing run.

| ID | Scenario | Pass when |
|---|---|---|
| AC-01 | Registration and login | Code arrives; wrong code 5 times locks it; sign-in works on two devices; a known and an unknown email get the same answer and similar time |
| AC-02 | Browsing | 200 products scroll with under 1 % slow frames; Arabic search "فطر" finds Funghi |
| AC-03 | Customising | Group limits enforced by app and server; price equals server price for 1,000 random builds |
| AC-04 | Basket | Same pizza with other choices makes 2 lines; old version gets 409 and no lost items |
| AC-05 | Checkout | Median under 60 s with 8 new users; changed price is never accepted silently |
| AC-06 | Successful payment | Order becomes payable to staff only after the server has asked the provider; under 10 s in 95 % |
| AC-07 | Failed payment | Status PAYMENT_FAILED; retry works; basket is kept; no kitchen ticket |
| AC-08 | Same callback twice | 10 parallel copies: 1 captured payment, 1 history row, 1 notification |
| AC-09 | Same order sent twice | 20 parallel requests with one key: 1 order, 20 equal answers |
| AC-10 | Cancelling | Works until the oven; after that ORDER_NOT_CANCELLABLE; paid orders get a refund request |
| AC-11 | Status updates | Visible in under 2 s; after 30 s offline the app shows the right state without replay |
| AC-12 | Staff processing | Accept, cook, deliver with four roles; every step has a history row with a name |
| AC-13 | Availability | Ingredient off: options gone within 5 s everywhere; an order with it is refused |
| AC-14 | Forbidden access | Every staff endpoint called by customer, no one, and each role: exactly the matrix |
| AC-15 | Expired session | Refresh once in the background; revoked session goes to sign-in and keeps the basket |
| AC-16 | Network drops at checkout | Cut at 5 points: 0 or 1 order, never 2, and the app finds out which |
| AC-17 | Table of four | 4 phones, 1 basket, 1 kitchen ticket with 4 names |
| AC-18 | Split bill | By item, equal, amount, mixed: parts add up to the bill in 10,000 random tables |
| AC-19 | Two people pay one dish | Exactly one succeeds |
| AC-20 | Permission changed while working | Button disappears and server refuses within 5 s |
| AC-21 | Drawer | Expected cash equals float + cash payments − change − pay-outs, in both currencies |
| AC-22 | Looks | A low-contrast colour is refused; publish shows in the app within 1 minute; going back works |
