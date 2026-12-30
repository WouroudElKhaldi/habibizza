# Authorisation matrix

Generated from the API contract, so every permission here is really checked somewhere.

## Default roles

| Permission | Owner | Manager | Cashier | Waiter | Chef | Order desk | Rider | Marketing |
|---|---|---|---|---|---|---|---|---|
| `devices.manage` | ● | ● |  |  |  |  |  |  |
| `shifts.own` | ● | ● | ● | ● | ● | ● | ● |  |
| `orders.read` | ● | ● | ● | ● | ● | ● |  |  |
| `orders.create` | ● | ● | ● | ● |  | ● |  |  |
| `orders.accept` | ● | ● | ● |  |  | ● |  |  |
| `orders.progress` | ● | ● | ● |  |  | ● |  |  |
| `orders.cancel` | ● | ● |  |  |  | ● |  |  |
| `orders.adjust` | ● | ● |  |  |  |  |  |  |
| `kitchen.read` | ● | ● |  |  | ● |  |  |  |
| `kitchen.progress` | ● | ● |  |  | ● |  |  |  |
| `menu.availability` | ● | ● |  |  | ● | ● |  |  |
| `tables.read` | ● | ● | ● | ● |  |  |  |  |
| `tables.manage` | ● | ● |  |  |  |  |  |  |
| `tables.serve` | ● | ● |  | ● |  |  |  |  |
| `cash.shift` | ● | ● | ● |  |  |  |  |  |
| `payments.take` | ● | ● | ● | ● |  |  |  |  |
| `deliveries.read` | ● | ● |  |  |  | ● | ● |  |
| `deliveries.assign` | ● | ● |  |  |  | ● |  |  |
| `deliveries.progress` | ● | ● |  |  |  |  | ● |  |
| `menu.read` | ● | ● | ● | ● | ● | ● |  | ● |
| `menu.manage` | ● | ● |  |  | ● |  |  |  |
| `menu.price` | ● | ● |  |  |  |  |  |  |
| `media.upload` | ● | ● |  |  | ● |  |  | ● |
| `promotions.manage` | ● | ● |  |  |  |  |  | ● |
| `looks.manage` | ● | ● |  |  |  |  |  | ● |
| `looks.publish` | ● | ● |  |  |  |  |  | ● |
| `settings.manage` | ● |  |  |  |  |  |  |  |
| `branches.manage` | ● | ● |  |  |  |  |  |  |
| `staff.manage` | ● | ● |  |  |  |  |  |  |
| `roles.manage` | ● |  |  |  |  |  |  |  |
| `customers.read` | ● | ● | ● |  |  | ● |  |  |
| `payments.read` | ● | ● | ● |  |  |  |  |  |
| `refunds.request` | ● | ● | ● |  |  | ● |  |  |
| `refunds.approve` | ● | ● |  |  |  |  |  |  |
| `reports.read` | ● | ● |  |  |  |  |  | ● |
| `audit.read` | ● | ● |  |  |  |  |  |  |
| `support.manage` | ● | ● |  |  |  | ● |  |  |

## How a decision is made
1. Signed in, account active, session not ended?
2. A personal DENY that has not expired: **no**.
3. A personal ALLOW or a role with the permission: go on. Otherwise **no**.
4. Role limited to a branch: does the record belong to it? If not, `NOT_FOUND`.
5. Special rule (two people for refunds, own deliveries for riders, own drawer for cashiers).

## People without a staff role
| Who | May |
|---|---|
| Public | Menu, theme, delivery quote, sign-in, join a table |
| Guest | Own cart by token, own order by tracking token |
| Customer | Only records with their own `user_id` |
| Table guest | Read their own table session; change only own items; pay any uncovered part |

A customer token never works on `/staff`, and a staff cookie never works on customer endpoints.

## What each permission opens
- `devices.manage`: `POST /staff/devices`, `GET /staff/devices`, `DELETE /staff/devices/{id}`
- `shifts.own`: `POST /staff/shifts/clock-in`, `POST /staff/shifts/clock-out`
- `orders.read`: `GET /staff/orders`, `GET /staff/orders/events`, `GET /staff/orders/{id}`
- `orders.create`: `POST /staff/orders`
- `orders.accept`: `POST /staff/orders/{id}/accept`, `POST /staff/orders/{id}/reject`
- `orders.progress`: `POST /staff/orders/{id}/status`
- `orders.cancel`: `POST /staff/orders/{id}/cancel`
- `orders.adjust`: `POST /staff/orders/{id}/adjustments`
- `kitchen.read`: `GET /staff/kitchen/queue`
- `kitchen.progress`: `POST /staff/kitchen/items/{id}/stage`
- `menu.availability`: `PATCH /staff/ingredients/{id}/availability`, `PATCH /staff/products/{id}/availability`
- `tables.read`: `GET /staff/tables`, `GET /staff/branches/{id}/plan`
- `tables.manage`: `PUT /staff/branches/{id}/plan`, `POST /staff/tables`, `PATCH /staff/tables/{id}`, `POST /staff/tables/{id}/qr`
- `tables.serve`: `POST /staff/tables/{id}/session`, `GET /staff/table-sessions` (also with `payments.take`), `GET /staff/table-sessions/{id}` (also with `payments.take`), `POST /staff/table-sessions/{id}/guests` (also with `payments.take`), `POST /staff/table-sessions/{id}/approve`, `POST /staff/table-sessions/{id}/move`, `POST /staff/table-sessions/{id}/close` (also with `payments.take`), `GET /staff/service-requests`, `POST /staff/service-requests/{id}/done`, `POST /staff/order-items/{id}/served`
- `cash.shift`: `POST /staff/cash-shifts`, `GET /staff/cash-shifts/current`, `POST /staff/cash-shifts/current/movements`, `POST /staff/cash-shifts/current/close`
- `payments.take`: `GET /staff/table-sessions/{id}/bill`, `POST /staff/table-sessions/{id}/shares`, `DELETE /staff/table-sessions/{id}/shares/{shareId}`, `POST /staff/payments/cash`, `POST /staff/payments/qr`, `POST /staff/payments/{id}/confirm`
- `deliveries.read`: `GET /staff/deliveries`, `GET /staff/deliveries/events`
- `deliveries.assign`: `GET /staff/riders`, `POST /staff/deliveries/{id}/assign`
- `deliveries.progress`: `POST /staff/deliveries/{id}/status`, `POST /staff/deliveries/location`
- `menu.read`: `GET /staff/products`, `GET /staff/option-groups`, `GET /staff/ingredients`, `GET /staff/categories`
- `menu.manage`: `POST /staff/products`, `PATCH /staff/products/{id}`, `DELETE /staff/products/{id}`, `POST /staff/products/{id}/restore`, `PUT /staff/products/{id}/groups`, `POST /staff/categories`, `PATCH /staff/categories/{id}`, `POST /staff/option-groups`, `PATCH /staff/option-groups/{id}`, `POST /staff/catalogue/import`
- `menu.price`: `PUT /staff/products/{id}/variants`
- `media.upload`: `POST /staff/media`
- `promotions.manage`: `GET /staff/promotions`, `POST /staff/promotions`, `PATCH /staff/promotions/{id}`, `POST /staff/promotions/{id}/coupons`, `GET /staff/promotions/{id}/coupons`, `PATCH /staff/promotions/{id}/coupons/{code}`
- `looks.manage`: `GET /staff/themes`, `POST /staff/themes`, `PATCH /staff/themes/{id}`, `PUT /staff/home-sections`, `GET /staff/home-sections`
- `looks.publish`: `POST /staff/themes/{id}/publish`
- `settings.manage`: `GET /staff/settings`, `PUT /staff/settings/{key}`, `GET /staff/charges`, `PUT /staff/charges`, `POST /staff/exchange-rates`
- `branches.manage`: `POST /staff/branches`, `PUT /staff/branches/{id}`, `PUT /staff/branches/{id}/hours`, `PUT /staff/branches/{id}/zones`, `GET /staff/branches/{id}/zones`
- `staff.manage`: `GET /staff/people`, `POST /staff/people`, `PATCH /staff/people/{id}`
- `roles.manage`: `PUT /staff/people/{id}/access`, `GET /staff/roles`, `POST /staff/roles`, `PATCH /staff/roles/{id}`, `DELETE /staff/roles/{id}`, `GET /staff/permissions`
- `customers.read`: `GET /staff/customers`
- `payments.read`: `GET /staff/payments`
- `refunds.request`: `POST /staff/payments/{id}/refunds`, `GET /staff/refunds`
- `refunds.approve`: `POST /staff/refunds/{id}/approve`, `POST /staff/refunds/{id}/deny`, `POST /staff/refunds/{id}/done`, `POST /staff/payments/{id}/sent-back`, `POST /staff/cash-shifts/{id}/close` (not the own drawer)
- `reports.read`: `GET /staff/reports/{report}`
- `audit.read`: `GET /staff/audit-logs`, `GET /staff/cash-shifts`
- `support.manage`: `GET /staff/reviews`, `PATCH /staff/reviews/{id}`, `GET /staff/tickets`, `PATCH /staff/tickets/{id}`
