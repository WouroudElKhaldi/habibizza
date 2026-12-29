-- What each database user may do. Run as `migrate` after every migration; running it again changes nothing.
-- app: reads and writes rows, cannot change the structure or empty a table. report: reads, without personal data.

GRANT USAGE ON SCHEMA public TO app, report;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app;
REVOKE ALL ON _prisma_migrations FROM app;

-- History is only added to. The triggers refuse it too; this is the second lock.
REVOKE UPDATE, DELETE ON order_status_history, audit_logs, order_adjustments FROM app;
REVOKE DELETE ON orders, order_items, payments, refunds FROM app;

-- report starts from nothing. A new table or column stays hidden until somebody adds it here.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM report;
GRANT SELECT ON
  roles, permissions, role_permissions, user_roles, restaurants, branches, business_hours, business_hour_exceptions, delivery_zones,
  categories, product_categories, products, product_images, product_variants, customization_groups, customization_options, product_customization_groups,
  ingredients, product_ingredients, branch_product_availability, branch_ingredient_availability, kitchen_stations,
  promotions, coupons, floor_plans, bill_share_items, staff_shifts, cash_movements, exchange_rates, order_item_customizations, favorites
  TO report;
GRANT SELECT (id, kind, status, locale, marketing_opt_in, created_at, deleted_at) ON users TO report;
GRANT SELECT (id, coupon_id, order_id, user_id, discount_minor, created_at, released_at) ON coupon_redemptions TO report;
GRANT SELECT (id, order_number, user_id, branch_id, status, kitchen_stage, stage_started_at, stage_expected_sec, fulfilment, source, table_session_id, round_number, taken_by_user_id,
  currency, currency_exponent, subtotal_minor, discount_minor, delivery_fee_minor, tax_minor, tax_included_minor, tip_minor, service_charge_minor, total_minor,
  promotion_id, coupon_code, payment_method, scheduled_for, estimated_ready_at, estimated_delivery_at, created_at, updated_at, completed_at, anonymized_at) ON orders TO report;
GRANT SELECT (id, order_id, product_id, variant_id, product_name, variant_name, other_half_product_id, other_half_product_name, allergens, is_halal, contains_haram, base_price_minor, unit_price_minor, quantity, line_total_minor, position, station_id, kitchen_stage, stage_changed_at) ON order_items TO report;
GRANT SELECT (id, order_id, from_status, to_status, stage, actor_type, actor_user_id, created_at) ON order_status_history TO report;
GRANT SELECT (id, order_id, order_item_id, type, amount_minor, created_by_user_id, created_at) ON order_adjustments TO report;
GRANT SELECT (id, order_id, bill_share_id, method, status, provider, amount_minor, refunded_minor, currency, failure_code, tendered, change_given, exchange_rate, cash_shift_id, collected_by_user_id, created_at, updated_at, captured_at) ON payments TO report;
GRANT SELECT (id, payment_id, amount_minor, status, requested_by_user_id, approved_by_user_id, created_at, completed_at) ON refunds TO report;
GRANT SELECT (id, branch_id, number, seats, is_active) ON dining_tables TO report;
GRANT SELECT (id, table_id, status, waiter_user_id, split_mode, opened_at, closed_at) ON table_sessions TO report;
GRANT SELECT (id, session_id, mode, status, amount_minor, tip_minor, currency, created_at, paid_at) ON bill_shares TO report;
GRANT SELECT (id, session_id, type, share_id, status, handled_by_user_id, created_at, handled_at) ON service_requests TO report;
GRANT SELECT (id, order_id, rider_user_id, status, assigned_at, picked_up_at, arrived_at, delivered_at) ON deliveries TO report;
GRANT SELECT (id, branch_id, cashier_user_id, opened_at, closed_at, opening_float, counted_cash, expected_cash) ON cash_shifts TO report;
GRANT SELECT (id, product_id, order_id, rating, status, created_at) ON reviews TO report;
GRANT SELECT (id, order_id, status, created_at, resolved_at) ON support_tickets TO report;
