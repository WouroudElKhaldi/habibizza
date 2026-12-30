import type { Socket } from 'node:net'
import 'reflect-metadata'
import { Controller, Inject, Module, type OnApplicationShutdown, type Type } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Database } from './database.ts'
import { begin, ByContract, Door, ErrorAnswers, onlyJson, print, route, type Log, type Request, type SignIn } from './http.ts'
import { makeHandlers } from './jobs.ts'
import { Limits } from './limits.ts'
import { senderFor, type Send } from './mail.ts'
import { Dashboard, People } from './modules/access/people.ts'
import { Auth } from './modules/auth/auth.ts'
import { identity } from './modules/auth/identity.ts'
import { KeyRing } from './modules/auth/secrets.ts'
import { StaffAuth } from './modules/auth/staff.ts'
import { Branches } from './modules/branches/branches.ts'
import { BranchOffice, TablePage } from './modules/branches/office.ts'
import { Addresses } from './modules/addresses/addresses.ts'
import { Baskets, dropOld } from './modules/cart/baskets.ts'
import { Carts } from './modules/cart/cart.ts'
import { CashDesk } from './modules/cash/cash.ts'
import { Catalog } from './modules/catalog/catalog.ts'
import { MenuEditor } from './modules/catalog/editor.ts'
import { Favorites } from './modules/favorites/favorites.ts'
import { History } from './modules/history/history.ts'
import { Inventory } from './modules/inventory/inventory.ts'
import { Looks } from './modules/looks/looks.ts'
import { LookOffice } from './modules/looks/office.ts'
import { Inbox } from './modules/notifications/notifications.ts'
import { Desk } from './modules/orders/desk.ts'
import { lateOrders } from './modules/orders/end.ts'
import { Orders } from './modules/orders/orders.ts'
import { Deliveries } from './modules/deliveries/deliveries.ts'
import { Again } from './modules/orders/again.ts'
import { Placing } from './modules/orders/place.ts'
import { Books } from './modules/payments/books.ts'
import { PayAt, Payments } from './modules/payments/payments.ts'
import { providerFor, type PaymentProvider } from './modules/payments/provider.ts'
import { Refunds } from './modules/payments/refunds.ts'
import { Reports } from './modules/reports/reports.ts'
import { Reviews } from './modules/reviews/reviews.ts'
import { Tickets } from './modules/reviews/tickets.ts'
import { Promotions } from './modules/promotions/promotions.ts'
import { Floor } from './modules/tables/floor.ts'
import { Tables } from './modules/tables/tables.ts'
import { Customers } from './modules/users/customers.ts'
import { PublicUrl, Users } from './modules/users/users.ts'
import { Live, type Rhythm } from './live.ts'
import { Media, MediaController } from './media.ts'
import { OnlyOnce } from './once.ts'
import { Worker, type Handler } from './outbox.ts'
import { Rounds } from './rounds.ts'
import { readSettings } from './settings.ts'
import type { Env } from './start-check.ts'

export class HealthController {
  private readonly db: Database
  constructor(db: Database) { this.db = db }
  live() { return { status: 'ok' } }
  async ready() { await this.db.answers(); return { status: 'ok', checks: { database: 'ok' } } }
}
Inject(Database)(HealthController, undefined, 0)
Controller()(HealthController)
route(HealthController, 'live', 'GET /health/live')
route(HealthController, 'ready', 'GET /health/ready')

/** Everything after the settings is for tests. Their controllers come first, so they can stand in for a real one. */
export type Extra = { controllers?: Type[]; log?: Log; signIn?: SignIn; send?: Send; provider?: PaymentProvider; jobs?: Record<string, Handler>; rhythm?: Rhythm }
export async function createApp(env: Env, { controllers = [], log = print, signIn, send, provider, jobs, rhythm }: Extra = {}) {
  const settings = readSettings(env), sender = send ?? senderFor(settings.production), db = new Database(settings.databaseUrl), limits = new Limits(db), live = new Live(db, log, rhythm), media = new Media(settings), ring = new KeyRing(settings.keys), worker = settings.runJobs ? new Worker(db, { ...makeHandlers(settings.keys, sender), ...jobs }, log) : undefined
  class AppModule implements OnApplicationShutdown {
    /** Streams first, or the server would wait for them. Then the job in hand is finished. */
    async beforeApplicationShutdown() { setInterval(hangUp, 250).unref(); await live.stop() }
    async onApplicationShutdown() { await Promise.all([worker?.stop(), ...rounds.map((r) => r.stop())]); await db.close() }
  }
  const parts = [Auth, Catalog, Payments, Promotions, Baskets, Placing, { provide: Books, useValue: new Books(db, log) }, { provide: PayAt, useValue: new PayAt(provider ?? providerFor(settings.production, settings.publicUrl), settings.publicUrl) }, { provide: Database, useValue: db }, { provide: Limits, useValue: limits }, { provide: Live, useValue: live }, { provide: Media, useValue: media }, { provide: KeyRing, useValue: ring }, { provide: TablePage, useValue: new TablePage(settings.tableOrigin) }, { provide: Dashboard, useValue: new Dashboard(settings.dashboardOrigin) }, { provide: PublicUrl, useValue: new PublicUrl(settings.publicUrl) }]
  Module({ controllers: [...controllers, HealthController, MediaController, Auth, StaffAuth, People, Users, Branches, Catalog, Looks, Inventory, MenuEditor, BranchOffice, LookOffice, History, Reports, Customers, Favorites, Reviews, Tickets, Inbox, CashDesk, Payments, Refunds, Orders, Desk, Deliveries, Again, Placing, Tables, Floor, Promotions, Addresses, Carts], providers: [...parts, { provide: APP_GUARD, useValue: new Door(signIn ?? identity(db, settings.keys), limits) }] })(AppModule)
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn'], bodyParser: false, abortOnError: false })
  const payments = app.get(Payments), rounds = settings.runJobs ? [new Rounds(() => payments.round(), log), new Rounds(() => lateOrders(app.get(Desk)), log), new Rounds(() => dropOld(db), log, 3_600_000)] : []
  app.disable('x-powered-by')
  app.set('trust proxy', settings.proxyHops)
  app.setGlobalPrefix('v1')
  app.use(begin(log))
  // Only the dashboard signs in with a cookie, so only it may send one.
  app.enableCors((req: Request, done: (e: null, o: object) => void) => {
    const from = req.headers.origin, dashboard = from === settings.dashboardOrigin
    done(null, { origin: dashboard || from === settings.tableOrigin ? from : false, credentials: dashboard, exposedHeaders: ['X-Request-Id', 'Retry-After'], maxAge: 600 })
  })
  app.use(media.door)
  app.use(app.get(Users).door)
  app.use(payments.door)
  app.use(onlyJson)
  app.useBodyParser('json', { limit: '100kb' })
  app.useGlobalFilters(new ErrorAnswers(log))
  // In this order: an answer that breaks the contract takes the saved work back too.
  app.useGlobalInterceptors(new OnlyOnce(db), new ByContract(!settings.production))
  app.enableShutdownHooks()
  // For a photo on a slow line; `onlyJson` allows everything else 10 seconds.
  app.getHttpServer().requestTimeout = 60_000
  // Longer than a proxy keeps an idle line, so that never both use and close it in the same moment.
  app.getHttpServer().keepAliveTimeout = 125_000
  // While the server stops: a line without a request would stay open until its time is over. Node does not call it idle when nobody ever spoke on it, and browsers open such lines ahead.
  const lines = new Set<Socket>()
  app.getHttpServer().on('connection', (line: Socket) => { lines.add(line); line.once('close', () => lines.delete(line)) })
  const hangUp = () => { app.getHttpServer().closeIdleConnections(); for (const line of lines) if (!line.bytesRead) line.destroy() }
  await live.start()
  await worker?.start()
  rounds.forEach((r) => r.start())
  return { app, settings, db }
}
