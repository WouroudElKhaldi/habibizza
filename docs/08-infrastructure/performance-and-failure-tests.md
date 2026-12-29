# Load and failure tests

Baseline and goals: [non-functional requirements](../02-product-specification/non-functional-requirements.md). Start file: [`load-test.js`](load-test.js). It covers menu and basket. Phase 18 adds the rest.

| Test | How | Pass |
|---|---|---|
| Normal evening | Menu 100/s, orders 5/s, 10 min | NFR-01, NFR-02 |
| Rush | Three times normal for 2 min | No wrong data; slower is fine |
| Same order 20 × at once | One key | 1 order |
| Same callback 10 × at once | One event | 1 capture |
| Last pizza in stock | 50 people at once | Sold once |
| 500 screens listening | Event streams for 1 h | Memory flat, NFR-03 |
| Stop Redis in a rush | `docker stop` | Orders go on |
| Stop the worker 5 min | | Everything sent after, once |
| Kill the API while ordering | | 0 or 1 order each |
| Provider answers after 30 s | Fake provider | Order pages stay fast |
| Database restart | | Back in 30 s without help |

Write down machine, version, data size and raw output with every result. Without that, a number means nothing.
