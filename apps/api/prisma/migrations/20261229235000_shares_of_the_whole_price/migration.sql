-- A guest pays a dish with its part of tax, service and discount (BR-44), and with tax on top that is more than its menu price.
-- Until now a share could only hold the menu price. Now: at most what the dish costs on the bill, and all shares together at most the round.
SET lock_timeout = '5s';

CREATE OR REPLACE FUNCTION guard_share_item() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE round orders%ROWTYPE; dish BIGINT; dishes BIGINT; owed BIGINT; used BIGINT; used_round BIGINT;
BEGIN
  -- Two guests who take the same dish at the same moment wait for each other here.
  SELECT o.* INTO round FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.id = NEW.order_item_id FOR NO KEY UPDATE OF o;
  IF (SELECT session_id FROM bill_shares WHERE id = NEW.share_id) IS DISTINCT FROM round.table_session_id THEN
    RAISE EXCEPTION 'order item belongs to another party' USING ERRCODE = 'check_violation';
  END IF;
  SELECT round.total_minor - COALESCE(SUM(amount_minor), 0) INTO owed FROM order_adjustments WHERE order_id = round.id;
  SELECT SUM(line_total_minor), SUM(line_total_minor) FILTER (WHERE id = NEW.order_item_id) INTO dishes, dish FROM order_items i
   WHERE order_id = round.id AND NOT EXISTS (SELECT 1 FROM order_adjustments a WHERE a.order_item_id = i.id AND a.type = 'VOID');
  IF dish IS NULL THEN RAISE EXCEPTION 'order item was taken off the bill' USING ERRCODE = 'check_violation'; END IF;
  SELECT COALESCE(SUM(b.allocated_minor), 0), COALESCE(SUM(b.allocated_minor) FILTER (WHERE b.order_item_id = NEW.order_item_id), 0) INTO used_round, used
    FROM bill_share_items b JOIN bill_shares s ON s.id = b.share_id JOIN order_items i ON i.id = b.order_item_id
   WHERE i.order_id = round.id AND s.status <> 'CANCELLED' AND (b.share_id, b.order_item_id) <> (NEW.share_id, NEW.order_item_id);
  -- Rounded up, because one dish of a round carries the extra cent; the second check keeps the sum right.
  IF (dishes > 0 AND used + NEW.allocated_minor > ceil(owed::numeric * dish / dishes)) OR used_round + NEW.allocated_minor > owed THEN
    RAISE EXCEPTION 'order item is already covered by another share' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
