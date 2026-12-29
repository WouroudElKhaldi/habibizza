# Backup and recovery

| Copy | How often | Kept | Where |
|---|---|---|---|
| Managed point-in-time recovery | Continuous | 14 days | Database provider |
| [`backup.sh`](backup.sh), encrypted | Daily 03:00 UTC | 35 daily, 12 monthly | Other account, object lock |
| Photos | Versioning on the bucket | 30 days | Storage |
| Secrets | On change | | Owner's password manager |

Goal: lose at most 5 minutes, open again within 1 hour.

## Wrong data, for example a bad change
1. Pause orders in Settings, or stop the proxy.
2. Write down the time just before the mistake.
3. Restore the managed database to a **new** instance at that time.
4. Check: number of orders, newest order, payments of today.
5. Point `DATABASE_URL` to it, restart, resume.
6. Payments made after that time: run the daily check for today by hand. It finds paid orders we no longer know.

## Server lost
1. New machine, run the setup from the [deployment guide](deployment-guide.md).
2. Same image tag, same environment files, change DNS (kept at 5 minutes).

## Database provider lost
[`restore.sh`](restore.sh) `<stamp>` into an empty database. Up to 24 hours can be missing. Then the payment check as above.

**Drill:** each quarter, restore to staging, note the minutes, fix what was slow. A backup that was never restored does not count.

While the system is down: paper tickets and cash. Print a one-page paper menu and keep it at the till.
