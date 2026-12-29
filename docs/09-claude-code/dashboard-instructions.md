# Dashboard and table page instructions

Read: [dashboard architecture](../04-architecture/admin-architecture.md), [screen guidelines](../03-design-system/screen-guidelines.md#staff-dashboard).

1. Shell first: sign-in, two-step, `GET /staff/me`, menu built from permissions, `<Can>`.
2. Build screens in this order: kitchen, waiter, till, order desk, rider, then management. The restaurant cannot work without the first ones.
3. Kitchen, waiter and till: at least 64 high buttons, no hover, no small text, works with one thumb or a wet finger.
4. Live lists update rows in place. Never jump while someone is about to tap: new tickets go to the end of their column.
5. Everything dangerous names the thing and result: "Void Margherita, $14.00, table 7". Reason needed.
6. Role editor: grouped switches, plain explanation for each, summary of changes before saving, who is affected.
7. Looks: preview in a phone frame with the real table page in draft mode. Publish and back are separate buttons.
8. Table page: works without JavaScript for reading the menu. Under 250 KB of script. Test on an old Android phone.
9. No raw HTML from data. No `localStorage` for tokens.
