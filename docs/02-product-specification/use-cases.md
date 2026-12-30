# Use cases

## UC-01 Order for delivery

**Who:** Customer or guest. **Before:** Branch open; address in a zone.

1. Open the menu and choose a pizza.
2. Change size, crust, extras; add.
3. Open the basket, check, continue.
4. Confirm phone (guests), address, payment.
5. App sends the expected total and an Idempotency-Key.
6. Server recalculates, saves everything in one transaction, returns the order.
7. Ticket prints; tracking starts.

Other paths:
- Total differs: PRICE_CHANGED, show both, ask again.
- Sold out: ITEM_UNAVAILABLE, offer a swap.
- No answer: retry with the same key.
- Closed: offer scheduling.

## UC-02 Pay online

**Who:** Customer. **Before:** Order PENDING with Whish or card.

1. Server creates the payment and gets the provider link.
2. App opens it in a secure browser tab.
3. Customer pays; provider sends them back.
4. Server asks the provider for the real status.
5. Captured: staff see "Paid, waiting to be accepted".

Other paths:
- Failed: PAYMENT_FAILED; retry or switch to cash for 15 min, then CANCELLED.
- Unknown: keep checking for 30 min; tell the customer not to pay again.
- Callback lost: the worker checks by itself.

## UC-03 Order together at a table

**Who:** Guests. **Before:** Table has a QR code.

1. First guest scans and types a name; the table opens.
2. Others scan, type name and the 4-digit code.
3. Everyone adds to the shared basket.
4. One person sends; one order with a round number is made.
5. First round waits for the waiter to approve, if that setting is on.
6. Kitchen gets one ticket with names.

Other paths:
- QR replaced: TABLE_INACTIVE.
- Basket changed while sending: CART_VERSION_CONFLICT, show and ask again.
- No phone: waiter adds a guest by name.

## UC-04 Split the bill

**Who:** Table guests. **Before:** At least one confirmed round.

1. Guest opens Pay and chooses a way.
2. Server makes a share and reserves those dishes for 10 minutes.
3. Guest pays by Whish, card, or asks for cash.
4. Others see it live.
5. When nothing is left the waiter closes the table.

Other paths:
- Two people claim one dish: second gets ITEM_ALREADY_CLAIMED.
- Payment fails or time runs out: dishes are free again.
- Guests leave: waiter takes the rest, or a manager writes it off with a reason.

## UC-05 Cook

**Who:** Chef. **Before:** Kitchen screen paired.

1. Ticket arrives with sound.
2. Tap: oven, slice, pack or plate, ready.
3. When all dishes of an order are ready the order becomes READY.
4. Waiter, desk and customer see it.

Other paths:
- Wrong tap: undo for 5 s.
- Ingredient finished: switch off; affected open tickets are listed.

## UC-06 Take cash

**Who:** Cashier or waiter. **Before:** Open drawer.

1. Choose the order or table share.
2. Type the money given, in USD, LBP or both.
3. Server calculates change.
4. Payment is saved and linked to the drawer.

Other paths:
- Too little: AMOUNT_TOO_LOW.
- No drawer: NO_OPEN_SHIFT.
- Waiter cash goes to the waiter's own drawer.

## UC-07 Deliver

**Who:** Rider. **Before:** Order READY.

1. Desk assigns the rider.
2. Rider taps Picked up; customer sees the map.
3. Rider taps Arrived.
4. Customer reads a 4-digit code; rider types it; done.

Other paths:
- Customer absent: FAILED with a reason; the order is cancelled and paid money goes back.
- Phone without position: map hides, time stays.

## UC-08 Change what someone can do

**Who:** Owner. **Before:** Has roles.manage.

1. Open Roles or a person.
2. Switch permissions; see a summary.
3. Save; the person's screen updates.

Other paths:
- Giving more than you have: PRIVILEGE_ESCALATION.
- Last owner: LAST_OWNER.

## UC-09 Add a new pizza

**Who:** Chef or manager. **Before:** Has menu.manage.

1. Start empty or import from the catalogue.
2. Name, photo, sizes, options, ingredients.
3. Preview on a phone.
4. Publish.

Other paths:
- Chef without menu.price saves it hidden; manager sets the price.

## UC-10 Refund

**Who:** Manager and a second person. **Before:** Captured payment.

1. Request with amount and reason.
2. Someone else approves.
3. Provider refund or cash from the drawer.
4. Customer is told.

Other paths:
- Provider cannot refund automatically: manual transfer, marked with a reference.
