# API architecture

- REST, JSON, base `/v1`. Contract first: [`openapi.yaml`](../06-api-specification/openapi.yaml) changes before code. CI fails when code and contract differ.
- A breaking change means `/v2`, and `/v1` stays at least 6 months, because phones update slowly.
- **Pages** use cursors, 20 by default, 100 at most. No endpoint returns an unlimited list.
- **Repeat safety**: create and money calls need an `Idempotency-Key`. Same key and same content returns the saved answer; other content is refused.
- **Conflicts**: carts, orders and settings carry a `version`.
- **Cache**: `/menu` and `/theme` have an ETag and `no-cache`: the client always asks and gets a short 304 when nothing changed. Sold out is gone within 5 seconds (AC-13).
- **Time** ISO 8601 UTC. **Money** integer minor units. **Language** by `Accept-Language`; both names are sent for the menu.
- **Every answer** has `X-Request-Id`, also shown in error screens for support.
- **Limits**: JSON body 100 KB, 40 choices per item, 100 items per till order. Photos go straight to storage by a signed link.

## Events
`event: order.updated`, `id: <outbox id>`, `data: {"orderId","status","version"}`. The event says *what changed*, the client loads the details. So an event can never show data to someone who may not see it. Heartbeat every 20 s.
