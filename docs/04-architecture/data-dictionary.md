# Data dictionary

Generated from [`schema.prisma`](../07-database/schema.prisma), so the two always match. Extra rules (checks, partial unique indexes, triggers) are in [`0002_constraints.sql`](../07-database/migrations/0002_constraints.sql).

**66 tables, 33 enums.** All ids are UUIDv7 made by the API. All money columns end in `_minor` and hold whole minor units (cents). All times are UTC.

## Tables

- [`users`](#users): Every person who can sign in: customers and staff. Guests have no row.
- [`roles`](#roles): Named bundle of permissions. Owners create and edit these in the dashboard.
- [`permissions`](#permissions): Atomic capability, for example orders.refund. Seeded from code.
- [`role_permissions`](#role_permissions): Which permissions a role grants.
- [`user_roles`](#user_roles): Role assignment, optionally limited to one branch.
- [`sessions`](#sessions): One signed-in device. Holds only the hash of the current refresh token.
- [`verification_codes`](#verification_codes): One-time codes for contact verification, password reset, guest checkout, sign-in and deleting the account.
- [`devices`](#devices): Push token for one app installation.
- [`addresses`](#addresses): Saved delivery address. Orders copy it, so edits never change history.
- [`restaurants`](#restaurants): The business. Version 1 has exactly one row.
- [`branches`](#branches): A kitchen that accepts orders.
- [`business_hours`](#business_hours): Weekly opening periods. Several rows per day are allowed.
- [`business_hour_exceptions`](#business_hour_exceptions): Holiday closures and special hours for one date.
- [`delivery_zones`](#delivery_zones): Delivery area with its own fee and minimum.
- [`categories`](#categories): Menu filter, for example Classic, Meat, Veggie, Spicy.
- [`product_categories`](#product_categories): Many-to-many link. A pizza can be both Meat and Spicy.
- [`products`](#products): Something on the menu. Prices live on variants.
- [`product_images`](#product_images): Photos and the transparent art layers used by the pizza animations.
- [`product_variants`](#product_variants): A size with its own price.
- [`customization_groups`](#customization_groups): Reusable question such as Crust, Extras or Remove ingredients.
- [`customization_options`](#customization_options): One answer inside a group.
- [`product_customization_groups`](#product_customization_groups): Attaches a group to a product with its selection limits.
- [`branch_product_availability`](#branch_product_availability): Per-branch switch and optional stock count. No row means available.
- [`carts`](#carts): Server-side basket. Belongs to a user, a guest token, or a whole table.
- [`cart_items`](#cart_items): One line. Stores choices, never prices.
- [`cart_item_customizations`](#cart_item_customizations): A chosen option on a cart line.
- [`promotions`](#promotions): A discount rule. Applies automatically or through coupons.
- [`coupons`](#coupons): Code a customer can type.
- [`coupon_redemptions`](#coupon_redemptions): One use of a coupon by one order.
- [`orders`](#orders): The financial record. Never deleted; totals never change after creation.
- [`order_items`](#order_items): Order line with a full copy of names and prices.
- [`order_item_customizations`](#order_item_customizations): Copy of one chosen option.
- [`payments`](#payments): One attempt to pay for an order or for one share of a table bill. No card data, ever.
- [`refunds`](#refunds): Money returned to a customer.
- [`webhook_events`](#webhook_events): Provider events already seen. The unique pair stops replays and duplicates.
- [`idempotency_keys`](#idempotency_keys): Stored result of a retried write.
- [`order_status_history`](#order_status_history): Append-only list of status and kitchen-stage changes.
- [`notifications`](#notifications): Messages to users, in-app and pushed.
- [`favorites`](#favorites): Products a customer has saved.
- [`recently_viewed`](#recently_viewed): Last products a customer opened.
- [`reviews`](#reviews): Rating by someone who received the product.
- [`support_tickets`](#support_tickets): Complaint or question.
- [`audit_logs`](#audit_logs): Append-only record of privileged actions.
- [`outbox_events`](#outbox_events): Events written in the same transaction as the change they describe.
- [`staff_profiles`](#staff_profiles): Work details of a staff member.
- [`user_permission_overrides`](#user_permission_overrides): Extra permission given to, or taken from, one person. DENY always wins.
- [`staff_shifts`](#staff_shifts): Clock-in and clock-out.
- [`pos_devices`](#pos_devices): Tablet or till paired by a manager. Allows PIN sign-in.
- [`kitchen_stations`](#kitchen_stations): Part of the kitchen with its own queue: oven, cold, drinks.
- [`ingredients`](#ingredients): Raw ingredient the chef can switch off everywhere at once.
- [`product_ingredients`](#product_ingredients): Recipe link. A required ingredient that runs out hides the product.
- [`branch_ingredient_availability`](#branch_ingredient_availability): Ingredient switch per branch. No row means available.
- [`dining_tables`](#dining_tables): A physical table with a printed QR code.
- [`table_sessions`](#table_sessions): One party at one table, from first scan to paid.
- [`table_guests`](#table_guests): A person at the table. No account needed.
- [`bill_shares`](#bill_shares): What one payer pays from the table bill.
- [`bill_share_items`](#bill_share_items): Part of an order line inside a share. A shared pizza has several rows.
- [`order_adjustments`](#order_adjustments): Correction to an order. Orders themselves never change.
- [`service_requests`](#service_requests): Call waiter, ask for the bill.
- [`deliveries`](#deliveries): Rider trip for one delivery order.
- [`cash_shifts`](#cash_shifts): Cash drawer from opening float to closing count.
- [`cash_movements`](#cash_movements): Money added to or taken from the drawer outside a sale.
- [`exchange_rates`](#exchange_rates): Rate used for cash in the second currency. Newest effective row wins.
- [`themes`](#themes): Look of the customer app and table page. Edited in Looks.
- [`home_sections`](#home_sections): Block on the customer home screen, in order.
- [`settings`](#settings): Typed setting. Allowed keys and shapes are defined in code.

## Enums

| Enum | Values |
|---|---|
| `UserStatus` | ACTIVE, SUSPENDED, DELETED |
| `UserKind` | CUSTOMER, STAFF |
| `VerificationChannel` | EMAIL, PHONE |
| `VerificationPurpose` | VERIFY_CONTACT, PASSWORD_RESET, GUEST_CHECKOUT, SIGN_IN, DELETE_ACCOUNT |
| `FulfilmentType` | DELIVERY, PICKUP, DINE_IN |
| `OrderSource` | APP, WEB, QR_TABLE, WAITER, CASHIER |
| `OrderStatus` | PENDING, CONFIRMED, PREPARING, READY, OUT_FOR_DELIVERY, DELIVERED, PAYMENT_FAILED, REJECTED, CANCELLED, REFUNDED |
| `KitchenStage` | QUEUED, OVEN, SLICE, PACK, READY, SERVED |
| `Portion` | WHOLE, LEFT, RIGHT |
| `Intensity` | LIGHT, NORMAL, EXTRA |
| `ProductKind` | PIZZA, BUILDER, SIDE, DRINK, DESSERT, DIP |
| `TableSessionStatus` | OPEN, BILLING, CLOSED |
| `ServiceRequestType` | CALL_WAITER, BILL, WATER, CLEAN, OTHER |
| `ServiceRequestStatus` | OPEN, ACKNOWLEDGED, DONE |
| `SplitMode` | FULL, BY_ITEM, EQUAL, AMOUNT |
| `BillShareStatus` | DRAFT, LOCKED, PAID, CANCELLED |
| `AdjustmentType` | VOID, COMP, DISCOUNT |
| `DeliveryStatus` | UNASSIGNED, ASSIGNED, PICKED_UP, ARRIVED, DELIVERED, FAILED |
| `PermissionEffect` | ALLOW, DENY |
| `ScreenType` | ADMIN, CASHIER, WAITER, KITCHEN, RIDER, ORDER_BOARD |
| `ThemeStatus` | DRAFT, PUBLISHED, ARCHIVED |
| `CashMovementType` | PAY_IN, PAY_OUT, DROP |
| `PaymentMethod` | CASH_ON_DELIVERY, CASH_ON_PICKUP, CASH_AT_TABLE, WHISH, ONLINE_CARD |
| `PaymentStatus` | PENDING, REQUIRES_ACTION, AUTHORIZED, CAPTURED, FAILED, CANCELLED, PARTIALLY_REFUNDED, REFUNDED |
| `RefundStatus` | REQUESTED, APPROVED, PROCESSING, SUCCEEDED, FAILED, DENIED |
| `PromotionType` | PERCENTAGE, FIXED_AMOUNT, FREE_DELIVERY |
| `ActorType` | CUSTOMER, STAFF, SYSTEM, PROVIDER |
| `NotificationChannel` | PUSH, IN_APP, EMAIL, SMS |
| `NotificationStatus` | QUEUED, SENT, FAILED, READ |
| `ReviewStatus` | PENDING, PUBLISHED, HIDDEN |
| `TicketStatus` | OPEN, IN_PROGRESS, RESOLVED, CLOSED |
| `CartStatus` | ACTIVE, CONVERTED, MERGED, ABANDONED |
| `ArtLayer` | DOUGH, SAUCE, CHEESE, TOPPING_PIECE, BAKED, EXTRA_PIECE, THUMBNAIL, GALLERY |

### users

Every person who can sign in: customers and staff. Guests have no row.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `kind` | UserKind | no | `'CUSTOMER'` |  |  |
| `status` | UserStatus | no | `'ACTIVE'` |  |  |
| `email` | varchar(254) | yes |  | unique | Lower-cased. Null after account deletion. |
| `phone` | varchar(16) | yes |  | unique | E.164. Null after account deletion. |
| `full_name` | varchar(120) | yes |  |  |  |
| `password_hash` | varchar(255) | yes |  |  | Argon2id PHC string. Null after account deletion. |
| `email_verified_at` | timestamptz(3) | yes |  |  |  |
| `phone_verified_at` | timestamptz(3) | yes |  |  |  |
| `mfa_secret_enc` | varchar(255) | yes |  |  | Encrypted TOTP secret (AES-256-GCM). Staff only. |
| `recovery_code_hashes` | char(64)[] | no | `'{}'` |  | SHA-256 of each code that works once when the second step is lost. A used one is removed. Staff only. |
| `locale` | varchar(10) | no | `'en'` |  |  |
| `marketing_opt_in` | boolean | no | `false` |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |
| `deleted_at` | timestamptz(3) | yes |  |  |  |

Indexes: (kind, status, created_at).  

### roles

Named bundle of permissions. Owners create and edit these in the dashboard.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `key` | varchar(40) | no |  | unique |  |
| `name` | varchar(80) | no |  |  |  |
| `is_system` | boolean | no | `false` |  | System roles cannot be edited or removed. |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `home_screen` | ScreenType | no | `'ADMIN'` |  | Screen opened after sign-in. |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

### permissions

Atomic capability, for example orders.refund. Seeded from code.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `key` | varchar(60) | no |  | unique |  |
| `description` | varchar(200) | no |  |  |  |
| `group_name` | varchar(40) | no |  |  | Section heading in the role editor. |

### role_permissions

Which permissions a role grants.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `role_id` | uuid | no |  | PK; FK → roles (on delete cascade) |  |
| `permission_id` | uuid | no |  | PK; FK → permissions (on delete cascade) |  |

Indexes: (permission_id).  

### user_roles

Role assignment, optionally limited to one branch.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | no |  | FK → users (on delete cascade) |  |
| `role_id` | uuid | no |  | FK → roles (on delete restrict) |  |
| `branch_id` | uuid | yes |  | FK → branches (on delete cascade) | Null means every branch. |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (user_id); (role_id); (branch_id).  
Partial unique `uq_user_role_all`: (user_id, role_id) where branch_id IS NULL.  
Partial unique `uq_user_role_branch`: (user_id, role_id, branch_id) where branch_id IS NOT NULL.  

### sessions

One signed-in device. Holds only the hash of the current refresh token.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | no |  | FK → users (on delete cascade) |  |
| `refresh_token_hash` | char(64) | no |  | unique | SHA-256 of the current refresh token. |
| `previous_token_hash` | char(64) | yes |  | unique | SHA-256 of the previous token, kept to detect reuse. |
| `rotated_at` | timestamptz(3) | yes |  |  |  |
| `device_label` | varchar(120) | yes |  |  |  |
| `ip_address` | inet | yes |  |  |  |
| `user_agent` | varchar(255) | yes |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `last_used_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `expires_at` | timestamptz(3) | no |  |  |  |
| `revoked_at` | timestamptz(3) | yes |  |  |  |
| `revoked_reason` | varchar(40) | yes |  |  |  |
| `pos_device_id` | uuid | yes |  | FK → pos_devices (on delete cascade) | Signed in with a PIN, on this tablet only. Null is a full sign-in. |

Indexes: (user_id, revoked_at); (expires_at); (pos_device_id).  

### verification_codes

One-time codes for contact verification, password reset, guest checkout, sign-in and deleting the account.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | yes |  | FK → users (on delete cascade) |  |
| `channel` | VerificationChannel | no |  |  |  |
| `purpose` | VerificationPurpose | no |  |  |  |
| `destination` | varchar(254) | no |  |  | Email or E.164 phone the code was sent to. |
| `code_hash` | char(64) | no |  |  | HMAC-SHA-256 of the code with a server key. |
| `attempts` | smallint | no | `0` |  |  |
| `expires_at` | timestamptz(3) | no |  |  |  |
| `consumed_at` | timestamptz(3) | yes |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (destination, purpose, created_at); (user_id); (expires_at).  

### devices

Push token for one app installation.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | no |  | FK → users (on delete cascade) |  |
| `push_token` | varchar(512) | no |  | unique |  |
| `platform` | varchar(10) | no |  |  |  |
| `app_version` | varchar(20) | yes |  |  |  |
| `last_seen_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (user_id).  

### addresses

Saved delivery address. Orders copy it, so edits never change history.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | no |  | FK → users (on delete cascade) |  |
| `label` | varchar(40) | no |  |  |  |
| `line1` | varchar(160) | no |  |  |  |
| `line2` | varchar(160) | yes |  |  |  |
| `area` | varchar(80) | no |  |  |  |
| `city` | varchar(80) | no |  |  |  |
| `country_code` | char(2) | no |  |  |  |
| `latitude` | decimal(9,6) | no |  |  |  |
| `longitude` | decimal(9,6) | no |  |  |  |
| `instructions` | varchar(280) | yes |  |  |  |
| `is_default` | boolean | no | `false` |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |
| `deleted_at` | timestamptz(3) | yes |  |  |  |

Indexes: (user_id, deleted_at).  
Partial unique `uq_address_default`: (user_id) where is_default AND deleted_at IS NULL.  

### restaurants

The business. Version 1 has exactly one row.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `name` | varchar(80) | no |  |  |  |
| `tagline` | varchar(120) | yes |  |  |  |
| `support_email` | varchar(254) | no |  |  |  |
| `support_phone` | varchar(16) | no |  |  |  |
| `currency` | char(3) | no |  |  | ISO 4217. All prices and orders use this currency. |
| `currency_exponent` | smallint | no |  |  | Digits after the decimal point for the currency. |
| `tax_rate_bps` | integer | no | `0` |  | Basis points: 1100 = 11 %. |
| `prices_include_tax` | boolean | no | `true` |  |  |
| `cash_currency` | char(3) | yes |  |  | Second currency accepted in cash, for example LBP. Null disables it. |
| `service_charge_bps` | integer | no | `0` |  | Dine-in service charge in basis points. |
| `accept_timeout_min` | smallint | no | `10` |  | Minutes a PENDING order may wait before automatic rejection. |
| `terms_url` | varchar(300) | no |  |  |  |
| `privacy_url` | varchar(300) | no |  |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

### branches

A kitchen that accepts orders.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `restaurant_id` | uuid | no |  | FK → restaurants (on delete restrict) |  |
| `name` | varchar(80) | no |  |  |  |
| `phone` | varchar(16) | no |  |  |  |
| `address_line` | varchar(200) | no |  |  |  |
| `city` | varchar(80) | no |  |  |  |
| `latitude` | decimal(9,6) | no |  |  |  |
| `longitude` | decimal(9,6) | no |  |  |  |
| `timezone` | varchar(40) | no |  |  | IANA name. Opening hours are evaluated in this zone. |
| `accepts_delivery` | boolean | no | `true` |  |  |
| `accepts_pickup` | boolean | no | `true` |  |  |
| `accepts_dine_in` | boolean | no | `true` |  |  |
| `approve_first_round` | boolean | no | `true` |  | When true a waiter approves the first round of each table session. |
| `is_paused` | boolean | no | `false` |  | Staff switch to stop new orders immediately. |
| `prep_minutes` | smallint | no | `15` |  |  |
| `is_active` | boolean | no | `true` |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (restaurant_id).  

### business_hours

Weekly opening periods. Several rows per day are allowed.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `branch_id` | uuid | no |  | FK → branches (on delete cascade) |  |
| `day_of_week` | smallint | no |  |  | 0 = Sunday. |
| `opens_min` | smallint | no |  |  | Minutes after local midnight. |
| `closes_min` | smallint | no |  |  | May exceed 1440 when closing after midnight. |

Unique: (branch_id, day_of_week, opens_min).  

### business_hour_exceptions

Holiday closures and special hours for one date.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `branch_id` | uuid | no |  | FK → branches (on delete cascade) |  |
| `date` | date | no |  |  |  |
| `is_closed` | boolean | no | `true` |  |  |
| `opens_min` | smallint | yes |  |  |  |
| `closes_min` | smallint | yes |  |  |  |
| `reason` | varchar(120) | yes |  |  |  |

Unique: (branch_id, date).  

### delivery_zones

Delivery area with its own fee and minimum.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `branch_id` | uuid | no |  | FK → branches (on delete cascade) |  |
| `name` | varchar(80) | no |  |  |  |
| `polygon` | jsonb | no |  |  | GeoJSON Polygon, validated by the API. |
| `fee_minor` | bigint | no |  |  |  |
| `min_order_minor` | bigint | no | `0` |  |  |
| `free_over_minor` | bigint | yes |  |  | Subtotal that makes delivery free. Null disables it. |
| `eta_min_minutes` | smallint | no |  |  |  |
| `eta_max_minutes` | smallint | no |  |  |  |
| `priority` | smallint | no | `0` |  | Highest wins when zones overlap. |
| `is_active` | boolean | no | `true` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (branch_id, is_active).  

### categories

Menu filter, for example Classic, Meat, Veggie, Spicy.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `slug` | varchar(60) | no |  | unique |  |
| `name` | varchar(60) | no |  |  |  |
| `name_ar` | varchar(80) | yes |  |  |  |
| `icon_key` | varchar(40) | yes |  |  |  |
| `sort_order` | smallint | no | `0` |  |  |
| `is_active` | boolean | no | `true` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (is_active, sort_order).  

### product_categories

Many-to-many link. A pizza can be both Meat and Spicy.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `product_id` | uuid | no |  | PK; FK → products (on delete cascade) |  |
| `category_id` | uuid | no |  | PK; FK → categories (on delete cascade) |  |

Indexes: (category_id).  

### products

Something on the menu. Prices live on variants.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `slug` | varchar(80) | no |  | unique |  |
| `name` | varchar(80) | no |  |  |  |
| `name_ar` | varchar(80) | yes |  |  |  |
| `description` | varchar(600) | no |  |  |  |
| `description_ar` | varchar(600) | yes |  |  |  |
| `kind` | ProductKind | no | `'PIZZA'` |  |  |
| `style_key` | varchar(40) | yes |  |  | Pizza tradition, for example lebanese, neapolitan, detroit. Matches the catalogue. |
| `spice_level` | smallint | no | `0` |  | 0 none, 3 very hot. |
| `dietary_tags` | varchar(30)[] | no |  |  | halal, vegetarian, vegan, contains-pork, contains-alcohol. |
| `station_id` | uuid | yes |  | FK → kitchen_stations (on delete set null) | Kitchen screen that prepares it. |
| `allows_halves` | boolean | no | `false` |  |  |
| `ingredient_tags` | varchar(40)[] | no |  |  | Short ingredient chips shown on the card, in order. |
| `badge` | varchar(20) | yes |  |  | Tab label on the card, for example Spicy or New. |
| `badge_ar` | varchar(20) | yes |  |  |  |
| `popular_option_ids` | uuid[] | no | `'{}'` |  | Options that are shown first in the builder. One that no longer exists is left out. |
| `calories_kcal` | smallint | yes |  |  |  |
| `allergens` | varchar(40)[] | no |  |  |  |
| `is_featured` | boolean | no | `false` |  |  |
| `is_active` | boolean | no | `true` |  |  |
| `sort_order` | smallint | no | `0` |  |  |
| `rating_average` | decimal(2,1) | yes |  |  | Maintained by a job from published reviews. |
| `rating_count` | integer | no | `0` |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |
| `deleted_at` | timestamptz(3) | yes |  |  |  |

Indexes: (station_id); (is_active, deleted_at, sort_order); (is_featured).  
Partial index `ix_products_search`: (name gin_trgm_ops) where is_active AND deleted_at IS NULL.  

### product_images

Photos and the transparent art layers used by the pizza animations.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `product_id` | uuid | no |  | FK → products (on delete cascade) |  |
| `layer` | ArtLayer | no | `'GALLERY'` |  |  |
| `storage_key` | varchar(300) | no |  |  |  |
| `alt_text` | varchar(160) | no |  |  |  |
| `width` | integer | no |  |  |  |
| `height` | integer | no |  |  |  |
| `blurhash` | varchar(60) | yes |  |  |  |
| `placement` | jsonb | yes |  |  | Landing position and rotation for topping pieces. |
| `sort_order` | smallint | no | `0` |  |  |

Indexes: (product_id, layer, sort_order).  

### product_variants

A size with its own price.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `product_id` | uuid | no |  | FK → products (on delete cascade) |  |
| `code` | varchar(10) | no |  |  |  |
| `name` | varchar(40) | no |  |  |  |
| `size_label` | varchar(20) | yes |  |  |  |
| `price_minor` | bigint | no |  |  |  |
| `visual_scale` | decimal(3,2) | no | `1.00` |  | Pizza scale on the menu relative to M = 1.00. |
| `is_default` | boolean | no | `false` |  |  |
| `is_active` | boolean | no | `true` |  |  |
| `sort_order` | smallint | no | `0` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Unique: (product_id, code).  
Partial unique `uq_variant_default`: (product_id) where is_default AND is_active.  

### customization_groups

Reusable question such as Crust, Extras or Remove ingredients.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `key` | varchar(40) | no |  | unique |  |
| `name` | varchar(60) | no |  |  |  |
| `name_ar` | varchar(80) | yes |  |  |  |
| `display` | varchar(12) | no |  |  | single, multiple or removal. Tells the app which control to draw. |
| `allows_halves` | boolean | no | `false` |  | May be put on one half only. |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

### customization_options

One answer inside a group.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `group_id` | uuid | no |  | FK → customization_groups (on delete cascade) |  |
| `name` | varchar(60) | no |  |  |  |
| `name_ar` | varchar(80) | yes |  |  |  |
| `price_delta_minor` | bigint | no | `0` |  |  |
| `max_quantity` | smallint | no | `1` |  |  |
| `icon_key` | varchar(300) | yes |  |  |  |
| `is_default` | boolean | no | `false` |  |  |
| `is_available` | boolean | no | `true` |  |  |
| `ingredient_id` | uuid | yes |  | FK → ingredients (on delete set null) | Hides the option when the ingredient runs out. |
| `sort_order` | smallint | no | `0` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (group_id, sort_order); (ingredient_id).  

### product_customization_groups

Attaches a group to a product with its selection limits.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `product_id` | uuid | no |  | PK; FK → products (on delete cascade) |  |
| `group_id` | uuid | no |  | PK; FK → customization_groups (on delete restrict) |  |
| `min_select` | smallint | no | `0` |  |  |
| `max_select` | smallint | no | `1` |  |  |
| `sort_order` | smallint | no | `0` |  |  |

Indexes: (group_id).  

### branch_product_availability

Per-branch switch and optional stock count. No row means available.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `branch_id` | uuid | no |  | PK; FK → branches (on delete cascade) |  |
| `product_id` | uuid | no |  | PK; FK → products (on delete cascade) |  |
| `is_available` | boolean | no | `true` |  |  |
| `stock_count` | integer | yes |  |  | Null means stock is not tracked. |
| `resumes_at` | timestamptz(3) | yes |  |  | Automatic return to available, for example tomorrow at opening. |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (product_id).  

### carts

Server-side basket. Belongs to a user, a guest token, or a whole table.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | yes |  | FK → users (on delete cascade) |  |
| `guest_token_hash` | char(64) | yes |  | unique | SHA-256 of the guest cart token. |
| `table_session_id` | uuid | yes |  | FK → table_sessions (on delete cascade) | Shared basket of everyone at a table. |
| `branch_id` | uuid | no |  | FK → branches (on delete restrict) |  |
| `status` | CartStatus | no | `'ACTIVE'` |  |  |
| `fulfilment` | FulfilmentType | no | `'DELIVERY'` |  |  |
| `coupon_id` | uuid | yes |  | FK → coupons (on delete set null) |  |
| `tip_minor` | bigint | no | `0` |  |  |
| `version` | integer | no | `1` |  | Optimistic lock. Every write increments it. |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (user_id, status); (branch_id); (coupon_id); (table_session_id); (status, updated_at).  
Partial unique `uq_cart_active_user`: (user_id) where status = 'ACTIVE' AND user_id IS NOT NULL.  
Partial unique `uq_cart_active_table`: (table_session_id) where status = 'ACTIVE' AND table_session_id IS NOT NULL.  

### cart_items

One line. Stores choices, never prices.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `cart_id` | uuid | no |  | FK → carts (on delete cascade) |  |
| `product_id` | uuid | no |  | FK → products (on delete cascade) |  |
| `variant_id` | uuid | no |  | FK → product_variants (on delete cascade) |  |
| `quantity` | smallint | no |  |  |  |
| `note` | varchar(140) | yes |  |  |  |
| `table_guest_id` | uuid | yes |  | FK → table_guests (on delete set null) | Who added it at a shared table. |
| `configuration_key` | char(64) | no |  |  | SHA-256 of guest, product, variant, sorted options with portion and intensity, and note. Same value = same line. |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Unique: (cart_id, configuration_key).  
Indexes: (table_guest_id); (product_id); (variant_id).  

### cart_item_customizations

A chosen option on a cart line.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `cart_item_id` | uuid | no |  | PK; FK → cart_items (on delete cascade) |  |
| `option_id` | uuid | no |  | PK; FK → customization_options (on delete cascade) |  |
| `quantity` | smallint | no | `1` |  |  |
| `portion` | Portion | no | `'WHOLE'` | PK |  |
| `intensity` | Intensity | no | `'NORMAL'` |  |  |

Indexes: (option_id).  

### promotions

A discount rule. Applies automatically or through coupons.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `name` | varchar(80) | no |  |  |  |
| `type` | PromotionType | no |  |  |  |
| `value` | bigint | no |  |  | Basis points for PERCENTAGE, minor units for FIXED_AMOUNT, 0 for FREE_DELIVERY. |
| `max_discount_minor` | bigint | yes |  |  |  |
| `min_subtotal_minor` | bigint | no | `0` |  |  |
| `is_automatic` | boolean | no | `false` |  |  |
| `starts_at` | timestamptz(3) | no |  |  |  |
| `ends_at` | timestamptz(3) | yes |  |  |  |
| `is_active` | boolean | no | `true` |  |  |
| `banner_image_key` | varchar(300) | yes |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (is_active, is_automatic, starts_at, ends_at).  

### coupons

Code a customer can type.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `promotion_id` | uuid | no |  | FK → promotions (on delete restrict) |  |
| `code` | varchar(30) | no |  | unique | Upper-cased. |
| `max_redemptions` | integer | yes |  |  |  |
| `max_per_user` | smallint | no | `1` |  |  |
| `redeemed_count` | integer | no | `0` |  | Changed only by the atomic redeem statement. |
| `is_active` | boolean | no | `true` |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (promotion_id).  

### coupon_redemptions

One use of a coupon by one order.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `coupon_id` | uuid | no |  | FK → coupons (on delete restrict) |  |
| `order_id` | uuid | no |  | FK → orders (on delete restrict); unique |  |
| `user_id` | uuid | yes |  | FK → users (on delete set null) |  |
| `contact_hash` | char(64) | no |  |  | HMAC of the verified phone. Limits guests per person. |
| `discount_minor` | bigint | no |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `released_at` | timestamptz(3) | yes |  |  |  |

Indexes: (coupon_id, contact_hash); (user_id).  

### orders

The financial record. Never deleted; totals never change after creation.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `order_number` | bigint | no | `sequence` | unique | Short number shown to people. Unique, from a sequence. |
| `user_id` | uuid | yes |  | FK → users (on delete restrict) |  |
| `branch_id` | uuid | no |  | FK → branches (on delete restrict) |  |
| `cart_id` | uuid | yes |  | FK → carts (on delete set null); unique | Unique: one cart becomes at most one order. |
| `status` | OrderStatus | no | `'PENDING'` |  |  |
| `kitchen_stage` | KitchenStage | yes |  |  |  |
| `stage_started_at` | timestamptz(3) | yes |  |  |  |
| `stage_expected_sec` | smallint | yes |  |  |  |
| `fulfilment` | FulfilmentType | no |  |  |  |
| `source` | OrderSource | no | `'APP'` |  |  |
| `table_session_id` | uuid | yes |  | FK → table_sessions (on delete restrict) | Set for dine-in. Each send to the kitchen is one order (a round). |
| `round_number` | smallint | yes |  |  |  |
| `taken_by_user_id` | uuid | yes |  |  | Staff member who entered the order, if any. |
| `contact_name` | varchar(120) | yes |  |  |  |
| `contact_phone` | varchar(16) | yes |  |  |  |
| `contact_email` | varchar(254) | yes |  |  |  |
| `delivery_address` | jsonb | yes |  |  | Copy of the address at order time. Null for pickup. |
| `delivery_note` | varchar(280) | yes |  |  |  |
| `tracking_token_hash` | char(64) | yes |  | unique | SHA-256 of the guest tracking token. |
| `currency` | char(3) | no |  |  |  |
| `currency_exponent` | smallint | no |  |  |  |
| `subtotal_minor` | bigint | no |  |  |  |
| `discount_minor` | bigint | no | `0` |  |  |
| `delivery_fee_minor` | bigint | no | `0` |  |  |
| `tax_minor` | bigint | no | `0` |  | Tax added on top. Zero when prices include tax. |
| `tax_included_minor` | bigint | no | `0` |  | Tax already inside prices, for the receipt. |
| `tip_minor` | bigint | no | `0` |  |  |
| `service_charge_minor` | bigint | no | `0` |  |  |
| `total_minor` | bigint | no |  |  |  |
| `price_terms` | jsonb | yes |  |  | Tax, service, delivery fee and offers as they were at order time, to calculate again when a dish is taken off. Never changes. |
| `promotion_id` | uuid | yes |  | FK → promotions (on delete restrict) |  |
| `coupon_code` | varchar(30) | yes |  |  |  |
| `payment_method` | PaymentMethod | yes |  |  | Null for dine-in, where the table bill is paid instead. |
| `scheduled_for` | timestamptz(3) | yes |  |  |  |
| `estimated_ready_at` | timestamptz(3) | yes |  |  |  |
| `estimated_delivery_at` | timestamptz(3) | yes |  |  |  |
| `version` | integer | no | `1` |  | Optimistic lock for status changes. |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |
| `completed_at` | timestamptz(3) | yes |  |  |  |
| `anonymized_at` | timestamptz(3) | yes |  |  |  |

Unique: (table_session_id, round_number).  
Indexes: (user_id, created_at DESC); (branch_id, status, created_at DESC); (created_at); (promotion_id).  
Partial index `ix_orders_live`: (branch_id, created_at) where status IN ('PENDING','CONFIRMED','PREPARING','READY','OUT_FOR_DELIVERY').  

### order_items

Order line with a full copy of names and prices.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `order_id` | uuid | no |  | FK → orders (on delete restrict) |  |
| `product_id` | uuid | yes |  | FK → products (on delete set null) | Link for reordering only. Never used for display or totals. |
| `variant_id` | uuid | yes |  | FK → product_variants (on delete set null) |  |
| `product_name` | varchar(80) | no |  |  |  |
| `variant_name` | varchar(40) | no |  |  |  |
| `image_key` | varchar(300) | yes |  |  |  |
| `base_price_minor` | bigint | no |  |  |  |
| `unit_price_minor` | bigint | no |  |  | Base plus all option deltas, for one unit. |
| `quantity` | smallint | no |  |  |  |
| `line_total_minor` | bigint | no |  |  |  |
| `note` | varchar(140) | yes |  |  |  |
| `position` | smallint | no |  |  |  |
| `table_guest_id` | uuid | yes |  | FK → table_guests (on delete set null) | Who ordered it at a shared table. Used for the split bill. |
| `guest_name` | varchar(40) | yes |  |  | Copy of the guest name. |
| `station_id` | uuid | yes |  | FK → kitchen_stations (on delete set null) |  |
| `kitchen_stage` | KitchenStage | no | `'QUEUED'` |  |  |
| `stage_changed_at` | timestamptz(3) | yes |  |  |  |

Unique: (order_id, position).  
Indexes: (table_guest_id); (station_id, kitchen_stage); (product_id); (variant_id).  

### order_item_customizations

Copy of one chosen option.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `order_item_id` | uuid | no |  | FK → order_items (on delete restrict) |  |
| `option_id` | uuid | yes |  | FK → customization_options (on delete set null) |  |
| `group_name` | varchar(60) | no |  |  |  |
| `option_name` | varchar(60) | no |  |  |  |
| `price_delta_minor` | bigint | no |  |  |  |
| `quantity` | smallint | no | `1` |  |  |
| `portion` | Portion | no | `'WHOLE'` |  |  |
| `intensity` | Intensity | no | `'NORMAL'` |  |  |

Indexes: (order_item_id); (option_id).  

### payments

One attempt to pay for an order or for one share of a table bill. No card data, ever.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `order_id` | uuid | yes |  | FK → orders (on delete restrict) | Exactly one of orderId and billShareId is set. |
| `bill_share_id` | uuid | yes |  | FK → bill_shares (on delete restrict) |  |
| `method` | PaymentMethod | no |  |  |  |
| `status` | PaymentStatus | no | `'PENDING'` |  |  |
| `provider` | varchar(30) | no |  |  | Adapter name, or cash. |
| `provider_reference` | varchar(120) | yes |  |  |  |
| `instrument_label` | varchar(60) | yes |  |  | Wallet or card brand and last four, as reported by the provider. |
| `amount_minor` | bigint | no |  |  |  |
| `refunded_minor` | bigint | no | `0` |  |  |
| `currency` | char(3) | no |  |  |  |
| `failure_code` | varchar(60) | yes |  |  |  |
| `received_minor` | bigint | yes |  |  | What the company has instead of our amount (AMOUNT_MISMATCH). It goes back by hand and is never in our books. |
| `received_currency` | varchar(10) | yes |  |  |  |
| `tendered` | jsonb | yes |  |  | Cash given per currency in minor units: {"USD": "2000", "LBP": "8950000"}. |
| `change_given` | jsonb | yes |  |  | Cash handed back per currency. |
| `exchange_rate` | decimal(18,6) | yes |  |  | Units of the second currency per 1 unit of the order currency. |
| `cash_shift_id` | uuid | yes |  | FK → cash_shifts (on delete restrict) |  |
| `collected_by_user_id` | uuid | yes |  |  | Staff member who confirmed cash. |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |
| `captured_at` | timestamptz(3) | yes |  |  |  |

Unique: (provider, provider_reference).  
Indexes: (order_id, status); (bill_share_id, status); (cash_shift_id); (status, created_at).  
Partial unique `uq_share_payment_captured`: (bill_share_id) where status IN ('CAPTURED','PARTIALLY_REFUNDED','REFUNDED').  
Partial unique `uq_share_payment_open`: (bill_share_id) where status IN ('PENDING','REQUIRES_ACTION','AUTHORIZED').  
Partial unique `uq_payment_captured`: (order_id) where status IN ('CAPTURED','PARTIALLY_REFUNDED','REFUNDED').  
Partial unique `uq_payment_open`: (order_id) where status IN ('PENDING','REQUIRES_ACTION','AUTHORIZED').  

### refunds

Money returned to a customer.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `payment_id` | uuid | no |  | FK → payments (on delete restrict) |  |
| `amount_minor` | bigint | no |  |  |  |
| `status` | RefundStatus | no | `'REQUESTED'` |  |  |
| `reason` | varchar(280) | no |  |  |  |
| `provider_reference` | varchar(120) | yes |  | unique |  |
| `requested_by_user_id` | uuid | yes |  |  |  |
| `approved_by_user_id` | uuid | yes |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `completed_at` | timestamptz(3) | yes |  |  |  |

Indexes: (payment_id); (status, created_at).  

### webhook_events

Provider events already seen. The unique pair stops replays and duplicates.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `provider` | varchar(30) | no |  |  |  |
| `provider_event_id` | varchar(160) | no |  |  |  |
| `type` | varchar(80) | no |  |  |  |
| `payload` | jsonb | no |  |  | Allow-listed fields only. |
| `received_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `processed_at` | timestamptz(3) | yes |  |  |  |
| `attempts` | smallint | no | `0` |  |  |
| `last_error` | varchar(500) | yes |  |  |  |

Unique: (provider, provider_event_id).  
Indexes: (processed_at, received_at).  
Partial index `ix_webhook_pending`: (received_at) where processed_at IS NULL.  

### idempotency_keys

Stored result of a retried write.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `scope` | varchar(80) | no |  |  | user:<id>, guest:<cart id>. |
| `key` | varchar(80) | no |  |  |  |
| `endpoint` | varchar(120) | no |  |  |  |
| `request_hash` | char(64) | no |  |  |  |
| `response_status` | smallint | yes |  |  | Null while the first request is still running. |
| `response_body` | jsonb | yes |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `expires_at` | timestamptz(3) | no |  |  |  |

Unique: (scope, endpoint, key).  
Indexes: (expires_at).  

### order_status_history

Append-only list of status and kitchen-stage changes.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `order_id` | uuid | no |  | FK → orders (on delete restrict) |  |
| `from_status` | OrderStatus | yes |  |  |  |
| `to_status` | OrderStatus | no |  |  |  |
| `stage` | KitchenStage | yes |  |  |  |
| `actor_type` | ActorType | no |  |  |  |
| `actor_user_id` | uuid | yes |  |  |  |
| `reason` | varchar(280) | yes |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (order_id, created_at).  

### notifications

Messages to users, in-app and pushed.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | no |  | FK → users (on delete cascade) |  |
| `channel` | NotificationChannel | no |  |  |  |
| `status` | NotificationStatus | no | `'QUEUED'` |  |  |
| `type` | varchar(40) | no |  |  |  |
| `title` | varchar(120) | no |  |  |  |
| `body` | varchar(400) | no |  |  |  |
| `data` | jsonb | yes |  |  |  |
| `dedupe_key` | varchar(160) | no |  | unique | Stops duplicates, for example order:<id>:READY:PUSH. |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `sent_at` | timestamptz(3) | yes |  |  |  |
| `read_at` | timestamptz(3) | yes |  |  |  |

Indexes: (user_id, channel, created_at DESC).  

### favorites

Products a customer has saved.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `user_id` | uuid | no |  | PK; FK → users (on delete cascade) |  |
| `product_id` | uuid | no |  | PK; FK → products (on delete cascade) |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (product_id).  

### recently_viewed

Last products a customer opened.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `user_id` | uuid | no |  | PK; FK → users (on delete cascade) |  |
| `product_id` | uuid | no |  | PK; FK → products (on delete cascade) |  |
| `viewed_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (user_id, viewed_at DESC); (product_id).  

### reviews

Rating by someone who received the product.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | yes |  | FK → users (on delete set null) |  |
| `product_id` | uuid | no |  | FK → products (on delete cascade) |  |
| `order_id` | uuid | no |  | FK → orders (on delete restrict) |  |
| `rating` | smallint | no |  |  |  |
| `comment` | varchar(1000) | yes |  |  |  |
| `status` | ReviewStatus | no | `'PENDING'` |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Unique: (order_id, product_id).  
Indexes: (product_id, status); (user_id).  

### support_tickets

Complaint or question.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | yes |  | FK → users (on delete set null) |  |
| `order_id` | uuid | yes |  | FK → orders (on delete set null) |  |
| `contact` | varchar(254) | no |  |  |  |
| `subject` | varchar(120) | no |  |  |  |
| `message` | varchar(2000) | no |  |  |  |
| `status` | TicketStatus | no | `'OPEN'` |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `resolved_at` | timestamptz(3) | yes |  |  |  |
| `reply` | varchar(2000) | yes |  |  | The last answer that was sent by email. |
| `replied_at` | timestamptz(3) | yes |  |  |  |

Indexes: (status, created_at); (user_id); (order_id).  

### audit_logs

Append-only record of privileged actions.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `actor_type` | ActorType | no |  |  |  |
| `actor_user_id` | uuid | yes |  |  | Plain value, not a foreign key, so the log outlives the user. |
| `action` | varchar(80) | no |  |  |  |
| `entity_type` | varchar(40) | no |  |  |  |
| `entity_id` | varchar(80) | yes |  |  |  |
| `changes` | jsonb | yes |  |  | Changed fields with personal data removed. |
| `ip_address` | inet | yes |  |  |  |
| `request_id` | varchar(40) | yes |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (entity_type, entity_id, created_at); (actor_user_id, created_at); (created_at).  

### outbox_events

Events written in the same transaction as the change they describe.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `type` | varchar(80) | no |  |  |  |
| `aggregate_id` | uuid | no |  |  |  |
| `payload` | jsonb | no |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `published_at` | timestamptz(3) | yes |  |  |  |
| `attempts` | smallint | no | `0` |  |  |

Indexes: (published_at, created_at).  
Partial index `ix_outbox_pending`: (created_at) where published_at IS NULL.  

### staff_profiles

Work details of a staff member.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `user_id` | uuid | no |  | PK; FK → users (on delete cascade) |  |
| `branch_id` | uuid | yes |  | FK → branches (on delete set null) |  |
| `job_title` | varchar(60) | no |  |  |  |
| `pin_hash` | varchar(255) | yes |  |  | Argon2id of the 6-digit PIN used on paired restaurant devices only. |
| `pin_failed_count` | smallint | no | `0` |  |  |
| `pin_locked_until` | timestamptz(3) | yes |  |  |  |
| `hired_on` | date | yes |  |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (branch_id).  

### user_permission_overrides

Extra permission given to, or taken from, one person. DENY always wins.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `user_id` | uuid | no |  | PK; FK → users (on delete cascade) |  |
| `permission_id` | uuid | no |  | PK; FK → permissions (on delete cascade) |  |
| `effect` | PermissionEffect | no |  |  |  |
| `expires_at` | timestamptz(3) | yes |  |  | Automatic end, for example cover for one evening. |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (permission_id).  

### staff_shifts

Clock-in and clock-out.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `user_id` | uuid | no |  | FK → users (on delete restrict) |  |
| `branch_id` | uuid | no |  | FK → branches (on delete restrict) |  |
| `started_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `ended_at` | timestamptz(3) | yes |  |  |  |

Indexes: (user_id, started_at); (branch_id, started_at).  
Partial unique `uq_staff_shift_open`: (user_id) where ended_at IS NULL.  

### pos_devices

Tablet or till paired by a manager. Allows PIN sign-in.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `branch_id` | uuid | no |  | FK → branches (on delete cascade) |  |
| `name` | varchar(60) | no |  |  |  |
| `screen` | ScreenType | no |  |  |  |
| `token_hash` | char(64) | no |  | unique | SHA-256 of the device token. |
| `station_id` | uuid | yes |  | FK → kitchen_stations (on delete set null) | Station shown on a kitchen screen. Null shows all. |
| `last_seen_at` | timestamptz(3) | yes |  |  |  |
| `revoked_at` | timestamptz(3) | yes |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (branch_id); (station_id).  

### kitchen_stations

Part of the kitchen with its own queue: oven, cold, drinks.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `branch_id` | uuid | no |  | FK → branches (on delete cascade) |  |
| `name` | varchar(40) | no |  |  |  |
| `sort_order` | smallint | no | `0` |  |  |
| `is_active` | boolean | no | `true` |  |  |

Unique: (branch_id, name).  

### ingredients

Raw ingredient the chef can switch off everywhere at once.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `key` | varchar(60) | no |  | unique |  |
| `name` | varchar(80) | no |  |  |  |
| `name_ar` | varchar(80) | yes |  |  |  |
| `kind` | varchar(20) | no |  |  | crust, sauce, cheese, meat, seafood, vegetable, fruit, herb, finish, sweet. |
| `allergens` | varchar(40)[] | no |  |  |  |
| `dietary_tags` | varchar(30)[] | no |  |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (kind).  

### product_ingredients

Recipe link. A required ingredient that runs out hides the product.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `product_id` | uuid | no |  | PK; FK → products (on delete cascade) |  |
| `ingredient_id` | uuid | no |  | PK; FK → ingredients (on delete restrict) |  |
| `is_required` | boolean | no | `true` |  |  |
| `is_removable` | boolean | no | `true` |  | Customer may leave it out. |
| `portion` | Portion | no | `'WHOLE'` |  | LEFT or RIGHT for a pizza that is made in two halves. |

Indexes: (ingredient_id).  

### branch_ingredient_availability

Ingredient switch per branch. No row means available.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `branch_id` | uuid | no |  | PK; FK → branches (on delete cascade) |  |
| `ingredient_id` | uuid | no |  | PK; FK → ingredients (on delete cascade) |  |
| `is_available` | boolean | no | `true` |  |  |
| `resumes_at` | timestamptz(3) | yes |  |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (ingredient_id).  

### dining_tables

A physical table with a printed QR code.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `branch_id` | uuid | no |  | FK → branches (on delete restrict) |  |
| `number` | varchar(10) | no |  |  |  |
| `area` | varchar(40) | yes |  |  |  |
| `seats` | smallint | no |  |  |  |
| `qr_token` | varchar(43) | no |  | unique | Random value inside the QR link. Replacing it disables old prints. |
| `layout` | jsonb | yes |  |  | Position on the floor plan. |
| `is_active` | boolean | no | `true` |  |  |

Unique: (branch_id, number).  

### table_sessions

One party at one table, from first scan to paid.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `table_id` | uuid | no |  | FK → dining_tables (on delete restrict) |  |
| `status` | TableSessionStatus | no | `'OPEN'` |  |  |
| `waiter_user_id` | uuid | yes |  | FK → users (on delete set null) |  |
| `join_code` | char(4) | no |  |  | Four digits shown at the table. Later guests type it to join. |
| `approved_at` | timestamptz(3) | yes |  |  | Set when a waiter accepts the party. |
| `split_mode` | SplitMode | yes |  |  |  |
| `version` | integer | no | `1` |  |  |
| `opened_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `closed_at` | timestamptz(3) | yes |  |  |  |

Indexes: (table_id, status); (waiter_user_id); (closed_at).  
Partial unique `uq_session_open_table`: (table_id) where status <> 'CLOSED'.  

### table_guests

A person at the table. No account needed.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `session_id` | uuid | no |  | FK → table_sessions (on delete cascade) |  |
| `user_id` | uuid | yes |  | FK → users (on delete set null) |  |
| `display_name` | varchar(40) | no |  |  |  |
| `color_index` | smallint | no |  |  | Index into the guest colour list. |
| `token_hash` | char(64) | no |  | unique | SHA-256 of the guest token. |
| `by_staff` | boolean | no | `false` |  | Somebody without a phone, added by the staff. |
| `joined_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `left_at` | timestamptz(3) | yes |  |  |  |

Unique: (session_id, display_name).  
Indexes: (user_id).  

### bill_shares

What one payer pays from the table bill.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `session_id` | uuid | no |  | FK → table_sessions (on delete restrict) |  |
| `guest_id` | uuid | yes |  | FK → table_guests (on delete set null) | Payer. Null when staff take the payment for the table. |
| `label` | varchar(60) | no |  |  |  |
| `mode` | SplitMode | no |  |  |  |
| `status` | BillShareStatus | no | `'DRAFT'` |  |  |
| `amount_minor` | bigint | no |  |  | Share of items, service charge and tax, after discounts. |
| `tip_minor` | bigint | no | `0` |  |  |
| `currency` | char(3) | no |  |  |  |
| `locked_until` | timestamptz(3) | yes |  |  | A LOCKED share returns to DRAFT after this time. |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `paid_at` | timestamptz(3) | yes |  |  |  |

Indexes: (session_id, status); (guest_id).  

### bill_share_items

Part of an order line inside a share. A shared pizza has several rows.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `share_id` | uuid | no |  | PK; FK → bill_shares (on delete cascade) |  |
| `order_item_id` | uuid | no |  | PK; FK → order_items (on delete restrict) |  |
| `allocated_minor` | bigint | no |  |  |  |

Indexes: (order_item_id).  

### order_adjustments

Correction to an order. Orders themselves never change.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `order_id` | uuid | no |  | FK → orders (on delete restrict) |  |
| `order_item_id` | uuid | yes |  | FK → order_items (on delete restrict) |  |
| `type` | AdjustmentType | no |  |  |  |
| `amount_minor` | bigint | no |  |  | Amount taken off the bill. Positive, or 0 for a free dish that is taken off. |
| `reason` | varchar(200) | no |  |  |  |
| `created_by_user_id` | uuid | no |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (order_id); (order_item_id).  

### service_requests

Call waiter, ask for the bill.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `session_id` | uuid | no |  | FK → table_sessions (on delete cascade) |  |
| `guest_id` | uuid | yes |  | FK → table_guests (on delete set null) | Who asked. |
| `type` | ServiceRequestType | no |  |  |  |
| `status` | ServiceRequestStatus | no | `'OPEN'` |  |  |
| `note` | varchar(140) | yes |  |  |  |
| `handled_by_user_id` | uuid | yes |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `handled_at` | timestamptz(3) | yes |  |  |  |

Indexes: (session_id, status); (guest_id).  

### deliveries

Rider trip for one delivery order.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `order_id` | uuid | no |  | FK → orders (on delete restrict); unique |  |
| `rider_user_id` | uuid | yes |  | FK → users (on delete set null) |  |
| `status` | DeliveryStatus | no | `'UNASSIGNED'` |  |  |
| `handover_code_hash` | char(64) | yes |  |  | HMAC of the 4-digit code the customer reads to the rider. |
| `last_latitude` | decimal(9,6) | yes |  |  | Latest position. Cleared 24 hours after delivery. |
| `last_longitude` | decimal(9,6) | yes |  |  |  |
| `located_at` | timestamptz(3) | yes |  |  |  |
| `assigned_at` | timestamptz(3) | yes |  |  |  |
| `picked_up_at` | timestamptz(3) | yes |  |  |  |
| `arrived_at` | timestamptz(3) | yes |  |  |  |
| `delivered_at` | timestamptz(3) | yes |  |  |  |
| `failure_reason` | varchar(200) | yes |  |  |  |

Indexes: (rider_user_id, status).  

### cash_shifts

Cash drawer from opening float to closing count.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `branch_id` | uuid | no |  | FK → branches (on delete restrict) |  |
| `cashier_user_id` | uuid | no |  | FK → users (on delete restrict) |  |
| `opened_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `closed_at` | timestamptz(3) | yes |  |  |  |
| `opening_float` | jsonb | no |  |  | Amounts per currency in minor units: {"USD": "5000", "LBP": "0"}. |
| `counted_cash` | jsonb | yes |  |  |  |
| `expected_cash` | jsonb | yes |  |  |  |
| `note` | varchar(280) | yes |  |  |  |

Indexes: (branch_id, opened_at); (cashier_user_id).  
Partial unique `uq_cash_shift_open`: (cashier_user_id) where closed_at IS NULL.  

### cash_movements

Money added to or taken from the drawer outside a sale.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `shift_id` | uuid | no |  | FK → cash_shifts (on delete restrict) |  |
| `type` | CashMovementType | no |  |  |  |
| `amount_minor` | bigint | no |  |  |  |
| `currency` | char(3) | no |  |  |  |
| `reason` | varchar(200) | no |  |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |

Indexes: (shift_id).  

### exchange_rates

Rate used for cash in the second currency. Newest effective row wins.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `from_currency` | char(3) | no |  |  |  |
| `to_currency` | char(3) | no |  |  |  |
| `rate` | decimal(18,6) | no |  |  |  |
| `effective_from` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `set_by_user_id` | uuid | no |  |  |  |

Indexes: (from_currency, to_currency, effective_from DESC).  

### themes

Look of the customer app and table page. Edited in Looks.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `name` | varchar(60) | no |  |  |  |
| `status` | ThemeStatus | no | `'DRAFT'` |  |  |
| `tokens` | jsonb | no |  |  | Token values that differ from the built-in theme. Validated against a schema. |
| `sections` | jsonb | yes |  |  | The first page that belongs to this look. Null: publishing it leaves the first page as it is. |
| `version` | integer | no | `1` |  |  |
| `created_at` | timestamptz(3) | no | `CURRENT_TIMESTAMP` |  |  |
| `published_at` | timestamptz(3) | yes |  |  |  |
| `published_by_user_id` | uuid | yes |  |  |  |

Indexes: (status).  
Partial unique `uq_theme_published`: (status) where status = 'PUBLISHED'.  

### home_sections

Block on the customer home screen, in order.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | uuid | no |  | PK |  |
| `type` | varchar(20) | no |  |  | hero, categories, collection, banner, reorder, builder. |
| `title` | varchar(80) | yes |  |  |  |
| `title_ar` | varchar(80) | yes |  |  |  |
| `config` | jsonb | no |  |  |  |
| `sort_order` | smallint | no |  |  |  |
| `is_active` | boolean | no | `true` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |

Indexes: (is_active, sort_order).  

### settings

Typed setting. Allowed keys and shapes are defined in code.

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `key` | varchar(60) | no |  | PK |  |
| `value` | jsonb | no |  |  |  |
| `version` | integer | no | `1` |  |  |
| `updated_at` | timestamptz(3) | no | set by API on write |  |  |
| `updated_by_user_id` | uuid | yes |  |  |  |
