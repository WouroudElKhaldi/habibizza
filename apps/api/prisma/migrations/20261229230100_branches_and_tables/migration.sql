-- What the finished screens need: docs/team/backend-second-round.md
SET lock_timeout = '5s';

-- 1. Branches: two languages, and delivery of their own
ALTER TABLE restaurants ADD COLUMN name_ar VARCHAR(80);
ALTER TABLE branches
  ADD COLUMN name_ar            VARCHAR(80),
  ADD COLUMN address_line_ar    VARCHAR(200),
  ADD COLUMN email              VARCHAR(254),
  ADD COLUMN delivery_km        DECIMAL(5,2) NOT NULL DEFAULT 5,
  ADD COLUMN delivery_fee_minor BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN min_order_minor    BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN cod_limit_minor    BIGINT NOT NULL DEFAULT 10000,
  ADD COLUMN accept_timeout_min SMALLINT NOT NULL DEFAULT 10,
  ALTER COLUMN is_active SET DEFAULT false,
  ADD CONSTRAINT ck_branch_delivery CHECK (delivery_km BETWEEN 0.5 AND 50 AND delivery_fee_minor >= 0 AND min_order_minor >= 0 AND cod_limit_minor >= 0),
  ADD CONSTRAINT ck_branch_timeout  CHECK (accept_timeout_min BETWEEN 2 AND 60);
-- The time to answer an order moves from the restaurant to its branches.
UPDATE branches b SET accept_timeout_min = GREATEST(2, LEAST(60, r.accept_timeout_min)) FROM restaurants r WHERE r.id = b.restaurant_id;
ALTER TABLE restaurants DROP CONSTRAINT ck_restaurant, DROP COLUMN accept_timeout_min,
  ADD CONSTRAINT ck_restaurant CHECK (currency = upper(currency) AND currency_exponent BETWEEN 0 AND 4 AND tax_rate_bps BETWEEN 0 AND 10000);

-- 2. The floor plan is saved whole; where a table stands is only written there
CREATE TABLE floor_plans (
  branch_id          UUID NOT NULL,
  version            INTEGER NOT NULL DEFAULT 1,
  floors             JSONB NOT NULL,
  updated_at         TIMESTAMPTZ(3) NOT NULL,
  updated_by_user_id UUID,
  CONSTRAINT floor_plans_pkey PRIMARY KEY (branch_id),
  CONSTRAINT floor_plans_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT ck_plan_floors CHECK (jsonb_typeof(floors) = 'array' AND jsonb_array_length(floors) > 0)
);
ALTER TABLE dining_tables DROP COLUMN area, DROP COLUMN layout;

-- 3. The owner's own Whish QR code: staff look at their phone and say that the money came
ALTER TABLE orders DROP CONSTRAINT ck_order_payment,
  ADD CONSTRAINT ck_order_payment CHECK ((fulfilment = 'DINE_IN' AND payment_method IS NULL AND table_session_id IS NOT NULL AND round_number IS NOT NULL) OR (fulfilment = 'DELIVERY' AND payment_method IN ('CASH_ON_DELIVERY','WHISH','WHISH_QR','ONLINE_CARD') AND payment_method IS NOT NULL AND table_session_id IS NULL) OR (fulfilment = 'PICKUP' AND payment_method IN ('CASH_ON_PICKUP','WHISH','WHISH_QR','ONLINE_CARD') AND payment_method IS NOT NULL AND table_session_id IS NULL));
ALTER TABLE payments ADD CONSTRAINT ck_payment_qr_person CHECK (method <> 'WHISH_QR' OR status NOT IN ('CAPTURED','PARTIALLY_REFUNDED','REFUNDED') OR collected_by_user_id IS NOT NULL);

-- 4. "I want to pay in cash", for one share of the bill
ALTER TABLE service_requests ADD COLUMN share_id UUID,
  ADD CONSTRAINT service_requests_share_id_fkey FOREIGN KEY (share_id) REFERENCES bill_shares (id) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT ck_request_share CHECK (share_id IS NULL OR type = 'CASH');
CREATE INDEX service_requests_share_id_idx ON service_requests (share_id);

-- 5. Dishes: half and half, what was taken off, Arabic, allergens and halal as they were at that moment
ALTER TABLE product_variants ADD COLUMN name_ar VARCHAR(40);
ALTER TABLE cart_items ADD COLUMN other_half_product_id UUID, ADD COLUMN removed_ingredient_ids UUID[],
  ADD CONSTRAINT cart_items_other_half_product_id_fkey FOREIGN KEY (other_half_product_id) REFERENCES products (id) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT ck_cart_halves CHECK (other_half_product_id <> product_id);
CREATE INDEX cart_items_other_half_product_id_idx ON cart_items (other_half_product_id);
ALTER TABLE order_items
  ADD COLUMN product_name_ar       VARCHAR(80),
  ADD COLUMN variant_name_ar       VARCHAR(40),
  ADD COLUMN other_half_product_id      UUID,
  ADD COLUMN other_half_product_name    VARCHAR(80),
  ADD COLUMN other_half_product_name_ar VARCHAR(80),
  ADD COLUMN removed_names         VARCHAR(80)[],
  ADD COLUMN removed_names_ar      VARCHAR(80)[],
  ADD COLUMN allergens             VARCHAR(40)[],
  -- Dishes from before this column are not called halal, because nobody wrote it down. New ones must say it.
  ADD COLUMN is_halal              BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN contains_haram     VARCHAR(10)[],
  ADD CONSTRAINT order_items_other_half_product_id_fkey FOREIGN KEY (other_half_product_id) REFERENCES products (id) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT ck_item_halves CHECK (other_half_product_id IS NULL OR other_half_product_name IS NOT NULL),
  ADD CONSTRAINT ck_item_halal  CHECK (contains_haram <@ ARRAY['pork','alcohol']::VARCHAR(10)[] AND (NOT is_halal OR COALESCE(cardinality(contains_haram), 0) = 0));
ALTER TABLE order_items ALTER COLUMN is_halal DROP DEFAULT;
CREATE INDEX order_items_other_half_product_id_idx ON order_items (other_half_product_id);
ALTER TABLE order_item_customizations ADD COLUMN group_name_ar VARCHAR(80), ADD COLUMN option_name_ar VARCHAR(80);

-- 6. The list of changes can be read for one branch. A plain value, like the person, so the list outlives both.
ALTER TABLE audit_logs ADD COLUMN branch_id UUID;
CREATE INDEX audit_logs_branch_id_created_at_idx ON audit_logs (branch_id, created_at);

-- 7. A plan is saved on top of the version that was seen, and holds only tables of its own branch, each once
CREATE FUNCTION guard_floor_plan() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE placed TEXT[];
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.version <> OLD.version + 1 OR NEW.branch_id <> OLD.branch_id) THEN
    RAISE EXCEPTION 'the floor plan has changed since it was opened' USING ERRCODE = 'object_not_in_prerequisite_state';
  END IF;
  SELECT COALESCE(array_agg(t #>> '{}'), '{}') INTO placed FROM jsonb_path_query(NEW.floors, '$[*].spots[*].tableId') t;
  IF cardinality(placed) <> (SELECT count(DISTINCT p) FROM unnest(placed) p) THEN
    RAISE EXCEPTION 'a table stands on the floor plan twice' USING ERRCODE = 'check_violation';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(placed) p WHERE NOT EXISTS (SELECT 1 FROM dining_tables d WHERE d.id::text = p AND d.branch_id = NEW.branch_id)) THEN
    RAISE EXCEPTION 'the floor plan holds a table of another branch' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_floor_plan_guard BEFORE INSERT OR UPDATE ON floor_plans FOR EACH ROW EXECUTE FUNCTION guard_floor_plan();

-- 8. What happens at a table stays in the branch of that table
CREATE FUNCTION branch_of_party(party UUID) RETURNS UUID LANGUAGE sql STABLE AS $$
  SELECT d.branch_id FROM table_sessions s JOIN dining_tables d ON d.id = s.table_id WHERE s.id = party
$$;
CREATE FUNCTION guard_branch() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ok BOOLEAN;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'orders' THEN ok := NEW.table_session_id IS NULL OR NEW.branch_id = branch_of_party(NEW.table_session_id);
    WHEN 'dining_tables' THEN ok := NEW.branch_id = OLD.branch_id;
    WHEN 'table_sessions' THEN ok := (SELECT count(DISTINCT branch_id) = 1 FROM dining_tables WHERE id IN (NEW.table_id, OLD.table_id));
    WHEN 'service_requests' THEN ok := NEW.share_id IS NULL OR NEW.session_id = (SELECT session_id FROM bill_shares WHERE id = NEW.share_id);
    WHEN 'payments' THEN ok := NEW.cash_shift_id IS NULL OR (SELECT branch_id FROM cash_shifts WHERE id = NEW.cash_shift_id) =
      COALESCE((SELECT branch_id FROM orders WHERE id = NEW.order_id), (SELECT branch_of_party(session_id) FROM bill_shares WHERE id = NEW.bill_share_id));
  END CASE;
  -- Something that does not exist gives NULL here; the foreign key says that better.
  IF ok IS FALSE THEN RAISE EXCEPTION '% belongs to another branch or party', TG_TABLE_NAME USING ERRCODE = 'check_violation'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_orders_branch   BEFORE INSERT OR UPDATE OF branch_id, table_session_id ON orders                       FOR EACH ROW EXECUTE FUNCTION guard_branch();
CREATE TRIGGER tg_tables_branch   BEFORE UPDATE OF branch_id ON dining_tables                                            FOR EACH ROW EXECUTE FUNCTION guard_branch();
CREATE TRIGGER tg_sessions_branch BEFORE UPDATE OF table_id ON table_sessions                                            FOR EACH ROW EXECUTE FUNCTION guard_branch();
CREATE TRIGGER tg_requests_branch BEFORE INSERT OR UPDATE OF share_id, session_id ON service_requests                    FOR EACH ROW EXECUTE FUNCTION guard_branch();
CREATE TRIGGER tg_payments_branch BEFORE INSERT OR UPDATE OF cash_shift_id, order_id, bill_share_id ON payments          FOR EACH ROW EXECUTE FUNCTION guard_branch();

-- As before, and now also: a share pays only for dishes of its own party.
CREATE OR REPLACE FUNCTION guard_share_item() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line BIGINT; used BIGINT;
BEGIN
  SELECT line_total_minor INTO line FROM order_items WHERE id = NEW.order_item_id FOR UPDATE;
  IF (SELECT session_id FROM bill_shares WHERE id = NEW.share_id) IS DISTINCT FROM (SELECT o.table_session_id FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.id = NEW.order_item_id) THEN
    RAISE EXCEPTION 'order item belongs to another party' USING ERRCODE = 'check_violation';
  END IF;
  SELECT COALESCE(SUM(b.allocated_minor), 0) INTO used
    FROM bill_share_items b JOIN bill_shares s ON s.id = b.share_id
   WHERE b.order_item_id = NEW.order_item_id AND s.status <> 'CANCELLED' AND b.share_id <> NEW.share_id;
  IF used + NEW.allocated_minor > line THEN
    RAISE EXCEPTION 'order item is already covered by another share' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- 9. One branch stays open to guests. The lock makes two people who each hide one of the last two wait for each other.
CREATE FUNCTION guard_last_branch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM restaurants WHERE id = OLD.restaurant_id FOR NO KEY UPDATE;
  IF NOT EXISTS (SELECT 1 FROM branches WHERE restaurant_id = OLD.restaurant_id AND is_active AND id <> OLD.id) THEN
    RAISE EXCEPTION 'the last active branch cannot be hidden' USING ERRCODE = 'check_violation';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER tg_branch_hide   BEFORE UPDATE ON branches FOR EACH ROW WHEN (OLD.is_active AND NOT NEW.is_active) EXECUTE FUNCTION guard_last_branch();
CREATE TRIGGER tg_branch_remove BEFORE DELETE ON branches FOR EACH ROW WHEN (OLD.is_active) EXECUTE FUNCTION guard_last_branch();

-- 10. Exactly one owner, in every branch. The role is handed over by changing the person on that one row.
CREATE FUNCTION guard_one_owner() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_role UUID;
BEGIN
  SELECT id INTO owner_role FROM roles WHERE key = 'owner';
  IF TG_OP <> 'INSERT' AND OLD.role_id = owner_role AND (TG_OP = 'DELETE' OR NEW.role_id <> owner_role) THEN
    RAISE EXCEPTION 'the owner cannot be removed, only replaced' USING ERRCODE = 'restrict_violation';
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.role_id = owner_role THEN
    PERFORM 1 FROM roles WHERE id = owner_role FOR NO KEY UPDATE;
    IF NEW.branch_id IS NOT NULL OR EXISTS (SELECT 1 FROM user_roles WHERE role_id = owner_role AND id <> NEW.id) THEN
      RAISE EXCEPTION 'there is exactly one owner, in every branch' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER tg_one_owner BEFORE INSERT OR UPDATE OR DELETE ON user_roles FOR EACH ROW EXECUTE FUNCTION guard_one_owner();
