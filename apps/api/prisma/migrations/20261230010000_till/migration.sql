-- The till: what was in the drawer before, what rounding kept, and which drawer a cash refund left from
SET lock_timeout = '5s';

ALTER TABLE cash_shifts
  ADD COLUMN opening_expected JSONB,
  ADD COLUMN follows_shift_id UUID,
  ADD CONSTRAINT cash_shifts_follows_shift_id_fkey FOREIGN KEY (follows_shift_id) REFERENCES cash_shifts (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT ck_shift_counted CHECK ((closed_at IS NULL) = (counted_cash IS NULL) AND (closed_at IS NULL) = (expected_cash IS NULL));
-- A counted drawer is taken over once
CREATE UNIQUE INDEX cash_shifts_follows_shift_id_key ON cash_shifts (follows_shift_id);

ALTER TABLE payments
  ADD COLUMN rounding_minor BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN next_check_at TIMESTAMPTZ(3);
-- The worker asks the provider about these, the longest waiting first
CREATE INDEX ix_payments_to_check ON payments (next_check_at) WHERE next_check_at IS NOT NULL;

ALTER TABLE refunds
  ADD COLUMN cash_shift_id UUID,
  ADD COLUMN cash_given JSONB,
  ADD COLUMN exchange_rate DECIMAL(18, 6),
  ADD COLUMN next_check_at TIMESTAMPTZ(3),
  ADD CONSTRAINT refunds_cash_shift_id_fkey FOREIGN KEY (cash_shift_id) REFERENCES cash_shifts (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT ck_refund_cash CHECK ((cash_shift_id IS NULL) = (cash_given IS NULL));
CREATE INDEX refunds_cash_shift_id_idx ON refunds (cash_shift_id);
CREATE INDEX ix_refunds_to_check ON refunds (next_check_at) WHERE next_check_at IS NOT NULL;

-- Money goes only into and out of an open drawer. Reading the row with a lock makes whoever counts wait for it, and the other way round.
CREATE FUNCTION guard_drawer() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE drawer cash_shifts; shift UUID; home UUID;
BEGIN
  IF TG_TABLE_NAME = 'cash_movements' THEN shift := NEW.shift_id; ELSE shift := NEW.cash_shift_id; END IF;
  IF shift IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO drawer FROM cash_shifts WHERE id = shift FOR SHARE;
  IF drawer.closed_at IS NOT NULL THEN RAISE EXCEPTION 'this drawer has been counted' USING ERRCODE = 'object_not_in_prerequisite_state'; END IF;
  IF TG_TABLE_NAME = 'refunds' THEN
    SELECT COALESCE(o.branch_id, branch_of_party(b.session_id)) INTO home FROM payments p LEFT JOIN orders o ON o.id = p.order_id LEFT JOIN bill_shares b ON b.id = p.bill_share_id WHERE p.id = NEW.payment_id;
    IF home <> drawer.branch_id THEN RAISE EXCEPTION 'refunds belongs to another branch or party' USING ERRCODE = 'check_violation'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_cash_movements_open BEFORE INSERT ON cash_movements FOR EACH ROW EXECUTE FUNCTION guard_drawer();
CREATE TRIGGER tg_payments_drawer_new BEFORE INSERT ON payments FOR EACH ROW EXECUTE FUNCTION guard_drawer();
CREATE TRIGGER tg_payments_drawer BEFORE UPDATE OF cash_shift_id, tendered, change_given ON payments FOR EACH ROW
  WHEN (NEW.cash_shift_id IS DISTINCT FROM OLD.cash_shift_id OR NEW.tendered IS DISTINCT FROM OLD.tendered OR NEW.change_given IS DISTINCT FROM OLD.change_given) EXECUTE FUNCTION guard_drawer();
CREATE TRIGGER tg_refunds_drawer_new BEFORE INSERT ON refunds FOR EACH ROW EXECUTE FUNCTION guard_drawer();
CREATE TRIGGER tg_refunds_drawer BEFORE UPDATE OF cash_shift_id, cash_given ON refunds FOR EACH ROW
  WHEN (NEW.cash_shift_id IS DISTINCT FROM OLD.cash_shift_id OR NEW.cash_given IS DISTINCT FROM OLD.cash_given) EXECUTE FUNCTION guard_drawer();

-- What was counted stays counted
CREATE TRIGGER tg_cash_movements_append_only BEFORE UPDATE OR DELETE ON cash_movements FOR EACH ROW EXECUTE FUNCTION deny_change();
CREATE TRIGGER tg_cash_shifts_no_delete BEFORE DELETE ON cash_shifts FOR EACH ROW EXECUTE FUNCTION deny_change();
CREATE TRIGGER tg_cash_shifts_counted BEFORE UPDATE ON cash_shifts FOR EACH ROW WHEN (OLD.closed_at IS NOT NULL) EXECUTE FUNCTION deny_change();
