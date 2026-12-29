# Backend modules

25 modules. Each table has exactly one owner; only the owner reads or writes it. Others call the public service.

| Folder | Module | Owns tables | May call | Public service | Main rules |
|---|---|---|---|---|---|
| `auth` | Authentication | sessions, verification_codes | users, notifications | `AuthService` | Tokens, codes, two-step sign-in, PIN |
| `users` | Users | users, devices, staff_profiles, staff_shifts | auth | `UserService` | Profile, deletion, export, shifts |
| `access` | Roles and permissions | roles, permissions, role_permissions, user_roles, user_permission_overrides, pos_devices | users | `AccessService.can()` | Effective permissions, branch limits, no escalation |
| `restaurant` | Restaurant configuration | restaurants, settings, exchange_rates | none | `SettingsService` | Typed settings |
| `branches` | Branches and hours | branches, business_hours, business_hour_exceptions | restaurant | `BranchService.isOpen()` | Local time, holidays, pause |
| `catalog` | Products and categories | products, product_images, product_variants, categories, product_categories, recently_viewed | inventory | `CatalogService` | Menu building, cache, import |
| `customization` | Product customisation | customization_groups, customization_options, product_customization_groups | catalog | `CustomizationService.validate()` | Limits, halves, amounts |
| `pricing` | Pricing | none | customization, promotions, delivery-zones, restaurant | `PricingService.quote()` | Pure calculation, no database writes |
| `inventory` | Inventory and availability | ingredients, product_ingredients, branch_ingredient_availability, branch_product_availability | none | `AvailabilityService` | Switches, counted stock |
| `cart` | Cart | carts, cart_items, cart_item_customizations | pricing, inventory, customization | `CartService` | Versions, merging |
| `promotions` | Promotions and coupons | promotions, coupons, coupon_redemptions | none | `PromotionService` | Eligibility, atomic redeem |
| `addresses` | Addresses | addresses | users | `AddressService` | Own addresses only |
| `delivery-zones` | Delivery zones and fees | delivery_zones | branches | `ZoneService.quote()` | Point in polygon |
| `orders` | Orders | orders, order_items, order_item_customizations, order_status_history, order_adjustments, idempotency_keys | cart, pricing, inventory, promotions, payments | `OrderService` | Creation, state machine |
| `kitchen` | Kitchen | kitchen_stations | orders | `KitchenService` | Queues, dish stages, roll-up |
| `tables` | Tables and bill splitting | dining_tables, table_sessions, table_guests, service_requests, bill_shares, bill_share_items | cart, orders, payments, pricing | `TableService, BillService` | Joining, rounds, shares |
| `payments` | Payments | payments, refunds, webhook_events, cash_shifts, cash_movements | orders, tables | `PaymentService` | Adapters, checks, drawer |
| `deliveries` | Riders | deliveries | orders | `DeliveryService` | Assignment, position, code |
| `notifications` | Notifications | notifications, outbox_events | users | `NotificationService` | Outbox, push, SMS, email, templates |
| `favorites` | Favourites | favorites | catalog | `FavoriteService` |  |
| `reviews` | Reviews and feedback | reviews, support_tickets | orders | `ReviewService` | Only after delivery |
| `looks` | Looks | themes, home_sections | catalog | `ThemeService` | Token check, publish |
| `audit` | Audit logging | audit_logs | none | `AuditService.record()` | Same transaction as the change |
| `admin` | Administration | none | all of the above | `controllers only` | Staff endpoints, no rules of its own |
| `reports` | Reporting and analytics | none | none | `ReportService` | Read-only queries |

`payments` and `orders` need each other. The link is one way in code: `orders` calls `PaymentService`; `payments` reports back with outbox events (`payment.captured`, `payment.failed`). `tables` works the same way. `reports` reads with a read-only database user.

## Inside a module
```
orders/
  orders.controller.ts     HTTP only: validate, authorise, call, map
  staff-orders.controller.ts
  orders.service.ts        Use cases and transactions
  orders.rules.ts          Pure functions, no framework: state machine
  orders.repository.ts     Prisma only here
  dto/                     Input and output classes
  orders.events.ts         Outbox event types
  orders.module.ts
  *.spec.ts                Beside the file it tests
```

## Every module must have
- DTOs that refuse unknown fields.
- `@RequirePermission()` or `@Public()` on every route. A test fails when one is missing.
- Ownership in the query (`where: { id, userId }`), and `NOT_FOUND` for someone else's record.
- Errors from the [error list](../06-api-specification/error-codes.md), thrown as `DomainError`.
- Unit tests for rules, integration tests with real PostgreSQL.
