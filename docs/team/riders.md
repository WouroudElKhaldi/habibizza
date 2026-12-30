# Riders: how to use them

Phase 13, 30 December 2026. UC-07, T-42, T-43.

## For the desk
- `GET /staff/riders`: who can deliver in this branch, those at work with the least to do first. Whoever holds `deliveries.progress` counts.
- `POST /staff/deliveries/{id}/assign` works from the moment an order is accepted, and also on the way: the next rider goes on with the same order. The first one hears `delivery.taken`.

## For the rider
- `GET /staff/deliveries` gives open trips. A rider sees only their own; with `deliveries.assign` all of the branch. The most urgent (`dueAt`) comes first.
- `orderStatus` `READY`: the food can be picked up. `items` is what belongs in the bag, without dishes that were taken off; `containsHaram` says "pork" or "alcohol".
- `collectMinor` is what to take at the door. 0 on a running trip is certain: nothing is to be paid any more. After the trip `address` and `items` are empty.
- `today.cashMinor` is what the rider still carries. It goes down when the till takes the cash (`POST /staff/payments/cash`), and stays overnight.
- One step after the other: `PICKED_UP`, `ARRIVED`, `DELIVERED`. Arrived may be left out.
- `DELIVERED` needs the four digits of the guest. Five tries in ten minutes. A manager can finish a trip without them.
- `FAILED` needs `failureReason`. The order is cancelled, money that was paid goes back, and the phone number gets closer to "online only" (BR-35).
- `GET /staff/deliveries/events` sends `order.updated` for every change of an own trip, also when the food is ready.

## Where the rider is
- `POST /staff/deliveries/location`: only between pick-up and arrival. Everything else is ignored without an error.
- The guest's line gets `order.position` at most every five seconds. It never says where: load the order again.
- Only the last place is saved, and it is deleted on arrival.
