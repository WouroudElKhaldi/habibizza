import { Controller, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import { Prisma } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { wrong } from '../../text.ts'
import { branchFilter } from '../access/access.ts'
import { dayIn } from '../branches/branches.rules.ts'

type Cell = string | number | null
type Span = { from: Date; to: Date; timezone: string; branches: string[] | undefined }
const DAY = 86_400_000, MOST_DAYS = 366, sql = Prisma.sql
/** Whole numbers arrive as bigint. */
const plain = (v: unknown): Cell => (typeof v === 'bigint' ? Number(v) : (v as Cell))
const inBranches = (column: Prisma.Sql, branches: string[] | undefined) => (branches ? sql`AND ${column} = ANY(${branches}::uuid[])` : Prisma.empty)

/** Money that came in, at the time it came. A refund counts on the day of its payment: it takes from the sale first, then from the tip. */
const paid = ({ from, to, timezone, branches }: Span) => sql`
  SELECT method, by_user, at, whole - LEAST(back, whole) AS sales, tip - GREATEST(back - whole, 0) AS tips, back AS refunded FROM (
    SELECT p.method::text AS method, p.collected_by_user_id AS by_user, p.captured_at AT TIME ZONE ${timezone} AS at, p.refunded_minor AS back,
      COALESCE(o.tip_minor, s.tip_minor, 0) AS tip, p.amount_minor - COALESCE(o.tip_minor, s.tip_minor, 0) AS whole
    FROM payments p LEFT JOIN orders o ON o.id = p.order_id LEFT JOIN bill_shares s ON s.id = p.bill_share_id LEFT JOIN table_sessions ts ON ts.id = s.session_id LEFT JOIN dining_tables t ON t.id = ts.table_id
    WHERE p.status IN ('CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED') AND p.captured_at >= ${from} AND p.captured_at < ${to} ${inBranches(sql`COALESCE(o.branch_id, t.branch_id)`, branches)}
  ) money`
/** Orders that did not come to nothing, at the time they were placed, with what is really owed after corrections. */
const placed = ({ from, to, timezone, branches }: Span) => sql`
  SELECT o.id, GREATEST(o.total_minor - COALESCE((SELECT sum(a.amount_minor) FROM order_adjustments a WHERE a.order_id = o.id), 0), 0) AS total, o.created_at, o.scheduled_for, o.created_at AT TIME ZONE ${timezone} AS at FROM orders o
  WHERE o.status NOT IN ('CANCELLED', 'REJECTED', 'PAYMENT_FAILED') AND o.created_at >= ${from} AND o.created_at < ${to} ${inBranches(sql`o.branch_id`, branches)}`

/** The columns, and how the rows are read. All money in minor units; days and hours as on the clock of the branch. */
const reports: Record<string, { columns: string[]; rows: (s: Span) => Prisma.Sql }> = {
  // Every day has a row, also one without sales. An order for later says nothing about how fast the kitchen is.
  sales: {
    columns: ['date', 'salesMinor', 'tipsMinor', 'refundedMinor', 'orders', 'averageMinor', 'minutesToReady'],
    rows: (s) => sql`
      WITH money AS (${paid(s)}), placed AS (${placed(s)}),
        days AS (SELECT d::date AS day FROM generate_series(${dayIn(s.timezone, s.from)}::date, ${dayIn(s.timezone, new Date(s.to.getTime() - 1))}::date, interval '1 day') d),
        m AS (SELECT at::date AS day, sum(sales) AS sales, sum(tips) AS tips, sum(refunded) AS refunded FROM money GROUP BY 1),
        o AS (SELECT p.at::date AS day, count(*) AS orders, round(avg(p.total)) AS average, round(avg(extract(epoch FROM r.ready - p.created_at)) FILTER (WHERE p.scheduled_for IS NULL) / 60) AS minutes
          FROM placed p LEFT JOIN LATERAL (SELECT min(h.created_at) AS ready FROM order_status_history h WHERE h.order_id = p.id AND h.to_status = 'READY') r ON true GROUP BY 1)
      SELECT to_char(day, 'YYYY-MM-DD') AS date, COALESCE(sales, 0)::bigint AS "salesMinor", COALESCE(tips, 0)::bigint AS "tipsMinor", COALESCE(refunded, 0)::bigint AS "refundedMinor",
        COALESCE(orders, 0)::bigint AS orders, COALESCE(average, 0)::bigint AS "averageMinor", minutes::bigint AS "minutesToReady"
      FROM days LEFT JOIN m USING (day) LEFT JOIN o USING (day) ORDER BY day`,
  },
  payments: {
    columns: ['method', 'count', 'salesMinor', 'tipsMinor', 'refundedMinor'],
    rows: (s) => sql`SELECT method, count(*) AS count, sum(sales)::bigint AS "salesMinor", sum(tips)::bigint AS "tipsMinor", sum(refunded)::bigint AS "refundedMinor" FROM (${paid(s)}) p GROUP BY method ORDER BY 3 DESC, 1`,
  },
  // Before discounts, without dishes that were taken off the bill. A gift was sold for nothing. Half and half counts as a dish of its own, with the name it had last.
  products: {
    columns: ['productId', 'name', 'nameAr', 'sold', 'minor'],
    rows: (s) => sql`
      SELECT "productId", (array_agg(name ORDER BY at DESC, id))[1] AS name, (array_agg(name_ar ORDER BY at DESC, id))[1] AS "nameAr", sum(quantity)::bigint AS sold, sum(line_total_minor)::bigint AS minor FROM (
        SELECT i.id, p.at, i.product_id::text AS "productId", COALESCE(i.product_id::text, i.product_name) AS first, COALESCE(i.other_half_product_id::text, i.other_half_product_name) AS second, i.quantity,
          CASE WHEN EXISTS (SELECT 1 FROM order_adjustments a WHERE a.order_item_id = i.id AND a.type = 'COMP') THEN 0 ELSE i.line_total_minor END AS line_total_minor,
          i.product_name || COALESCE(' + ' || i.other_half_product_name, '') AS name,
          CASE WHEN i.other_half_product_name IS NULL THEN i.product_name_ar ELSE i.product_name_ar || ' + ' || i.other_half_product_name_ar END AS name_ar
        FROM (${placed(s)}) p JOIN order_items i ON i.order_id = p.id WHERE NOT EXISTS (SELECT 1 FROM order_adjustments a WHERE a.order_item_id = i.id AND a.type = 'VOID')
      ) lines GROUP BY "productId", first, second ORDER BY sold DESC, minor DESC, name`,
  },
  hours: {
    columns: ['hour', 'orders', 'salesMinor'],
    rows: (s) => sql`
      WITH money AS (${paid(s)}), placed AS (${placed(s)}), m AS (SELECT extract(hour FROM at)::int AS hour, sum(sales) AS sales FROM money GROUP BY 1), o AS (SELECT extract(hour FROM at)::int AS hour, count(*) AS orders FROM placed GROUP BY 1)
      SELECT hour, COALESCE(orders, 0)::bigint AS orders, COALESCE(sales, 0)::bigint AS "salesMinor" FROM generate_series(0, 23) hour LEFT JOIN m USING (hour) LEFT JOIN o USING (hour) ORDER BY hour`,
  },
  // Who took payments by hand. Paid online means nobody did.
  staff: {
    columns: ['userId', 'name', 'payments', 'salesMinor', 'tipsMinor'],
    rows: (s) => sql`
      SELECT p.by_user::text AS "userId", COALESCE(u.full_name, '') AS name, count(*) AS payments, sum(p.sales)::bigint AS "salesMinor", sum(p.tips)::bigint AS "tipsMinor"
      FROM (${paid(s)}) p JOIN users u ON u.id = p.by_user GROUP BY 1, 2 ORDER BY 4 DESC, 2, 1`,
  },
}

/** What was sold, when and by whom. Only reads. */
export class Reports {
  private readonly db: Database
  constructor(db: Database) { this.db = db }

  /** Without a time: the last 7 days with today. */
  async read({ params, query }: Input) {
    const report = params['report'] ?? '', { branchId, from, to } = query as { branchId?: string; from?: string; to?: string }, branches = branchFilter('reports.read', branchId), kind = reports[report]
    if (!kind) throw wrong('report', 'unknown')
    const [home, first] = await Promise.all([this.db.q.restaurant.findFirstOrThrow({ select: { currency: true } }), this.db.q.branch.findFirst({ where: branches ? { id: { in: branches } } : {}, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { timezone: true } })])
    const timezone = first?.timezone ?? 'UTC', end = to ? new Date(to) : new Date(), start = from ? new Date(from) : await this.midnight(timezone, new Date(end.getTime() - 1), 6)
    if (start >= end || end.getTime() - start.getTime() > MOST_DAYS * DAY) throw wrong('from', 'range')
    const rows = await this.db.q.$queryRaw<Record<string, unknown>[]>(kind.rows({ from: start, to: end, timezone, branches }))
    return { report, currency: home.currency, columns: kind.columns, rows: rows.map((r) => kind.columns.map((c) => plain(r[c]))) }
  }
  /** When that day began there, so many days before `at`. The database knows when clocks change. */
  private async midnight(timezone: string, at: Date, daysBefore: number) {
    const [row] = await this.db.q.$queryRaw<{ at: Date }[]>`SELECT (${dayIn(timezone, at)}::date - ${daysBefore}::int)::timestamp AT TIME ZONE ${timezone} AS at`
    return row?.at ?? at
  }
}
Inject(Database)(Reports, undefined, 0)
Controller()(Reports)
route(Reports, 'read', 'GET /staff/reports/{report}')
