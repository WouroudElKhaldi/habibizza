import 'reflect-metadata'
import { Controller, Get, Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { ClosedByDefault, Public } from './public.ts'
import { checkStart, type Env } from './start-check.ts'

export class HealthController {
  health() { return { status: 'ok' } }
}
export class AppModule {}

// Node runs this TypeScript without a build step and does not read the @ form of decorators, so they are applied by hand.
const health = Object.getOwnPropertyDescriptor(HealthController.prototype, 'health')!
Get()(HealthController.prototype, 'health', health)
Public()(HealthController.prototype, 'health', health)
Controller('health')(HealthController)
Module({ controllers: [HealthController], providers: [{ provide: APP_GUARD, useClass: ClosedByDefault }] })(AppModule)

export async function createApp(env: Env) {
  const fakes = checkStart(env)
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
  app.enableShutdownHooks()
  return { app, fakes }
}
