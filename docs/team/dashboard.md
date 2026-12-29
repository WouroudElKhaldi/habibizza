# Staff dashboard: apps/dashboard

Read `0-common.md`, then docs/03-design-system/screen-guidelines.md (Staff dashboard), docs/09-claude-code/dashboard-instructions.md, docs/04-architecture/admin-architecture.md and order-lifecycle.md.

1. Shell with person/role switcher and demo panel (Ctrl + .). `can(world, staffId, permission)` decides what is visible.
2. In this order: /kitchen, /waiter, /till (with drawer, USD + LBP cash and change), /desk, /rider.
3. Then /overview, /menu with catalogue import, /looks with live phone preview, /promotions, /staff, /roles with switches that really hide things, /settings, /tables with QR printing, /money with refunds that need two people, reports, /audit.

next.config: `transpilePackages` for all @hbz/*; rewrites `/t/:path*` and `/table-assets/:path*` to http://localhost:3002, `/app/:path*` to http://localhost:8081. One origin is what makes the windows share data.
Kitchen: night tokens, removals first and in capitals, non-halal boxed, 5-second undo. Dangerous actions name the thing and ask for a reason.

Done when: typecheck passes, every route opens without console errors, and you have looked at screenshots of kitchen, waiter, till, desk and one admin page and fixed what looked wrong.
