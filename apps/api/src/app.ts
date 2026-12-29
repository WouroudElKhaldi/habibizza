import 'reflect-metadata'
import { Controller, Inject, Module, type OnApplicationShutdown, type Type } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Database } from './database.ts'
import { begin, ByContract, Door, ErrorAnswers, onlyJson, print, route, type Log, type Request, type SignIn } from './http.ts'
import { handlers } from './jobs.ts'
import { Limits } from './limits.ts'
import { Live, type Rhythm } from './live.ts'
import { Media, MediaController } from './media.ts'
import { OnlyOnce } from './once.ts'
import { Worker, type Handler } from './outbox.ts'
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

/** Everything after the settings is for tests. */
export type Extra = { controllers?: Type[]; log?: Log; signIn?: SignIn; jobs?: Record<string, Handler>; rhythm?: Rhythm }
// Until phase 9 nobody can sign in, so everything that needs it stays closed.
export async function createApp(env: Env, { controllers = [], log = print, signIn = async () => undefined, jobs = handlers, rhythm }: Extra = {}) {
  const settings = readSettings(env), db = new Database(settings.databaseUrl), limits = new Limits(db), live = new Live(db, log, rhythm), media = new Media(settings), worker = settings.runJobs ? new Worker(db, jobs, log) : undefined
  class AppModule implements OnApplicationShutdown {
    /** Streams first, or the server would wait for them. Then the job in hand is finished. */
    async beforeApplicationShutdown() { await live.stop() }
    async onApplicationShutdown() { await worker?.stop(); await db.close() }
  }
  const parts = [{ provide: Database, useValue: db }, { provide: Limits, useValue: limits }, { provide: Live, useValue: live }, { provide: Media, useValue: media }]
  Module({ controllers: [HealthController, MediaController, ...controllers], providers: [...parts, { provide: APP_GUARD, useValue: new Door(signIn, limits) }] })(AppModule)
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn'], bodyParser: false, abortOnError: false })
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
  app.use(onlyJson)
  app.useBodyParser('json', { limit: '100kb' })
  app.useGlobalFilters(new ErrorAnswers(log))
  // In this order: an answer that breaks the contract takes the saved work back too.
  app.useGlobalInterceptors(new OnlyOnce(db), new ByContract(!settings.production))
  app.enableShutdownHooks()
  // For a photo on a slow line; `onlyJson` allows everything else 10 seconds.
  app.getHttpServer().requestTimeout = 60_000
  await live.start()
  await worker?.start()
  return { app, settings, db }
}
