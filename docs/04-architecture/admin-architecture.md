# Dashboard and table page architecture

```
apps/dashboard/app/
  (auth)/sign-in, mfa, pin
  (admin)/overview, menu, looks, promotions, staff, roles, settings, money, audit
  kitchen/  waiter/  till/  desk/  rider/
apps/table/app/t/[token]/      menu, builder, basket, status, pay
packages/ui          shared React components built on tokens
packages/contracts   client generated from openapi.yaml
packages/tokens      CSS variables generated from tokens.json
```

| Topic | Rule |
|---|---|
| Data | TanStack Query. SSE events change or refresh the cache. No second copy in global state |
| Access | `GET /staff/me` returns permissions. `<Can permission="refunds.request">` hides things. **Hiding is for comfort; the server decides** |
| Sign-in | HttpOnly `__Host-` cookie, SameSite=Strict, CSRF header, TOTP. PIN only on paired devices, session 12 hours, locks after 5 minutes idle (kitchen: never) |
| Money pages | PIN sign-in is not enough for refunds, roles and settings; full sign-in within the last 15 minutes is required |
| Kitchen | Installable web app, screen stays on, sound needs one tap at start. Last list is kept to read when offline |
| Printing | Browser print for tickets first. A small local helper for silent printing is optional |
| Table page | Server-rendered menu, little script, no tracker. Guest token in `sessionStorage` and a cookie for this table only |
| Tables of data | Server-side pages, sorting, filters in the address so a view can be shared |
| Forms | One schema from the contract, checked while typing, and errors from the server shown by field |
