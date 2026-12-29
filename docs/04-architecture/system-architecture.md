# System architecture

```mermaid
flowchart LR
  subgraph Clients
    APP[Customer app, Flutter]
    TAB[Table page, Next.js]
    DSH[Dashboard, Next.js]
  end
  subgraph Server
    PX[Caddy: HTTPS, limits]
    API[NestJS API]
    WRK[NestJS worker, same code]
  end
  PG[(PostgreSQL)]
  RD[(Redis)]
  S3[(Object storage + CDN)]
  EXT[Whish, card provider, push, SMS, email]
  APP & TAB & DSH --> PX --> API
  API --> PG & RD
  WRK --> PG & RD & EXT
  API --> EXT
  APP & TAB & DSH --> S3
```

- **Modular monolith.** One codebase, two processes: `api` answers requests, `worker` runs jobs.
- **PostgreSQL is the truth.** Redis holds only things that can be lost: queues that are rebuilt from the outbox, rate limits, live positions, event fan-out.
- **Outbox.** A change and its event are saved in one transaction. The worker publishes it. So a push message can never be sent for an order that was not saved.
- **Live updates** use Server-Sent Events, Redis publish/subscribe between processes, and `Last-Event-ID` after a drop. After a long gap the client simply loads the current state.

## What happens when something is down
| Down | Effect |
|---|---|
| Redis | Ordering continues. Limits fall back to memory per process, live updates to polling every 10 s, jobs wait |
| Payment provider | Cash continues. Online is hidden after 5 failures in a minute, and tested again each minute |
| SMS | Codes by WhatsApp or email |
| Storage | Cached photos; text menu |
| Worker | Orders are accepted; messages come late. Alert after 2 minutes |
| PostgreSQL | The system stops. Restore plan in [backup and recovery](../08-infrastructure/backup-and-recovery.md) |

## What we learned from Toters
Toters is a marketplace: many shops, many riders. Its internal technology is not published, so nothing here claims to copy it. What can be seen is a customer app, separate merchant and picker apps, and live tracking. We use the same idea of **one backend with a screen per job**, but in one dashboard, because this is one restaurant.
