# User roles

| Role | Opens on | In one line |
|---|---|---|
| Owner | ADMIN | Everything, always. Exactly one, and nobody can change it |
| Manager | ADMIN | Runs the restaurant day to day |
| Cashier | CASHIER | Till, payments, pickup |
| Waiter | WAITER | Tables |
| Chef | KITCHEN | Kitchen and what is available |
| Order desk | ORDER_BOARD | Online orders and riders |
| Rider | RIDER | Own deliveries |
| Marketing | ADMIN | Looks and promotions |

Customers, guests and table guests have no staff role.

**Roles are only a starting point.** The owner can rename them, change every permission, make new roles ("Weekend cashier"), limit a role to one branch, and give or take a single permission for one person, with an end date. Default permissions are in the [authorisation matrix](../04-architecture/authorization-matrix.md).

Rules that cannot be switched off:
1. You cannot give a permission that you do not have.
2. There is one owner, with every permission, always. Nobody else can change the owner's role, permissions, name or sign-in email, and the owner cannot lose the access by accident. The owner can change everyone else. Handing the business to a new owner is a separate step, decided with the backend.
3. Someone who works in some branches only sees and changes nothing of the others, and cannot change what counts for all: menu, prices, offers, looks, roles, tax and payments.
4. The person who requests a refund cannot approve it.
5. A personal "deny" beats every "allow", except for the owner.
6. A change works within 5 seconds, without signing in again.
