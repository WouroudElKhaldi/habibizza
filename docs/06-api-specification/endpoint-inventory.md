# Endpoint inventory

**196 endpoints**, base path `/v1`. Generated from the same source as [`openapi.yaml`](openapi.yaml).

**Which branch.** Lists of one working place (order desk, live events, kitchen, tables, calls, drawer, deliveries, menu stock, ingredients) take `branchId`. Without it: the only branch this person works in, otherwise 422. Payments, reports, audit and people also take `branchId`; without it they cover every branch the person works in. A branch they do not work in is 404. Everything with an id of its own (order, table, bill) already belongs to one branch.

## Authentication

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `POST /auth/register` | Create a customer account | Public |  | strict rate limit |
| `POST /auth/login` | Sign in with email or phone | Public |  | strict rate limit |
| `POST /auth/refresh` | Rotate the refresh token | Public |  | strict rate limit |
| `POST /auth/logout` | End this session | Customer |  |  |
| `POST /auth/verification-codes` | Send a verification code | Public |  | strict rate limit |
| `POST /auth/verification-codes/confirm` | Confirm a code; with `SIGN_IN` it signs in | Public |  | strict rate limit |
| `POST /auth/password-reset` | Set a new password with a reset ticket | Public |  | strict rate limit |
| `GET /auth/sessions` | List my signed-in devices | Customer |  |  |
| `DELETE /auth/sessions/{id}` | Sign out one device | Customer |  |  |

## Users

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /me` | My profile | Customer |  |  |
| `PATCH /me` | Edit my profile | Customer |  |  |
| `DELETE /me` | Delete my account, with password or code | Customer |  | strict rate limit |
| `POST /me/export` | Request a copy of my data | Customer |  | strict rate limit |
| `POST /me/devices` | Register a push token | Customer |  |  |

## Restaurant and branches

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /restaurant` | Name, currency, contact, legal links | Public |  |  |
| `GET /branches` | Branches with open or closed state | Public |  |  |
| `GET /branches/{id}/slots` | Times available for scheduling | Public |  |  |
| `GET /branches/{id}/plan` | Floor plan for guests: free and taken tables, staff rooms without a name | Public |  |  |
| `GET /theme` | Published look and home layout | Public |  |  |

## Menu

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /menu` | Whole menu for a branch, cacheable with ETag | Public |  |  |
| `POST /menu/price` | Price, halal and allergens of one choice | Public |  |  |
| `GET /categories` | Active categories | Public |  |  |
| `GET /products` | Search and filter products | Public |  |  |
| `GET /products/{slug}` | Product with sizes, options and art layers | Public |  |  |
| `GET /home` | Home sections with resolved products | Public |  |  |
| `GET /me/recommendations` | Reorder and recommendations | Customer |  |  |

## Cart

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `POST /carts` | Create or return my active cart | Anybody |  |  |
| `GET /carts/current` | Current cart with a fresh price quote | Customer or guest |  |  |
| `POST /carts/current/items` | Add an item | Customer or guest |  | needs Idempotency-Key |
| `PATCH /carts/current/items/{id}` | Change quantity or choices | Customer or guest |  |  |
| `DELETE /carts/current/items/{id}` | Remove an item | Customer or guest |  |  |
| `PUT /carts/current/coupon` | Apply a code | Customer or guest |  | strict rate limit |
| `DELETE /carts/current/coupon` | Remove the code | Customer or guest |  |  |
| `PATCH /carts/current` | Set branch, delivery or pickup, tip | Customer or guest |  |  |
| `POST /carts/merge` | Merge my guest cart after sign-in | Customer |  | needs Idempotency-Key |

## Addresses and delivery

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /me/addresses` | Saved addresses | Customer |  |  |
| `POST /me/addresses` | Add an address | Customer |  |  |
| `PATCH /me/addresses/{id}` | Edit an address | Customer |  |  |
| `DELETE /me/addresses/{id}` | Remove an address | Customer |  |  |
| `POST /delivery/quote` | Check a location and get fee and time | Public |  |  |

## Orders

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `POST /orders` | Place an order from my cart | Customer or guest |  | needs Idempotency-Key, strict rate limit |
| `GET /orders` | My orders | Customer |  |  |
| `GET /orders/{id}` | Order details and timeline | Customer or guest |  |  |
| `GET /orders/{id}/events` | Live updates (Server-Sent Events) | Customer or guest |  |  |
| `POST /orders/{id}/cancel` | Cancel before the kitchen starts | Customer or guest |  | needs Idempotency-Key |
| `POST /orders/{id}/reorder` | Copy a past order into my cart | Customer |  | needs Idempotency-Key |
| `POST /orders/{id}/payments` | Retry a failed online payment | Customer or guest |  | needs Idempotency-Key, strict rate limit |
| `GET /orders/{id}/receipt` | Receipt | Customer or guest |  |  |

## Payments

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /payments/{id}` | Payment status, re-checked with the provider when pending | Customer or guest |  |  |
| `GET /payments/callback/{provider}` | Provider calls or browser returns here. Never trusted, only triggers a check | Public |  |  |
| `POST /payments/webhook/{provider}` | Signed provider webhook | Public |  |  |

## Table ordering

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /tables/{qrToken}` | What a scanned code belongs to, without names | Public |  |  |
| `POST /tables/{qrToken}/join` | Scan a table QR code and join | Public |  | strict rate limit |
| `POST /branches/{id}/tables/{tableId}/join` | Join a table chosen on the floor plan | Public |  | strict rate limit; first round always waits for the waiter |
| `GET /table-session` | Everyone, shared basket, rounds and bill | Table guest |  |  |
| `GET /table-session/events` | Live updates for the table (Server-Sent Events) | Table guest |  |  |
| `POST /table-session/items` | Add an item to the shared basket under my name | Table guest |  | needs Idempotency-Key |
| `PATCH /table-session/items/{id}` | Change my item | Table guest |  |  |
| `DELETE /table-session/items/{id}` | Remove my item | Table guest |  |  |
| `POST /table-session/rounds` | Send the whole basket to the kitchen as one table order | Table guest |  | needs Idempotency-Key |
| `POST /table-session/requests` | Call the waiter or ask for the bill | Table guest |  | strict rate limit |
| `GET /table-session/bill` | Bill, who had what, paid and left | Table guest |  |  |
| `POST /table-session/shares` | Choose what I pay: everything, my items, equal part or an amount | Table guest |  | needs Idempotency-Key |
| `DELETE /table-session/shares/{id}` | Give up an unpaid share | Table guest |  |  |
| `POST /table-session/shares/{id}/pay` | Pay by Whish or card, or ask for cash | Table guest |  | needs Idempotency-Key, strict rate limit |

## Favorites, reviews, support, notifications

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /me/favorites` | Favourites | Customer |  |  |
| `PUT /me/favorites/{productId}` | Add a favourite | Customer |  |  |
| `DELETE /me/favorites/{productId}` | Remove a favourite | Customer |  |  |
| `POST /orders/{id}/reviews` | Rate a product from a delivered order | Customer |  |  |
| `GET /products/{slug}/reviews` | Published reviews | Public |  |  |
| `GET /me/notifications` | Inbox | Customer |  |  |
| `POST /me/notifications/read` | Mark as read | Customer |  |  |
| `POST /support/tickets` | Send a complaint or question | Customer or guest |  | strict rate limit |

## Staff access

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `POST /staff/auth/login` | Staff sign-in, step 1 | Public |  | strict rate limit |
| `POST /staff/auth/mfa` | Staff sign-in, step 2 | Public |  | strict rate limit |
| `POST /staff/auth/pin` | PIN sign-in on a paired restaurant device | Paired device |  | strict rate limit |
| `GET /staff/auth/people` | Names to choose from before the PIN | Paired device |  |  |
| `POST /staff/auth/logout` | End this staff session | Staff |  |  |
| `PUT /staff/me/pin` | Set my own PIN, after a full sign-in | Staff |  |  |
| `GET /staff/auth/session` | Who is signed in here, or nobody | Public |  |  |
| `GET /staff/me` | Who I am, my permissions and my screen | Staff |  |  |
| `POST /staff/devices` | Pair a till, waiter phone or kitchen screen | Staff | `devices.manage` |  |
| `GET /staff/devices` | Paired devices | Staff | `devices.manage` |  |
| `DELETE /staff/devices/{id}` | Unpair a device | Staff | `devices.manage` |  |
| `POST /staff/shifts/clock-in` | Start my shift | Staff | `shifts.own` |  |
| `POST /staff/shifts/clock-out` | End my shift | Staff | `shifts.own` |  |

## Order desk

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /staff/orders` | Orders with filters | Staff | `orders.read` |  |
| `GET /staff/orders/events` | Live order feed (Server-Sent Events) | Staff | `orders.read` |  |
| `GET /staff/orders/{id}` | Full order with history | Staff | `orders.read` |  |
| `POST /staff/orders` | Create an order at the till or for a table | Staff | `orders.create` | needs Idempotency-Key |
| `POST /staff/orders/{id}/accept` | Accept | Staff | `orders.accept` | needs Idempotency-Key |
| `POST /staff/orders/{id}/reject` | Reject and refund if paid | Staff | `orders.accept` | needs Idempotency-Key |
| `POST /staff/orders/{id}/status` | Move to the next status | Staff | `orders.progress` | needs Idempotency-Key |
| `POST /staff/orders/{id}/cancel` | Cancel after acceptance | Staff | `orders.cancel` | needs Idempotency-Key |
| `POST /staff/orders/{id}/adjustments` | Void, comp or discount | Staff | `orders.adjust` | needs Idempotency-Key |

## Kitchen

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /staff/kitchen/queue` | Tickets for my station | Staff | `kitchen.read` |  |
| `POST /staff/kitchen/items/{id}/stage` | Move a dish: oven, slice, pack, ready | Staff | `kitchen.progress` | needs Idempotency-Key |
| `PATCH /staff/ingredients/{id}/availability` | Mark an ingredient as finished or back | Staff | `menu.availability` |  |
| `PATCH /staff/products/{id}/availability` | Mark a product as finished or back | Staff | `menu.availability` |  |

## Waiter and tables

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /staff/tables` | Tables with live state | Staff | `tables.read` |  |
| `GET /staff/branches/{id}/plan` | Whole floor plan with its version | Staff | `tables.read` |  |
| `PUT /staff/branches/{id}/plan` | Save the whole floor plan | Staff | `tables.manage` | `VERSION_CONFLICT` when someone saved first |
| `POST /staff/tables` | Add a table | Staff | `tables.manage` |  |
| `PATCH /staff/tables/{id}` | Edit a table | Staff | `tables.manage` |  |
| `POST /staff/tables/{id}/qr` | Replace the QR code | Staff | `tables.manage` |  |
| `POST /staff/tables/{id}/session` | Open a table for guests | Staff | `tables.serve` | needs Idempotency-Key |
| `GET /staff/table-sessions` | All open parties of a branch, the longest there first | Staff | `tables.serve` or `payments.take` | with `closedSince` also those closed since then |
| `GET /staff/table-sessions/{id}` | The party at a table: guests, basket, rounds, bill | Staff | `tables.serve` or `payments.take` |  |
| `POST /staff/table-sessions/{id}/guests` | Add a guest without a phone | Staff | `tables.serve` or `payments.take` | needs Idempotency-Key |
| `POST /staff/table-sessions/{id}/approve` | Approve the party | Staff | `tables.serve` | needs Idempotency-Key |
| `POST /staff/table-sessions/{id}/move` | Move to another table | Staff | `tables.serve` | needs Idempotency-Key |
| `POST /staff/table-sessions/{id}/close` | Close when paid | Staff | `tables.serve` or `payments.take` | needs Idempotency-Key |
| `GET /staff/service-requests` | Open calls | Staff | `tables.serve` |  |
| `POST /staff/service-requests/{id}/done` | Mark a call as handled | Staff | `tables.serve` |  |
| `POST /staff/order-items/{id}/served` | Mark a dish as served | Staff | `tables.serve` | needs Idempotency-Key |

## Cashier

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `POST /staff/cash-shifts` | Open the drawer | Staff | `cash.shift` | needs Idempotency-Key |
| `GET /staff/cash-shifts` | Drawers with their differences | Staff | `audit.read` |  |
| `GET /staff/cash-shifts/current` | My open drawer, or none | Staff | `cash.shift` |  |
| `POST /staff/cash-shifts/current/movements` | Cash in or out | Staff | `cash.shift` | needs Idempotency-Key |
| `POST /staff/cash-shifts/current/close` | Count and close | Staff | `cash.shift` | needs Idempotency-Key |
| `POST /staff/cash-shifts/{id}/close` | Count and close the drawer that somebody else forgot | Staff | `refunds.approve` | needs Idempotency-Key |
| `GET /staff/table-sessions/{id}/bill` | Table bill | Staff | `payments.take` |  |
| `POST /staff/table-sessions/{id}/shares` | Split a bill for guests | Staff | `payments.take` | needs Idempotency-Key |
| `DELETE /staff/table-sessions/{id}/shares/{shareId}` | Give up an unpaid share, so that its dishes are free again | Staff | `payments.take` |  |
| `POST /staff/payments/cash` | Take cash for an order or a share | Staff | `payments.take` | needs Idempotency-Key |
| `POST /staff/payments/qr` | Take money that is on the restaurant's own Whish account | Staff | `payments.take` | needs Idempotency-Key |
| `POST /staff/payments/{id}/confirm` | Money for our own Whish QR code arrived | Staff | `payments.take` | needs Idempotency-Key |

## Riders

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /staff/riders` | Who can take a delivery | Staff | `deliveries.assign` |  |
| `GET /staff/deliveries/events` | Live updates of deliveries. A rider hears only about their own | Staff | `deliveries.read` |  |
| `GET /staff/deliveries` | Deliveries: mine or all | Staff | `deliveries.read` |  |
| `POST /staff/deliveries/{id}/assign` | Give a delivery to a rider | Staff | `deliveries.assign` | needs Idempotency-Key |
| `POST /staff/deliveries/{id}/status` | Picked up, arrived, delivered, failed | Staff | `deliveries.progress` | needs Idempotency-Key |
| `POST /staff/deliveries/location` | Send my position | Staff | `deliveries.progress` |  |

## Menu management

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /staff/products` | All products, active or not | Staff | `menu.read` |  |
| `POST /staff/products` | Create a pizza or product | Staff | `menu.manage` |  |
| `PATCH /staff/products/{id}` | Edit a product | Staff | `menu.manage` |  |
| `DELETE /staff/products/{id}` | Archive a product | Staff | `menu.manage` |  |
| `POST /staff/products/{id}/restore` | Bring back an archived product, switched off | Staff | `menu.manage` |  |
| `PUT /staff/products/{id}/variants` | Set sizes and prices | Staff | `menu.price` |  |
| `PUT /staff/products/{id}/groups` | Attach option groups with limits | Staff | `menu.manage` |  |
| `GET /staff/categories` | Categories, hidden ones too | Staff | `menu.read` |  |
| `POST /staff/categories` | Create a category | Staff | `menu.manage` |  |
| `PATCH /staff/categories/{id}` | Edit a category | Staff | `menu.manage` |  |
| `GET /staff/option-groups` | Option groups | Staff | `menu.read` |  |
| `POST /staff/option-groups` | Create a group with options | Staff | `menu.manage` |  |
| `PATCH /staff/option-groups/{id}` | Edit a group | Staff | `menu.manage` |  |
| `GET /staff/ingredients` | Ingredient library | Staff | `menu.read` |  |
| `POST /staff/catalogue/import` | Import chosen catalogue pizzas, switched off | Staff | `menu.manage` | needs Idempotency-Key |
| `POST /staff/media` | Get an upload link for a photo or art layer | Staff | `media.upload` |  |

## Promotions

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /staff/promotions` | Promotions | Staff | `promotions.manage` |  |
| `POST /staff/promotions` | Create a promotion | Staff | `promotions.manage` |  |
| `PATCH /staff/promotions/{id}` | Edit a promotion | Staff | `promotions.manage` |  |
| `GET /staff/promotions/{id}/coupons` | Codes of an offer | Staff | `promotions.manage` |  |
| `POST /staff/promotions/{id}/coupons` | Create codes | Staff | `promotions.manage` |  |
| `PATCH /staff/promotions/{id}/coupons/{code}` | Switch a code off or change its limit | Staff | `promotions.manage` |  |

## Looks and settings

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /staff/themes` | Themes | Staff | `looks.manage` |  |
| `POST /staff/themes` | Create a draft look | Staff | `looks.manage` |  |
| `PATCH /staff/themes/{id}` | Edit a draft | Staff | `looks.manage` |  |
| `POST /staff/themes/{id}/publish` | Publish a look | Staff | `looks.publish` | needs Idempotency-Key |
| `GET /staff/home-sections` | Sections of the home page, hidden ones too | Staff | `looks.manage` |  |
| `PUT /staff/home-sections` | Arrange the home screen | Staff | `looks.manage` |  |
| `GET /staff/settings` | Settings | Staff | `settings.manage` |  |
| `PUT /staff/settings/{key}` | Change a setting | Staff | `settings.manage` |  |
| `GET /staff/charges` | Tax and service | Staff | `settings.manage` |  |
| `PUT /staff/charges` | Change tax and service | Staff | `settings.manage` |  |
| `GET /staff/branches` | Branches I may work in, hidden ones too | Staff |  |  |
| `POST /staff/branches` | Add a branch. It starts hidden | Staff | `branches.manage` |  |
| `PUT /staff/branches/{id}` | Edit branch details, pause orders | Staff | `branches.manage` |  |
| `PUT /staff/branches/{id}/hours` | Opening hours and holidays | Staff | `branches.manage` |  |
| `GET /staff/branches/{id}/zones` | Drawn delivery areas | Staff | `branches.manage` |  |
| `PUT /staff/branches/{id}/zones` | Delivery zones and fees | Staff | `branches.manage` |  |
| `POST /staff/exchange-rates` | Set the cash exchange rate | Staff | `settings.manage` |  |

## People and permissions

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /staff/people` | Staff list | Staff | `staff.manage` |  |
| `POST /staff/people` | Invite a staff member | Staff | `staff.manage` |  |
| `PATCH /staff/people/{id}` | Edit, suspend or reset PIN | Staff | `staff.manage` |  |
| `PUT /staff/people/{id}/access` | Set roles and personal exceptions | Staff | `roles.manage` |  |
| `GET /staff/roles` | Roles | Staff | `roles.manage` |  |
| `POST /staff/roles` | Create a role | Staff | `roles.manage` |  |
| `PATCH /staff/roles/{id}` | Edit a role | Staff | `roles.manage` |  |
| `DELETE /staff/roles/{id}` | Delete an unused role | Staff | `roles.manage` |  |
| `GET /staff/permissions` | Every permission with its explanation | Staff | `roles.manage` |  |
| `GET /staff/customers` | Customers | Staff | `customers.read` |  |

## Money and oversight

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /staff/payments` | Payments | Staff | `payments.read` |  |
| `POST /staff/payments/{id}/refunds` | Request a refund | Staff | `refunds.request` | needs Idempotency-Key |
| `GET /staff/refunds` | Refunds, open and done | Staff | `refunds.request` |  |
| `POST /staff/refunds/{id}/approve` | Approve a refund | Staff | `refunds.approve` | needs Idempotency-Key |
| `POST /staff/refunds/{id}/deny` | Deny a refund | Staff | `refunds.approve` | needs Idempotency-Key |
| `POST /staff/refunds/{id}/done` | The money was sent back by hand | Staff | `refunds.approve` | needs Idempotency-Key |
| `POST /staff/payments/{id}/sent-back` | A wrong amount was sent back by hand | Staff | `refunds.approve` | needs Idempotency-Key |
| `GET /staff/reports/{report}` | Sales, products, hours, staff, payments | Staff | `reports.read` |  |
| `GET /staff/audit-logs` | Who did what | Staff | `audit.read` |  |
| `GET /staff/reviews` | Reviews, the ones that wait first | Staff | `support.manage` |  |
| `PATCH /staff/reviews/{id}` | Publish or hide a review | Staff | `support.manage` |  |
| `GET /staff/tickets` | Complaints | Staff | `support.manage` |  |
| `PATCH /staff/tickets/{id}` | Answer or close | Staff | `support.manage` |  |

## System

| Method and path | What it does | Who | Permission | Notes |
|---|---|---|---|---|
| `GET /health/live` | Process is running | Public |  |  |
| `GET /health/ready` | Database and Redis answer | Public |  |  |
