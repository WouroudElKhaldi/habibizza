SET lock_timeout = '5s';

-- Generated from schema.prisma. Phase 7 must confirm there is no drift with: prisma migrate diff

CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');
CREATE TYPE "UserKind" AS ENUM ('CUSTOMER', 'STAFF');
CREATE TYPE "VerificationChannel" AS ENUM ('EMAIL', 'PHONE');
CREATE TYPE "VerificationPurpose" AS ENUM ('VERIFY_CONTACT', 'PASSWORD_RESET', 'GUEST_CHECKOUT');
CREATE TYPE "FulfilmentType" AS ENUM ('DELIVERY', 'PICKUP', 'DINE_IN');
CREATE TYPE "OrderSource" AS ENUM ('APP', 'WEB', 'QR_TABLE', 'WAITER', 'CASHIER');
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'PAYMENT_FAILED', 'REJECTED', 'CANCELLED', 'REFUNDED');
CREATE TYPE "KitchenStage" AS ENUM ('QUEUED', 'OVEN', 'SLICE', 'PACK', 'READY', 'SERVED');
CREATE TYPE "Portion" AS ENUM ('WHOLE', 'LEFT', 'RIGHT');
CREATE TYPE "Intensity" AS ENUM ('LIGHT', 'NORMAL', 'EXTRA');
CREATE TYPE "ProductKind" AS ENUM ('PIZZA', 'BUILDER', 'SIDE', 'DRINK', 'DESSERT', 'DIP');
CREATE TYPE "TableSessionStatus" AS ENUM ('OPEN', 'BILLING', 'CLOSED');
CREATE TYPE "ServiceRequestType" AS ENUM ('CALL_WAITER', 'BILL', 'WATER', 'CLEAN', 'OTHER');
CREATE TYPE "ServiceRequestStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'DONE');
CREATE TYPE "SplitMode" AS ENUM ('FULL', 'BY_ITEM', 'EQUAL', 'AMOUNT');
CREATE TYPE "BillShareStatus" AS ENUM ('DRAFT', 'LOCKED', 'PAID', 'CANCELLED');
CREATE TYPE "AdjustmentType" AS ENUM ('VOID', 'COMP', 'DISCOUNT');
CREATE TYPE "DeliveryStatus" AS ENUM ('UNASSIGNED', 'ASSIGNED', 'PICKED_UP', 'ARRIVED', 'DELIVERED', 'FAILED');
CREATE TYPE "PermissionEffect" AS ENUM ('ALLOW', 'DENY');
CREATE TYPE "ScreenType" AS ENUM ('ADMIN', 'CASHIER', 'WAITER', 'KITCHEN', 'RIDER', 'ORDER_BOARD');
CREATE TYPE "ThemeStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "CashMovementType" AS ENUM ('PAY_IN', 'PAY_OUT', 'DROP');
CREATE TYPE "PaymentMethod" AS ENUM ('CASH_ON_DELIVERY', 'CASH_ON_PICKUP', 'CASH_AT_TABLE', 'WHISH', 'ONLINE_CARD');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'REQUIRES_ACTION', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED');
CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'APPROVED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'DENIED');
CREATE TYPE "PromotionType" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT', 'FREE_DELIVERY');
CREATE TYPE "ActorType" AS ENUM ('CUSTOMER', 'STAFF', 'SYSTEM', 'PROVIDER');
CREATE TYPE "NotificationChannel" AS ENUM ('PUSH', 'IN_APP', 'EMAIL', 'SMS');
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED', 'READ');
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'PUBLISHED', 'HIDDEN');
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');
CREATE TYPE "CartStatus" AS ENUM ('ACTIVE', 'CONVERTED', 'MERGED', 'ABANDONED');
CREATE TYPE "ArtLayer" AS ENUM ('DOUGH', 'SAUCE', 'CHEESE', 'TOPPING_PIECE', 'BAKED', 'EXTRA_PIECE', 'THUMBNAIL', 'GALLERY');

CREATE TABLE "users" (
  "id" UUID NOT NULL,
  "kind" "UserKind" NOT NULL DEFAULT 'CUSTOMER',
  "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
  "email" VARCHAR(254),
  "phone" VARCHAR(16),
  "full_name" VARCHAR(120),
  "password_hash" VARCHAR(255),
  "email_verified_at" TIMESTAMPTZ(3),
  "phone_verified_at" TIMESTAMPTZ(3),
  "mfa_secret_enc" VARCHAR(255),
  "locale" VARCHAR(10) NOT NULL DEFAULT 'en',
  "marketing_opt_in" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "roles" (
  "id" UUID NOT NULL,
  "key" VARCHAR(40) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "is_system" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "home_screen" "ScreenType" NOT NULL DEFAULT 'ADMIN',
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "permissions" (
  "id" UUID NOT NULL,
  "key" VARCHAR(60) NOT NULL,
  "description" VARCHAR(200) NOT NULL,
  "group_name" VARCHAR(40) NOT NULL,
  CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "role_permissions" (
  "role_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id", "permission_id")
);

CREATE TABLE "user_roles" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role_id" UUID NOT NULL,
  "branch_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sessions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "refresh_token_hash" CHAR(64) NOT NULL,
  "previous_token_hash" CHAR(64),
  "rotated_at" TIMESTAMPTZ(3),
  "device_label" VARCHAR(120),
  "ip_address" INET,
  "user_agent" VARCHAR(255),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "revoked_at" TIMESTAMPTZ(3),
  "revoked_reason" VARCHAR(40),
  CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "verification_codes" (
  "id" UUID NOT NULL,
  "user_id" UUID,
  "channel" "VerificationChannel" NOT NULL,
  "purpose" "VerificationPurpose" NOT NULL,
  "destination" VARCHAR(254) NOT NULL,
  "code_hash" CHAR(64) NOT NULL,
  "attempts" SMALLINT NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "consumed_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "verification_codes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "devices" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "push_token" VARCHAR(512) NOT NULL,
  "platform" VARCHAR(10) NOT NULL,
  "app_version" VARCHAR(20),
  "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "addresses" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "label" VARCHAR(40) NOT NULL,
  "line1" VARCHAR(160) NOT NULL,
  "line2" VARCHAR(160),
  "area" VARCHAR(80) NOT NULL,
  "city" VARCHAR(80) NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "latitude" DECIMAL(9,6) NOT NULL,
  "longitude" DECIMAL(9,6) NOT NULL,
  "instructions" VARCHAR(280),
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "restaurants" (
  "id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "tagline" VARCHAR(120),
  "support_email" VARCHAR(254) NOT NULL,
  "support_phone" VARCHAR(16) NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "currency_exponent" SMALLINT NOT NULL,
  "tax_rate_bps" INTEGER NOT NULL DEFAULT 0,
  "prices_include_tax" BOOLEAN NOT NULL DEFAULT true,
  "cash_currency" CHAR(3),
  "service_charge_bps" INTEGER NOT NULL DEFAULT 0,
  "accept_timeout_min" SMALLINT NOT NULL DEFAULT 10,
  "terms_url" VARCHAR(300) NOT NULL,
  "privacy_url" VARCHAR(300) NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "restaurants_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "branches" (
  "id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "phone" VARCHAR(16) NOT NULL,
  "address_line" VARCHAR(200) NOT NULL,
  "city" VARCHAR(80) NOT NULL,
  "latitude" DECIMAL(9,6) NOT NULL,
  "longitude" DECIMAL(9,6) NOT NULL,
  "timezone" VARCHAR(40) NOT NULL,
  "accepts_delivery" BOOLEAN NOT NULL DEFAULT true,
  "accepts_pickup" BOOLEAN NOT NULL DEFAULT true,
  "accepts_dine_in" BOOLEAN NOT NULL DEFAULT true,
  "approve_first_round" BOOLEAN NOT NULL DEFAULT true,
  "is_paused" BOOLEAN NOT NULL DEFAULT false,
  "prep_minutes" SMALLINT NOT NULL DEFAULT 15,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "business_hours" (
  "id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "day_of_week" SMALLINT NOT NULL,
  "opens_min" SMALLINT NOT NULL,
  "closes_min" SMALLINT NOT NULL,
  CONSTRAINT "business_hours_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "business_hour_exceptions" (
  "id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "date" DATE NOT NULL,
  "is_closed" BOOLEAN NOT NULL DEFAULT true,
  "opens_min" SMALLINT,
  "closes_min" SMALLINT,
  "reason" VARCHAR(120),
  CONSTRAINT "business_hour_exceptions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_zones" (
  "id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "polygon" JSONB NOT NULL,
  "fee_minor" BIGINT NOT NULL,
  "min_order_minor" BIGINT NOT NULL DEFAULT 0,
  "free_over_minor" BIGINT,
  "eta_min_minutes" SMALLINT NOT NULL,
  "eta_max_minutes" SMALLINT NOT NULL,
  "priority" SMALLINT NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "delivery_zones_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "categories" (
  "id" UUID NOT NULL,
  "slug" VARCHAR(60) NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "name_ar" VARCHAR(80),
  "icon_key" VARCHAR(40),
  "sort_order" SMALLINT NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_categories" (
  "product_id" UUID NOT NULL,
  "category_id" UUID NOT NULL,
  CONSTRAINT "product_categories_pkey" PRIMARY KEY ("product_id", "category_id")
);

CREATE TABLE "products" (
  "id" UUID NOT NULL,
  "slug" VARCHAR(80) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "name_ar" VARCHAR(80),
  "description" VARCHAR(600) NOT NULL,
  "description_ar" VARCHAR(600),
  "kind" "ProductKind" NOT NULL DEFAULT 'PIZZA',
  "style_key" VARCHAR(40),
  "spice_level" SMALLINT NOT NULL DEFAULT 0,
  "dietary_tags" VARCHAR(30)[],
  "station_id" UUID,
  "allows_halves" BOOLEAN NOT NULL DEFAULT false,
  "ingredient_tags" VARCHAR(40)[],
  "badge" VARCHAR(20),
  "calories_kcal" SMALLINT,
  "allergens" VARCHAR(40)[],
  "is_featured" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" SMALLINT NOT NULL DEFAULT 0,
  "rating_average" DECIMAL(2,1),
  "rating_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_images" (
  "id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "layer" "ArtLayer" NOT NULL DEFAULT 'GALLERY',
  "storage_key" VARCHAR(300) NOT NULL,
  "alt_text" VARCHAR(160) NOT NULL,
  "width" INTEGER NOT NULL,
  "height" INTEGER NOT NULL,
  "blurhash" VARCHAR(60),
  "placement" JSONB,
  "sort_order" SMALLINT NOT NULL DEFAULT 0,
  CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_variants" (
  "id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "code" VARCHAR(10) NOT NULL,
  "name" VARCHAR(40) NOT NULL,
  "size_label" VARCHAR(20),
  "price_minor" BIGINT NOT NULL,
  "visual_scale" DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" SMALLINT NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "customization_groups" (
  "id" UUID NOT NULL,
  "key" VARCHAR(40) NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "name_ar" VARCHAR(80),
  "display" VARCHAR(12) NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "customization_groups_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "customization_options" (
  "id" UUID NOT NULL,
  "group_id" UUID NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "name_ar" VARCHAR(80),
  "price_delta_minor" BIGINT NOT NULL DEFAULT 0,
  "max_quantity" SMALLINT NOT NULL DEFAULT 1,
  "icon_key" VARCHAR(300),
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "is_available" BOOLEAN NOT NULL DEFAULT true,
  "ingredient_id" UUID,
  "sort_order" SMALLINT NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "customization_options_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_customization_groups" (
  "product_id" UUID NOT NULL,
  "group_id" UUID NOT NULL,
  "min_select" SMALLINT NOT NULL DEFAULT 0,
  "max_select" SMALLINT NOT NULL DEFAULT 1,
  "sort_order" SMALLINT NOT NULL DEFAULT 0,
  CONSTRAINT "product_customization_groups_pkey" PRIMARY KEY ("product_id", "group_id")
);

CREATE TABLE "branch_product_availability" (
  "branch_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "is_available" BOOLEAN NOT NULL DEFAULT true,
  "stock_count" INTEGER,
  "resumes_at" TIMESTAMPTZ(3),
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "branch_product_availability_pkey" PRIMARY KEY ("branch_id", "product_id")
);

CREATE TABLE "carts" (
  "id" UUID NOT NULL,
  "user_id" UUID,
  "guest_token_hash" CHAR(64),
  "table_session_id" UUID,
  "branch_id" UUID NOT NULL,
  "status" "CartStatus" NOT NULL DEFAULT 'ACTIVE',
  "fulfilment" "FulfilmentType" NOT NULL DEFAULT 'DELIVERY',
  "coupon_id" UUID,
  "tip_minor" BIGINT NOT NULL DEFAULT 0,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cart_items" (
  "id" UUID NOT NULL,
  "cart_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "variant_id" UUID NOT NULL,
  "quantity" SMALLINT NOT NULL,
  "note" VARCHAR(140),
  "table_guest_id" UUID,
  "configuration_key" CHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cart_item_customizations" (
  "cart_item_id" UUID NOT NULL,
  "option_id" UUID NOT NULL,
  "quantity" SMALLINT NOT NULL DEFAULT 1,
  "portion" "Portion" NOT NULL DEFAULT 'WHOLE',
  "intensity" "Intensity" NOT NULL DEFAULT 'NORMAL',
  CONSTRAINT "cart_item_customizations_pkey" PRIMARY KEY ("cart_item_id", "option_id", "portion")
);

CREATE TABLE "promotions" (
  "id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "type" "PromotionType" NOT NULL,
  "value" BIGINT NOT NULL,
  "max_discount_minor" BIGINT,
  "min_subtotal_minor" BIGINT NOT NULL DEFAULT 0,
  "is_automatic" BOOLEAN NOT NULL DEFAULT false,
  "starts_at" TIMESTAMPTZ(3) NOT NULL,
  "ends_at" TIMESTAMPTZ(3),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "banner_image_key" VARCHAR(300),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "coupons" (
  "id" UUID NOT NULL,
  "promotion_id" UUID NOT NULL,
  "code" VARCHAR(30) NOT NULL,
  "max_redemptions" INTEGER,
  "max_per_user" SMALLINT NOT NULL DEFAULT 1,
  "redeemed_count" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "coupon_redemptions" (
  "id" UUID NOT NULL,
  "coupon_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "user_id" UUID,
  "contact_hash" CHAR(64) NOT NULL,
  "discount_minor" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "released_at" TIMESTAMPTZ(3),
  CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "orders" (
  "id" UUID NOT NULL,
  "order_number" BIGSERIAL NOT NULL,
  "user_id" UUID,
  "branch_id" UUID NOT NULL,
  "cart_id" UUID,
  "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
  "kitchen_stage" "KitchenStage",
  "stage_started_at" TIMESTAMPTZ(3),
  "stage_expected_sec" SMALLINT,
  "fulfilment" "FulfilmentType" NOT NULL,
  "source" "OrderSource" NOT NULL DEFAULT 'APP',
  "table_session_id" UUID,
  "round_number" SMALLINT,
  "taken_by_user_id" UUID,
  "contact_name" VARCHAR(120),
  "contact_phone" VARCHAR(16),
  "contact_email" VARCHAR(254),
  "delivery_address" JSONB,
  "delivery_note" VARCHAR(280),
  "tracking_token_hash" CHAR(64),
  "currency" CHAR(3) NOT NULL,
  "currency_exponent" SMALLINT NOT NULL,
  "subtotal_minor" BIGINT NOT NULL,
  "discount_minor" BIGINT NOT NULL DEFAULT 0,
  "delivery_fee_minor" BIGINT NOT NULL DEFAULT 0,
  "tax_minor" BIGINT NOT NULL DEFAULT 0,
  "tax_included_minor" BIGINT NOT NULL DEFAULT 0,
  "tip_minor" BIGINT NOT NULL DEFAULT 0,
  "service_charge_minor" BIGINT NOT NULL DEFAULT 0,
  "total_minor" BIGINT NOT NULL,
  "promotion_id" UUID,
  "coupon_code" VARCHAR(30),
  "payment_method" "PaymentMethod",
  "scheduled_for" TIMESTAMPTZ(3),
  "estimated_ready_at" TIMESTAMPTZ(3),
  "estimated_delivery_at" TIMESTAMPTZ(3),
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "completed_at" TIMESTAMPTZ(3),
  "anonymized_at" TIMESTAMPTZ(3),
  CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_items" (
  "id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "product_id" UUID,
  "variant_id" UUID,
  "product_name" VARCHAR(80) NOT NULL,
  "variant_name" VARCHAR(40) NOT NULL,
  "image_key" VARCHAR(300),
  "base_price_minor" BIGINT NOT NULL,
  "unit_price_minor" BIGINT NOT NULL,
  "quantity" SMALLINT NOT NULL,
  "line_total_minor" BIGINT NOT NULL,
  "note" VARCHAR(140),
  "position" SMALLINT NOT NULL,
  "table_guest_id" UUID,
  "guest_name" VARCHAR(40),
  "station_id" UUID,
  "kitchen_stage" "KitchenStage" NOT NULL DEFAULT 'QUEUED',
  "stage_changed_at" TIMESTAMPTZ(3),
  CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_item_customizations" (
  "id" UUID NOT NULL,
  "order_item_id" UUID NOT NULL,
  "option_id" UUID,
  "group_name" VARCHAR(60) NOT NULL,
  "option_name" VARCHAR(60) NOT NULL,
  "price_delta_minor" BIGINT NOT NULL,
  "quantity" SMALLINT NOT NULL DEFAULT 1,
  "portion" "Portion" NOT NULL DEFAULT 'WHOLE',
  "intensity" "Intensity" NOT NULL DEFAULT 'NORMAL',
  CONSTRAINT "order_item_customizations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "payments" (
  "id" UUID NOT NULL,
  "order_id" UUID,
  "bill_share_id" UUID,
  "method" "PaymentMethod" NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "provider" VARCHAR(30) NOT NULL,
  "provider_reference" VARCHAR(120),
  "instrument_label" VARCHAR(60),
  "amount_minor" BIGINT NOT NULL,
  "refunded_minor" BIGINT NOT NULL DEFAULT 0,
  "currency" CHAR(3) NOT NULL,
  "failure_code" VARCHAR(60),
  "tendered" JSONB,
  "change_given" JSONB,
  "exchange_rate" DECIMAL(18,6),
  "cash_shift_id" UUID,
  "collected_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "captured_at" TIMESTAMPTZ(3),
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "refunds" (
  "id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "amount_minor" BIGINT NOT NULL,
  "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
  "reason" VARCHAR(280) NOT NULL,
  "provider_reference" VARCHAR(120),
  "requested_by_user_id" UUID,
  "approved_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(3),
  CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "webhook_events" (
  "id" UUID NOT NULL,
  "provider" VARCHAR(30) NOT NULL,
  "provider_event_id" VARCHAR(160) NOT NULL,
  "type" VARCHAR(80) NOT NULL,
  "payload" JSONB NOT NULL,
  "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMPTZ(3),
  "attempts" SMALLINT NOT NULL DEFAULT 0,
  "last_error" VARCHAR(500),
  CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "idempotency_keys" (
  "id" UUID NOT NULL,
  "scope" VARCHAR(80) NOT NULL,
  "key" VARCHAR(80) NOT NULL,
  "endpoint" VARCHAR(120) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "response_status" SMALLINT,
  "response_body" JSONB,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_status_history" (
  "id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "from_status" "OrderStatus",
  "to_status" "OrderStatus" NOT NULL,
  "stage" "KitchenStage",
  "actor_type" "ActorType" NOT NULL,
  "actor_user_id" UUID,
  "reason" VARCHAR(280),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notifications" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "channel" "NotificationChannel" NOT NULL,
  "status" "NotificationStatus" NOT NULL DEFAULT 'QUEUED',
  "type" VARCHAR(40) NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "body" VARCHAR(400) NOT NULL,
  "data" JSONB,
  "dedupe_key" VARCHAR(160) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sent_at" TIMESTAMPTZ(3),
  "read_at" TIMESTAMPTZ(3),
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "favorites" (
  "user_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "favorites_pkey" PRIMARY KEY ("user_id", "product_id")
);

CREATE TABLE "recently_viewed" (
  "user_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "viewed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "recently_viewed_pkey" PRIMARY KEY ("user_id", "product_id")
);

CREATE TABLE "reviews" (
  "id" UUID NOT NULL,
  "user_id" UUID,
  "product_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "rating" SMALLINT NOT NULL,
  "comment" VARCHAR(1000),
  "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_tickets" (
  "id" UUID NOT NULL,
  "user_id" UUID,
  "order_id" UUID,
  "contact" VARCHAR(254) NOT NULL,
  "subject" VARCHAR(120) NOT NULL,
  "message" VARCHAR(2000) NOT NULL,
  "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMPTZ(3),
  CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL,
  "actor_type" "ActorType" NOT NULL,
  "actor_user_id" UUID,
  "action" VARCHAR(80) NOT NULL,
  "entity_type" VARCHAR(40) NOT NULL,
  "entity_id" VARCHAR(80),
  "changes" JSONB,
  "ip_address" INET,
  "request_id" VARCHAR(40),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "outbox_events" (
  "id" UUID NOT NULL,
  "type" VARCHAR(80) NOT NULL,
  "aggregate_id" UUID NOT NULL,
  "payload" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMPTZ(3),
  "attempts" SMALLINT NOT NULL DEFAULT 0,
  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "staff_profiles" (
  "user_id" UUID NOT NULL,
  "branch_id" UUID,
  "job_title" VARCHAR(60) NOT NULL,
  "pin_hash" VARCHAR(255),
  "pin_failed_count" SMALLINT NOT NULL DEFAULT 0,
  "pin_locked_until" TIMESTAMPTZ(3),
  "hired_on" DATE,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "user_permission_overrides" (
  "user_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL,
  "effect" "PermissionEffect" NOT NULL,
  "expires_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_permission_overrides_pkey" PRIMARY KEY ("user_id", "permission_id")
);

CREATE TABLE "staff_shifts" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMPTZ(3),
  CONSTRAINT "staff_shifts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pos_devices" (
  "id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "screen" "ScreenType" NOT NULL,
  "token_hash" CHAR(64) NOT NULL,
  "station_id" UUID,
  "last_seen_at" TIMESTAMPTZ(3),
  "revoked_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pos_devices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "kitchen_stations" (
  "id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "name" VARCHAR(40) NOT NULL,
  "sort_order" SMALLINT NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "kitchen_stations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ingredients" (
  "id" UUID NOT NULL,
  "key" VARCHAR(60) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "name_ar" VARCHAR(80),
  "kind" VARCHAR(20) NOT NULL,
  "allergens" VARCHAR(40)[],
  "dietary_tags" VARCHAR(30)[],
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ingredients_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_ingredients" (
  "product_id" UUID NOT NULL,
  "ingredient_id" UUID NOT NULL,
  "is_required" BOOLEAN NOT NULL DEFAULT true,
  "is_removable" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "product_ingredients_pkey" PRIMARY KEY ("product_id", "ingredient_id")
);

CREATE TABLE "branch_ingredient_availability" (
  "branch_id" UUID NOT NULL,
  "ingredient_id" UUID NOT NULL,
  "is_available" BOOLEAN NOT NULL DEFAULT true,
  "resumes_at" TIMESTAMPTZ(3),
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "branch_ingredient_availability_pkey" PRIMARY KEY ("branch_id", "ingredient_id")
);

CREATE TABLE "dining_tables" (
  "id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "number" VARCHAR(10) NOT NULL,
  "area" VARCHAR(40),
  "seats" SMALLINT NOT NULL,
  "qr_token" VARCHAR(43) NOT NULL,
  "layout" JSONB,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "dining_tables_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "table_sessions" (
  "id" UUID NOT NULL,
  "table_id" UUID NOT NULL,
  "status" "TableSessionStatus" NOT NULL DEFAULT 'OPEN',
  "waiter_user_id" UUID,
  "join_code" CHAR(4) NOT NULL,
  "approved_at" TIMESTAMPTZ(3),
  "split_mode" "SplitMode",
  "version" INTEGER NOT NULL DEFAULT 1,
  "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closed_at" TIMESTAMPTZ(3),
  CONSTRAINT "table_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "table_guests" (
  "id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "user_id" UUID,
  "display_name" VARCHAR(40) NOT NULL,
  "color_index" SMALLINT NOT NULL,
  "token_hash" CHAR(64) NOT NULL,
  "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "left_at" TIMESTAMPTZ(3),
  CONSTRAINT "table_guests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "bill_shares" (
  "id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "guest_id" UUID,
  "label" VARCHAR(60) NOT NULL,
  "mode" "SplitMode" NOT NULL,
  "status" "BillShareStatus" NOT NULL DEFAULT 'DRAFT',
  "amount_minor" BIGINT NOT NULL,
  "tip_minor" BIGINT NOT NULL DEFAULT 0,
  "currency" CHAR(3) NOT NULL,
  "locked_until" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paid_at" TIMESTAMPTZ(3),
  CONSTRAINT "bill_shares_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "bill_share_items" (
  "share_id" UUID NOT NULL,
  "order_item_id" UUID NOT NULL,
  "allocated_minor" BIGINT NOT NULL,
  CONSTRAINT "bill_share_items_pkey" PRIMARY KEY ("share_id", "order_item_id")
);

CREATE TABLE "order_adjustments" (
  "id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "order_item_id" UUID,
  "type" "AdjustmentType" NOT NULL,
  "amount_minor" BIGINT NOT NULL,
  "reason" VARCHAR(200) NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "order_adjustments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "service_requests" (
  "id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "type" "ServiceRequestType" NOT NULL,
  "status" "ServiceRequestStatus" NOT NULL DEFAULT 'OPEN',
  "note" VARCHAR(140),
  "handled_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "handled_at" TIMESTAMPTZ(3),
  CONSTRAINT "service_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "deliveries" (
  "id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "rider_user_id" UUID,
  "status" "DeliveryStatus" NOT NULL DEFAULT 'UNASSIGNED',
  "handover_code_hash" CHAR(64),
  "last_latitude" DECIMAL(9,6),
  "last_longitude" DECIMAL(9,6),
  "located_at" TIMESTAMPTZ(3),
  "assigned_at" TIMESTAMPTZ(3),
  "picked_up_at" TIMESTAMPTZ(3),
  "arrived_at" TIMESTAMPTZ(3),
  "delivered_at" TIMESTAMPTZ(3),
  "failure_reason" VARCHAR(200),
  CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cash_shifts" (
  "id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "cashier_user_id" UUID NOT NULL,
  "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closed_at" TIMESTAMPTZ(3),
  "opening_float" JSONB NOT NULL,
  "counted_cash" JSONB,
  "expected_cash" JSONB,
  "note" VARCHAR(280),
  CONSTRAINT "cash_shifts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cash_movements" (
  "id" UUID NOT NULL,
  "shift_id" UUID NOT NULL,
  "type" "CashMovementType" NOT NULL,
  "amount_minor" BIGINT NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "reason" VARCHAR(200) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cash_movements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "exchange_rates" (
  "id" UUID NOT NULL,
  "from_currency" CHAR(3) NOT NULL,
  "to_currency" CHAR(3) NOT NULL,
  "rate" DECIMAL(18,6) NOT NULL,
  "effective_from" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "set_by_user_id" UUID NOT NULL,
  CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "themes" (
  "id" UUID NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "status" "ThemeStatus" NOT NULL DEFAULT 'DRAFT',
  "tokens" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMPTZ(3),
  "published_by_user_id" UUID,
  CONSTRAINT "themes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "home_sections" (
  "id" UUID NOT NULL,
  "type" VARCHAR(20) NOT NULL,
  "title" VARCHAR(80),
  "title_ar" VARCHAR(80),
  "config" JSONB NOT NULL,
  "sort_order" SMALLINT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "home_sections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "settings" (
  "key" VARCHAR(60) NOT NULL,
  "value" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "updated_by_user_id" UUID,
  CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");
CREATE INDEX "users_kind_status_created_at_idx" ON "users"("kind", "status", "created_at");
CREATE UNIQUE INDEX "roles_key_key" ON "roles"("key");
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions"("permission_id");
CREATE INDEX "user_roles_user_id_idx" ON "user_roles"("user_id");
CREATE INDEX "user_roles_role_id_idx" ON "user_roles"("role_id");
CREATE INDEX "user_roles_branch_id_idx" ON "user_roles"("branch_id");
CREATE UNIQUE INDEX "sessions_refresh_token_hash_key" ON "sessions"("refresh_token_hash");
CREATE UNIQUE INDEX "sessions_previous_token_hash_key" ON "sessions"("previous_token_hash");
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");
CREATE INDEX "verification_codes_destination_purpose_created_at_idx" ON "verification_codes"("destination", "purpose", "created_at");
CREATE INDEX "verification_codes_user_id_idx" ON "verification_codes"("user_id");
CREATE INDEX "verification_codes_expires_at_idx" ON "verification_codes"("expires_at");
CREATE UNIQUE INDEX "devices_push_token_key" ON "devices"("push_token");
CREATE INDEX "devices_user_id_idx" ON "devices"("user_id");
CREATE INDEX "addresses_user_id_deleted_at_idx" ON "addresses"("user_id", "deleted_at");
CREATE INDEX "branches_restaurant_id_idx" ON "branches"("restaurant_id");
CREATE UNIQUE INDEX "business_hours_branch_id_day_of_week_opens_min_key" ON "business_hours"("branch_id", "day_of_week", "opens_min");
CREATE UNIQUE INDEX "business_hour_exceptions_branch_id_date_key" ON "business_hour_exceptions"("branch_id", "date");
CREATE INDEX "delivery_zones_branch_id_is_active_idx" ON "delivery_zones"("branch_id", "is_active");
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");
CREATE INDEX "categories_is_active_sort_order_idx" ON "categories"("is_active", "sort_order");
CREATE INDEX "product_categories_category_id_idx" ON "product_categories"("category_id");
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");
CREATE INDEX "products_station_id_idx" ON "products"("station_id");
CREATE INDEX "products_is_active_deleted_at_sort_order_idx" ON "products"("is_active", "deleted_at", "sort_order");
CREATE INDEX "products_is_featured_idx" ON "products"("is_featured");
CREATE INDEX "product_images_product_id_layer_sort_order_idx" ON "product_images"("product_id", "layer", "sort_order");
CREATE UNIQUE INDEX "product_variants_product_id_code_key" ON "product_variants"("product_id", "code");
CREATE UNIQUE INDEX "customization_groups_key_key" ON "customization_groups"("key");
CREATE INDEX "customization_options_group_id_sort_order_idx" ON "customization_options"("group_id", "sort_order");
CREATE INDEX "customization_options_ingredient_id_idx" ON "customization_options"("ingredient_id");
CREATE INDEX "product_customization_groups_group_id_idx" ON "product_customization_groups"("group_id");
CREATE INDEX "branch_product_availability_product_id_idx" ON "branch_product_availability"("product_id");
CREATE UNIQUE INDEX "carts_guest_token_hash_key" ON "carts"("guest_token_hash");
CREATE INDEX "carts_user_id_status_idx" ON "carts"("user_id", "status");
CREATE INDEX "carts_branch_id_idx" ON "carts"("branch_id");
CREATE INDEX "carts_coupon_id_idx" ON "carts"("coupon_id");
CREATE INDEX "carts_table_session_id_idx" ON "carts"("table_session_id");
CREATE INDEX "carts_status_updated_at_idx" ON "carts"("status", "updated_at");
CREATE UNIQUE INDEX "cart_items_cart_id_configuration_key_key" ON "cart_items"("cart_id", "configuration_key");
CREATE INDEX "cart_items_table_guest_id_idx" ON "cart_items"("table_guest_id");
CREATE INDEX "cart_items_product_id_idx" ON "cart_items"("product_id");
CREATE INDEX "cart_items_variant_id_idx" ON "cart_items"("variant_id");
CREATE INDEX "cart_item_customizations_option_id_idx" ON "cart_item_customizations"("option_id");
CREATE INDEX "promotions_is_active_is_automatic_starts_at_ends_at_idx" ON "promotions"("is_active", "is_automatic", "starts_at", "ends_at");
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");
CREATE INDEX "coupons_promotion_id_idx" ON "coupons"("promotion_id");
CREATE UNIQUE INDEX "coupon_redemptions_order_id_key" ON "coupon_redemptions"("order_id");
CREATE INDEX "coupon_redemptions_coupon_id_contact_hash_idx" ON "coupon_redemptions"("coupon_id", "contact_hash");
CREATE INDEX "coupon_redemptions_user_id_idx" ON "coupon_redemptions"("user_id");
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");
CREATE UNIQUE INDEX "orders_cart_id_key" ON "orders"("cart_id");
CREATE UNIQUE INDEX "orders_tracking_token_hash_key" ON "orders"("tracking_token_hash");
CREATE UNIQUE INDEX "orders_table_session_id_round_number_key" ON "orders"("table_session_id", "round_number");
CREATE INDEX "orders_user_id_created_at_idx" ON "orders"("user_id", "created_at" DESC);
CREATE INDEX "orders_branch_id_status_created_at_idx" ON "orders"("branch_id", "status", "created_at" DESC);
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at");
CREATE INDEX "orders_promotion_id_idx" ON "orders"("promotion_id");
CREATE UNIQUE INDEX "order_items_order_id_position_key" ON "order_items"("order_id", "position");
CREATE INDEX "order_items_table_guest_id_idx" ON "order_items"("table_guest_id");
CREATE INDEX "order_items_station_id_kitchen_stage_idx" ON "order_items"("station_id", "kitchen_stage");
CREATE INDEX "order_items_product_id_idx" ON "order_items"("product_id");
CREATE INDEX "order_items_variant_id_idx" ON "order_items"("variant_id");
CREATE INDEX "order_item_customizations_order_item_id_idx" ON "order_item_customizations"("order_item_id");
CREATE INDEX "order_item_customizations_option_id_idx" ON "order_item_customizations"("option_id");
CREATE UNIQUE INDEX "payments_provider_provider_reference_key" ON "payments"("provider", "provider_reference");
CREATE INDEX "payments_order_id_status_idx" ON "payments"("order_id", "status");
CREATE INDEX "payments_bill_share_id_status_idx" ON "payments"("bill_share_id", "status");
CREATE INDEX "payments_cash_shift_id_idx" ON "payments"("cash_shift_id");
CREATE INDEX "payments_status_created_at_idx" ON "payments"("status", "created_at");
CREATE UNIQUE INDEX "refunds_provider_reference_key" ON "refunds"("provider_reference");
CREATE INDEX "refunds_payment_id_idx" ON "refunds"("payment_id");
CREATE INDEX "refunds_status_created_at_idx" ON "refunds"("status", "created_at");
CREATE UNIQUE INDEX "webhook_events_provider_provider_event_id_key" ON "webhook_events"("provider", "provider_event_id");
CREATE INDEX "webhook_events_processed_at_received_at_idx" ON "webhook_events"("processed_at", "received_at");
CREATE UNIQUE INDEX "idempotency_keys_scope_endpoint_key_key" ON "idempotency_keys"("scope", "endpoint", "key");
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");
CREATE INDEX "order_status_history_order_id_created_at_idx" ON "order_status_history"("order_id", "created_at");
CREATE UNIQUE INDEX "notifications_dedupe_key_key" ON "notifications"("dedupe_key");
CREATE INDEX "notifications_user_id_channel_created_at_idx" ON "notifications"("user_id", "channel", "created_at" DESC);
CREATE INDEX "favorites_product_id_idx" ON "favorites"("product_id");
CREATE INDEX "recently_viewed_user_id_viewed_at_idx" ON "recently_viewed"("user_id", "viewed_at" DESC);
CREATE INDEX "recently_viewed_product_id_idx" ON "recently_viewed"("product_id");
CREATE UNIQUE INDEX "reviews_order_id_product_id_key" ON "reviews"("order_id", "product_id");
CREATE INDEX "reviews_product_id_status_idx" ON "reviews"("product_id", "status");
CREATE INDEX "reviews_user_id_idx" ON "reviews"("user_id");
CREATE INDEX "support_tickets_status_created_at_idx" ON "support_tickets"("status", "created_at");
CREATE INDEX "support_tickets_user_id_idx" ON "support_tickets"("user_id");
CREATE INDEX "support_tickets_order_id_idx" ON "support_tickets"("order_id");
CREATE INDEX "audit_logs_entity_type_entity_id_created_at_idx" ON "audit_logs"("entity_type", "entity_id", "created_at");
CREATE INDEX "audit_logs_actor_user_id_created_at_idx" ON "audit_logs"("actor_user_id", "created_at");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");
CREATE INDEX "outbox_events_published_at_created_at_idx" ON "outbox_events"("published_at", "created_at");
CREATE INDEX "staff_profiles_branch_id_idx" ON "staff_profiles"("branch_id");
CREATE INDEX "user_permission_overrides_permission_id_idx" ON "user_permission_overrides"("permission_id");
CREATE INDEX "staff_shifts_user_id_started_at_idx" ON "staff_shifts"("user_id", "started_at");
CREATE INDEX "staff_shifts_branch_id_started_at_idx" ON "staff_shifts"("branch_id", "started_at");
CREATE UNIQUE INDEX "pos_devices_token_hash_key" ON "pos_devices"("token_hash");
CREATE INDEX "pos_devices_branch_id_idx" ON "pos_devices"("branch_id");
CREATE INDEX "pos_devices_station_id_idx" ON "pos_devices"("station_id");
CREATE UNIQUE INDEX "kitchen_stations_branch_id_name_key" ON "kitchen_stations"("branch_id", "name");
CREATE UNIQUE INDEX "ingredients_key_key" ON "ingredients"("key");
CREATE INDEX "ingredients_kind_idx" ON "ingredients"("kind");
CREATE INDEX "product_ingredients_ingredient_id_idx" ON "product_ingredients"("ingredient_id");
CREATE INDEX "branch_ingredient_availability_ingredient_id_idx" ON "branch_ingredient_availability"("ingredient_id");
CREATE UNIQUE INDEX "dining_tables_qr_token_key" ON "dining_tables"("qr_token");
CREATE UNIQUE INDEX "dining_tables_branch_id_number_key" ON "dining_tables"("branch_id", "number");
CREATE INDEX "table_sessions_table_id_status_idx" ON "table_sessions"("table_id", "status");
CREATE INDEX "table_sessions_waiter_user_id_idx" ON "table_sessions"("waiter_user_id");
CREATE UNIQUE INDEX "table_guests_token_hash_key" ON "table_guests"("token_hash");
CREATE UNIQUE INDEX "table_guests_session_id_display_name_key" ON "table_guests"("session_id", "display_name");
CREATE INDEX "table_guests_user_id_idx" ON "table_guests"("user_id");
CREATE INDEX "bill_shares_session_id_status_idx" ON "bill_shares"("session_id", "status");
CREATE INDEX "bill_shares_guest_id_idx" ON "bill_shares"("guest_id");
CREATE INDEX "bill_share_items_order_item_id_idx" ON "bill_share_items"("order_item_id");
CREATE INDEX "order_adjustments_order_id_idx" ON "order_adjustments"("order_id");
CREATE INDEX "order_adjustments_order_item_id_idx" ON "order_adjustments"("order_item_id");
CREATE INDEX "service_requests_session_id_status_idx" ON "service_requests"("session_id", "status");
CREATE UNIQUE INDEX "deliveries_order_id_key" ON "deliveries"("order_id");
CREATE INDEX "deliveries_rider_user_id_status_idx" ON "deliveries"("rider_user_id", "status");
CREATE INDEX "cash_shifts_branch_id_opened_at_idx" ON "cash_shifts"("branch_id", "opened_at");
CREATE INDEX "cash_shifts_cashier_user_id_idx" ON "cash_shifts"("cashier_user_id");
CREATE INDEX "cash_movements_shift_id_idx" ON "cash_movements"("shift_id");
CREATE INDEX "exchange_rates_from_currency_to_currency_effective_from_idx" ON "exchange_rates"("from_currency", "to_currency", "effective_from" DESC);
CREATE INDEX "themes_status_idx" ON "themes"("status");
CREATE INDEX "home_sections_is_active_sort_order_idx" ON "home_sections"("is_active", "sort_order");

ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "verification_codes" ADD CONSTRAINT "verification_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "branches" ADD CONSTRAINT "branches_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "business_hours" ADD CONSTRAINT "business_hours_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_hour_exceptions" ADD CONSTRAINT "business_hour_exceptions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "customization_options" ADD CONSTRAINT "customization_options_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "customization_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "customization_options" ADD CONSTRAINT "customization_options_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_customization_groups" ADD CONSTRAINT "product_customization_groups_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_customization_groups" ADD CONSTRAINT "product_customization_groups_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "customization_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "branch_product_availability" ADD CONSTRAINT "branch_product_availability_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "branch_product_availability" ADD CONSTRAINT "branch_product_availability_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "carts" ADD CONSTRAINT "carts_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "carts" ADD CONSTRAINT "carts_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "carts" ADD CONSTRAINT "carts_table_session_id_fkey" FOREIGN KEY ("table_session_id") REFERENCES "table_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_table_guest_id_fkey" FOREIGN KEY ("table_guest_id") REFERENCES "table_guests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "cart_item_customizations" ADD CONSTRAINT "cart_item_customizations_cart_item_id_fkey" FOREIGN KEY ("cart_item_id") REFERENCES "cart_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cart_item_customizations" ADD CONSTRAINT "cart_item_customizations_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "customization_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_table_session_id_fkey" FOREIGN KEY ("table_session_id") REFERENCES "table_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_table_guest_id_fkey" FOREIGN KEY ("table_guest_id") REFERENCES "table_guests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "order_item_customizations" ADD CONSTRAINT "order_item_customizations_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_item_customizations" ADD CONSTRAINT "order_item_customizations_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "customization_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_bill_share_id_fkey" FOREIGN KEY ("bill_share_id") REFERENCES "bill_shares"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_cash_shift_id_fkey" FOREIGN KEY ("cash_shift_id") REFERENCES "cash_shifts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pos_devices" ADD CONSTRAINT "pos_devices_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_devices" ADD CONSTRAINT "pos_devices_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "kitchen_stations" ADD CONSTRAINT "kitchen_stations_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_ingredients" ADD CONSTRAINT "product_ingredients_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_ingredients" ADD CONSTRAINT "product_ingredients_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "branch_ingredient_availability" ADD CONSTRAINT "branch_ingredient_availability_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "branch_ingredient_availability" ADD CONSTRAINT "branch_ingredient_availability_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "dining_tables" ADD CONSTRAINT "dining_tables_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "table_sessions" ADD CONSTRAINT "table_sessions_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "dining_tables"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "table_sessions" ADD CONSTRAINT "table_sessions_waiter_user_id_fkey" FOREIGN KEY ("waiter_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "table_guests" ADD CONSTRAINT "table_guests_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "table_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "table_guests" ADD CONSTRAINT "table_guests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bill_shares" ADD CONSTRAINT "bill_shares_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "table_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bill_shares" ADD CONSTRAINT "bill_shares_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "table_guests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bill_share_items" ADD CONSTRAINT "bill_share_items_share_id_fkey" FOREIGN KEY ("share_id") REFERENCES "bill_shares"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bill_share_items" ADD CONSTRAINT "bill_share_items_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_adjustments" ADD CONSTRAINT "order_adjustments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_adjustments" ADD CONSTRAINT "order_adjustments_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "table_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_rider_user_id_fkey" FOREIGN KEY ("rider_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "cash_shifts" ADD CONSTRAINT "cash_shifts_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_shifts" ADD CONSTRAINT "cash_shifts_cashier_user_id_fkey" FOREIGN KEY ("cashier_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "cash_shifts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
