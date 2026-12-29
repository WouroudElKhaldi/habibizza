import 'reflect-metadata'
import { Controller, Module, type Type } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { begin, ByContract, ClosedByDefault, ErrorAnswers, onlyJson, print, route, type Log, type Request } from './http.ts'
import { readSettings } from './settings.ts'
import type { Env } from './start-check.ts'

export class HealthController {
  live() { return { status: 'ok' } }
}
Controller()(HealthController)
route(HealthController, 'live', 'GET /health/live')

/** `controllers` and `log` are for tests. */
export async function createApp(env: Env, { controllers = [], log = print }: { controllers?: Type[]; log?: Log } = {}) {
  const settings = readSettings(env)
  class AppModule {}
  Module({ controllers: [HealthController, ...controllers], providers: [{ provide: APP_GUARD, useClass: ClosedByDefault }] })(AppModule)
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
  app.use(onlyJson)
  app.useBodyParser('json', { limit: '100kb' })
  app.useGlobalFilters(new ErrorAnswers(log))
  app.useGlobalInterceptors(new ByContract(!settings.production))
  app.enableShutdownHooks()
  app.getHttpServer().requestTimeout = 10_000
  return { app, settings }
}
