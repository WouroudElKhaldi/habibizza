SET lock_timeout = '5s';

-- Rules Prisma's schema language cannot express. Apply after 0001_init.sql.

-- 1. Money and quantities
ALTER TABLE product_variants      ADD CONSTRAINT ck_variant_price      CHECK (price_minor >= 0), ADD CONSTRAINT ck_variant_scale CHECK (visual_scale BETWEEN 0.50 AND 1.50);
ALTER TABLE customization_options ADD CONSTRAINT ck_option_max_qty     CHECK (max_quantity BETWEEN 1 AND 10);
ALTER TABLE product_customization_groups ADD CONSTRAINT ck_group_limits CHECK (min_select >= 0 AND max_select >= 1 AND max_select >= min_select);
ALTER TABLE delivery_zones        ADD CONSTRAINT ck_zone_money         CHECK (fee_minor >= 0 AND min_order_minor >= 0 AND (free_over_minor IS NULL OR free_over_minor >= 0)),
                                  ADD CONSTRAINT ck_zone_eta           CHECK (eta_min_minutes > 0 AND eta_max_minutes >= eta_min_minutes);
ALTER TABLE branch_product_availability ADD CONSTRAINT ck_stock        CHECK (stock_count IS NULL OR stock_count >= 0);
ALTER TABLE carts                 ADD CONSTRAINT ck_cart_tip           CHECK (tip_minor >= 0),
                                  ADD CONSTRAINT ck_cart_owner         CHECK (num_nonnulls(user_id, guest_token_hash, table_session_id) = 1);
ALTER TABLE cart_items            ADD CONSTRAINT ck_cart_qty           CHECK (quantity BETWEEN 1 AND 20);
ALTER TABLE cart_item_customizations ADD CONSTRAINT ck_cart_opt_qty    CHECK (quantity BETWEEN 1 AND 10);
ALTER TABLE promotions            ADD CONSTRAINT ck_promo_value        CHECK ((type = 'PERCENTAGE' AND value BETWEEN 1 AND 10000) OR (type = 'FIXED_AMOUNT' AND value > 0) OR (type = 'FREE_DELIVERY' AND value = 0)),
                                  ADD CONSTRAINT ck_promo_dates        CHECK (ends_at IS NULL OR ends_at > starts_at);
ALTER TABLE coupons               ADD CONSTRAINT ck_coupon_count       CHECK (redeemed_count >= 0 AND (max_redemptions IS NULL OR redeemed_count <= max_redemptions)),
                                  ADD CONSTRAINT ck_coupon_code        CHECK (code = upper(code));
ALTER TABLE orders                ADD CONSTRAINT ck_order_parts        CHECK (subtotal_minor >= 0 AND discount_minor >= 0 AND delivery_fee_minor >= 0 AND tax_minor >= 0 AND tax_included_minor >= 0 AND tip_minor >= 0 AND service_charge_minor >= 0 AND discount_minor <= subtotal_minor + delivery_fee_minor),
                                  ADD CONSTRAINT ck_order_total        CHECK (total_minor = subtotal_minor - discount_minor + delivery_fee_minor + tax_minor + tip_minor + service_charge_minor),
                                  ADD CONSTRAINT ck_order_payment      CHECK ((fulfilment = 'DINE_IN' AND payment_method IS NULL AND table_session_id IS NOT NULL AND round_number IS NOT NULL) OR (fulfilment = 'DELIVERY' AND payment_method IN ('CASH_ON_DELIVERY','WHISH','ONLINE_CARD') AND payment_method IS NOT NULL AND table_session_id IS NULL) OR (fulfilment = 'PICKUP' AND payment_method IN ('CASH_ON_PICKUP','WHISH','ONLINE_CARD') AND payment_method IS NOT NULL AND table_session_id IS NULL)),
                                  ADD CONSTRAINT ck_order_address      CHECK (fulfilment <> 'DELIVERY' OR delivery_address IS NOT NULL OR anonymized_at IS NOT NULL),
                                  ADD CONSTRAINT ck_order_stage        CHECK (kitchen_stage IS NULL OR status IN ('CONFIRMED','PREPARING','READY','OUT_FOR_DELIVERY','DELIVERED'));
ALTER TABLE order_items           ADD CONSTRAINT ck_item_math          CHECK (quantity >= 1 AND base_price_minor >= 0 AND unit_price_minor >= 0 AND line_total_minor = unit_price_minor * quantity);
ALTER TABLE payments              ADD CONSTRAINT ck_payment_money      CHECK (amount_minor >= 0 AND refunded_minor BETWEEN 0 AND amount_minor);
ALTER TABLE refunds               ADD CONSTRAINT ck_refund_money       CHECK (amount_minor > 0),
                                  ADD CONSTRAINT ck_refund_two_people  CHECK (approved_by_user_id IS NULL OR requested_by_user_id IS NULL OR approved_by_user_id <> requested_by_user_id);
ALTER TABLE reviews               ADD CONSTRAINT ck_review_rating      CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE business_hours        ADD CONSTRAINT ck_hours              CHECK (day_of_week BETWEEN 0 AND 6 AND opens_min BETWEEN 0 AND 1439 AND closes_min > opens_min AND closes_min <= opens_min + 1440);
ALTER TABLE restaurants           ADD CONSTRAINT ck_restaurant         CHECK (currency = upper(currency) AND currency_exponent BETWEEN 0 AND 4 AND tax_rate_bps BETWEEN 0 AND 10000 AND accept_timeout_min BETWEEN 1 AND 60);
ALTER TABLE users                 ADD CONSTRAINT ck_user_email         CHECK (email IS NULL OR email = lower(email)),
                                  ADD CONSTRAINT ck_user_contact       CHECK (status = 'DELETED' OR email IS NOT NULL);
ALTER TABLE addresses             ADD CONSTRAINT ck_address_geo        CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180);

ALTER TABLE payments              ADD CONSTRAINT ck_payment_target     CHECK (num_nonnulls(order_id, bill_share_id) = 1),
                                  ADD CONSTRAINT ck_payment_tender     CHECK ((change_given IS NULL OR tendered IS NOT NULL) AND (exchange_rate IS NULL OR exchange_rate > 0));
ALTER TABLE bill_shares           ADD CONSTRAINT ck_share_money        CHECK (amount_minor >= 0 AND tip_minor >= 0),
                                  ADD CONSTRAINT ck_share_lock         CHECK (status <> 'LOCKED' OR locked_until IS NOT NULL);
ALTER TABLE bill_share_items      ADD CONSTRAINT ck_share_item         CHECK (allocated_minor >= 0);
ALTER TABLE order_adjustments     ADD CONSTRAINT ck_adjustment         CHECK (amount_minor > 0);
ALTER TABLE cash_movements        ADD CONSTRAINT ck_cash_movement      CHECK (amount_minor > 0);
ALTER TABLE exchange_rates        ADD CONSTRAINT ck_rate               CHECK (rate > 0 AND from_currency <> to_currency);
ALTER TABLE products              ADD CONSTRAINT ck_spice              CHECK (spice_level BETWEEN 0 AND 3);
ALTER TABLE dining_tables         ADD CONSTRAINT ck_seats              CHECK (seats BETWEEN 1 AND 50);
ALTER TABLE table_sessions        ADD CONSTRAINT ck_join_code          CHECK (join_code ~ '^[0-9]{4}$'),
                                  ADD CONSTRAINT ck_session_closed     CHECK ((status = 'CLOSED') = (closed_at IS NOT NULL));
ALTER TABLE restaurants           ADD CONSTRAINT ck_service_charge     CHECK (service_charge_bps BETWEEN 0 AND 3000);

-- A dish can never be paid for twice, even if two phones pay at the same moment.
CREATE FUNCTION guard_share_item() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line BIGINT; used BIGINT;
BEGIN
  SELECT line_total_minor INTO line FROM order_items WHERE id = NEW.order_item_id FOR UPDATE;
  SELECT COALESCE(SUM(b.allocated_minor), 0) INTO used
    FROM bill_share_items b JOIN bill_shares s ON s.id = b.share_id
   WHERE b.order_item_id = NEW.order_item_id AND s.status <> 'CANCELLED' AND b.share_id <> NEW.share_id;
  IF used + NEW.allocated_minor > line THEN
    RAISE EXCEPTION 'order item is already covered by another share' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_share_item_guard BEFORE INSERT OR UPDATE ON bill_share_items FOR EACH ROW EXECUTE FUNCTION guard_share_item();

-- 2. "Only one" rules (partial unique indexes)
CREATE UNIQUE INDEX uq_cart_active_user      ON carts (user_id) WHERE status = 'ACTIVE' AND user_id IS NOT NULL;
CREATE UNIQUE INDEX uq_address_default       ON addresses (user_id) WHERE is_default AND deleted_at IS NULL;
CREATE UNIQUE INDEX uq_variant_default       ON product_variants (product_id) WHERE is_default AND is_active;
CREATE UNIQUE INDEX uq_session_open_table    ON table_sessions (table_id) WHERE status <> 'CLOSED';
CREATE UNIQUE INDEX uq_cart_active_table     ON carts (table_session_id) WHERE status = 'ACTIVE' AND table_session_id IS NOT NULL;
CREATE UNIQUE INDEX uq_theme_published       ON themes (status) WHERE status = 'PUBLISHED';
CREATE UNIQUE INDEX uq_cash_shift_open       ON cash_shifts (cashier_user_id) WHERE closed_at IS NULL;
CREATE UNIQUE INDEX uq_staff_shift_open      ON staff_shifts (user_id) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX uq_share_payment_captured ON payments (bill_share_id) WHERE status IN ('CAPTURED','PARTIALLY_REFUNDED','REFUNDED');
CREATE UNIQUE INDEX uq_share_payment_open    ON payments (bill_share_id) WHERE status IN ('PENDING','REQUIRES_ACTION','AUTHORIZED');
CREATE UNIQUE INDEX uq_payment_captured      ON payments (order_id) WHERE status IN ('CAPTURED','PARTIALLY_REFUNDED','REFUNDED');
CREATE UNIQUE INDEX uq_payment_open          ON payments (order_id) WHERE status IN ('PENDING','REQUIRES_ACTION','AUTHORIZED');
CREATE UNIQUE INDEX uq_user_role_all         ON user_roles (user_id, role_id) WHERE branch_id IS NULL;
CREATE UNIQUE INDEX uq_user_role_branch      ON user_roles (user_id, role_id, branch_id) WHERE branch_id IS NOT NULL;

-- 3. Small indexes for hot queries
CREATE INDEX ix_orders_live     ON orders (branch_id, created_at) WHERE status IN ('PENDING','CONFIRMED','PREPARING','READY','OUT_FOR_DELIVERY');
CREATE INDEX ix_outbox_pending  ON outbox_events (created_at) WHERE published_at IS NULL;
CREATE INDEX ix_webhook_pending ON webhook_events (received_at) WHERE processed_at IS NULL;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX ix_products_search ON products USING gin (name gin_trgm_ops) WHERE is_active AND deleted_at IS NULL;

-- 4. History cannot be rewritten
CREATE FUNCTION deny_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% on % is not allowed', TG_OP, TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;

CREATE TRIGGER tg_history_append_only BEFORE UPDATE OR DELETE ON order_status_history FOR EACH ROW EXECUTE FUNCTION deny_change();
CREATE TRIGGER tg_audit_append_only   BEFORE UPDATE OR DELETE ON audit_logs           FOR EACH ROW EXECUTE FUNCTION deny_change();
CREATE TRIGGER tg_adjust_append_only  BEFORE UPDATE OR DELETE ON order_adjustments    FOR EACH ROW EXECUTE FUNCTION deny_change();
CREATE TRIGGER tg_orders_no_delete    BEFORE DELETE ON orders      FOR EACH ROW EXECUTE FUNCTION deny_change();
CREATE TRIGGER tg_items_no_delete     BEFORE DELETE ON order_items FOR EACH ROW EXECUTE FUNCTION deny_change();
CREATE TRIGGER tg_payments_no_delete  BEFORE DELETE ON payments    FOR EACH ROW EXECUTE FUNCTION deny_change();
CREATE TRIGGER tg_refunds_no_delete   BEFORE DELETE ON refunds     FOR EACH ROW EXECUTE FUNCTION deny_change();

CREATE FUNCTION freeze_order_money() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.subtotal_minor, NEW.discount_minor, NEW.delivery_fee_minor, NEW.tax_minor, NEW.tax_included_minor, NEW.tip_minor, NEW.service_charge_minor, NEW.total_minor, NEW.currency, NEW.currency_exponent, NEW.order_number)
     IS DISTINCT FROM
     (OLD.subtotal_minor, OLD.discount_minor, OLD.delivery_fee_minor, OLD.tax_minor, OLD.tax_included_minor, OLD.tip_minor, OLD.service_charge_minor, OLD.total_minor, OLD.currency, OLD.currency_exponent, OLD.order_number)
  THEN RAISE EXCEPTION 'order money is immutable' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_orders_freeze_money BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION freeze_order_money();
