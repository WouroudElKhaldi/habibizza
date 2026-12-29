# Indexing strategy

Every foreign key has an index, or is the first column of one, except audit-style ids that are not foreign keys. Full list: [data dictionary](../04-architecture/data-dictionary.md).

| Question asked often | Index |
|---|---|
| Live orders of a branch | `ix_orders_live`, only unfinished orders, so it stays tiny |
| My orders, newest first | `orders (user_id, created_at desc)` |
| Kitchen queue of a station | `order_items (station_id, kitchen_stage)` |
| Open party of a table | `uq_session_open_table` |
| Unsent events | `ix_outbox_pending`, only unsent and not given up, by the time of the next try |
| Search by name | `ix_products_search`, trigram |
| Refresh token | unique hash |

- Arabic and description search: 200 products fit in memory, so the API searches a prepared list. A search server is not needed.
- `EXPLAIN (ANALYZE, BUFFERS)` for each query above goes into the Phase 18 report, with the baseline data.
- N+1: a test counts queries per endpoint. Lists may use 6 at most.
- Once `audit_logs` or `outbox_events` pass 10 million rows, split them by month. Not before.
