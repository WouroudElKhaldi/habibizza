# Entity relationship diagrams

All 66 tables, split by area so they can be read. The full picture is [`erd.svg`](erd.svg). Column details: [data dictionary](data-dictionary.md).

## People

```mermaid
erDiagram
  roles ||--o{ role_permissions : "role_id"
  permissions ||--o{ role_permissions : "permission_id"
  users ||--o{ user_roles : "user_id"
  roles ||--o{ user_roles : "role_id"
  branches ||--o{ user_roles : "branch_id"
  users ||--o{ sessions : "user_id"
  users ||--o{ verification_codes : "user_id"
  users ||--o{ devices : "user_id"
  users ||--o{ addresses : "user_id"
  users ||--o{ staff_profiles : "user_id"
  branches ||--o{ staff_profiles : "branch_id"
  users ||--o{ user_permission_overrides : "user_id"
  permissions ||--o{ user_permission_overrides : "permission_id"
  users ||--o{ staff_shifts : "user_id"
  branches ||--o{ staff_shifts : "branch_id"
  branches ||--o{ pos_devices : "branch_id"
  kitchen_stations ||--o{ pos_devices : "station_id"
```

## Restaurant

```mermaid
erDiagram
  restaurants ||--o{ branches : "restaurant_id"
  branches ||--o{ business_hours : "branch_id"
  branches ||--o{ business_hour_exceptions : "branch_id"
  branches ||--o{ delivery_zones : "branch_id"
  branches ||--o{ kitchen_stations : "branch_id"
  branches ||--o{ dining_tables : "branch_id"
```

## Menu

```mermaid
erDiagram
  products ||--o{ product_categories : "product_id"
  categories ||--o{ product_categories : "category_id"
  kitchen_stations ||--o{ products : "station_id"
  products ||--o{ product_images : "product_id"
  products ||--o{ product_variants : "product_id"
  customization_groups ||--o{ customization_options : "group_id"
  ingredients ||--o{ customization_options : "ingredient_id"
  products ||--o{ product_customization_groups : "product_id"
  customization_groups ||--o{ product_customization_groups : "group_id"
  branches ||--o{ branch_product_availability : "branch_id"
  products ||--o{ branch_product_availability : "product_id"
  products ||--o{ product_ingredients : "product_id"
  ingredients ||--o{ product_ingredients : "ingredient_id"
  branches ||--o{ branch_ingredient_availability : "branch_id"
  ingredients ||--o{ branch_ingredient_availability : "ingredient_id"
```

## Basket and orders

```mermaid
erDiagram
  users ||--o{ carts : "user_id"
  branches ||--o{ carts : "branch_id"
  coupons ||--o{ carts : "coupon_id"
  table_sessions ||--o{ carts : "table_session_id"
  carts ||--o{ cart_items : "cart_id"
  products ||--o{ cart_items : "product_id"
  product_variants ||--o{ cart_items : "variant_id"
  table_guests ||--o{ cart_items : "table_guest_id"
  cart_items ||--o{ cart_item_customizations : "cart_item_id"
  customization_options ||--o{ cart_item_customizations : "option_id"
  users ||--o{ orders : "user_id"
  branches ||--o{ orders : "branch_id"
  carts ||--o{ orders : "cart_id"
  promotions ||--o{ orders : "promotion_id"
  table_sessions ||--o{ orders : "table_session_id"
  orders ||--o{ order_items : "order_id"
  products ||--o{ order_items : "product_id"
  product_variants ||--o{ order_items : "variant_id"
  table_guests ||--o{ order_items : "table_guest_id"
  kitchen_stations ||--o{ order_items : "station_id"
  order_items ||--o{ order_item_customizations : "order_item_id"
  customization_options ||--o{ order_item_customizations : "option_id"
  orders ||--o{ order_status_history : "order_id"
  orders ||--o{ order_adjustments : "order_id"
  order_items ||--o{ order_adjustments : "order_item_id"
  orders ||--o{ deliveries : "order_id"
  users ||--o{ deliveries : "rider_user_id"
```

## Tables

```mermaid
erDiagram
  dining_tables ||--o{ table_sessions : "table_id"
  users ||--o{ table_sessions : "waiter_user_id"
  table_sessions ||--o{ table_guests : "session_id"
  users ||--o{ table_guests : "user_id"
  table_sessions ||--o{ bill_shares : "session_id"
  table_guests ||--o{ bill_shares : "guest_id"
  bill_shares ||--o{ bill_share_items : "share_id"
  order_items ||--o{ bill_share_items : "order_item_id"
  table_sessions ||--o{ service_requests : "session_id"
```

## Money

```mermaid
erDiagram
  promotions ||--o{ coupons : "promotion_id"
  coupons ||--o{ coupon_redemptions : "coupon_id"
  orders ||--o{ coupon_redemptions : "order_id"
  users ||--o{ coupon_redemptions : "user_id"
  orders ||--o{ payments : "order_id"
  bill_shares ||--o{ payments : "bill_share_id"
  cash_shifts ||--o{ payments : "cash_shift_id"
  payments ||--o{ refunds : "payment_id"
  branches ||--o{ cash_shifts : "branch_id"
  users ||--o{ cash_shifts : "cashier_user_id"
  cash_shifts ||--o{ cash_movements : "shift_id"
```

## Other

```mermaid
erDiagram
  users ||--o{ notifications : "user_id"
  users ||--o{ favorites : "user_id"
  products ||--o{ favorites : "product_id"
  users ||--o{ recently_viewed : "user_id"
  products ||--o{ recently_viewed : "product_id"
  users ||--o{ reviews : "user_id"
  products ||--o{ reviews : "product_id"
  orders ||--o{ reviews : "order_id"
  users ||--o{ support_tickets : "user_id"
  orders ||--o{ support_tickets : "order_id"
```

## Tables without relations

These stand alone on purpose, so they outlive what they describe: `audit_logs`, `exchange_rates`, `home_sections`, `idempotency_keys`, `outbox_events`, `settings`, `themes`, `webhook_events`.
