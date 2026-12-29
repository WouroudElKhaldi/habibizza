# Code review checklist

- [ ] Does only what the phase asks
- [ ] Contract changed first, clients generated
- [ ] Permission mark, ownership in the query, 404 for foreign records
- [ ] Input limits; unknown fields refused
- [ ] No client price used; money in minor units; rounding once
- [ ] Transaction, lock order, no provider call inside, safe to repeat
- [ ] Order status only by `transition()`; history, outbox, audit written
- [ ] No secret or personal data in code, logs, tests or addresses
- [ ] Loading, empty, error, offline, sold out
- [ ] English and Arabic, large text, screen reader names, 48-point targets
- [ ] Tokens only; motion has reduced-motion version and is disposed
- [ ] Lists limited; number of queries checked; index for new filters
- [ ] Tests fail without the change
- [ ] Migration fits the previous version
- [ ] Documents changed when behaviour changed
