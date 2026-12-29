import { createHash } from 'node:crypto'
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import { from, lastValueFrom } from 'rxjs'
import type { Prisma } from './generated/prisma/client.ts'
import type { Database } from './database.ts'
import { DomainError } from './errors.ts'
import { context, operationOf, type Request } from './http.ts'
import { newId } from './ids.ts'

const DAY = 86_400_000
/**
 * A second tap or a repeated request never does the work twice. Works for every operation that has Idempotency-Key in the contract.
 * The work, its events and the saved answer are one transaction: after a crash either all of it is there or nothing.
 */
export class OnlyOnce implements NestInterceptor {
  private readonly db: Database
  constructor(db: Database) { this.db = db }
  intercept(c: ExecutionContext, next: CallHandler) {
    const op = operationOf(c)
    if (!op?.needsKey) return next.handle()
    const req = c.switchToHttp().getRequest<Request>(), key = req.headers['idempotency-key'], scope = context()?.who
    if (typeof key !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key)) throw new DomainError('VALIDATION_FAILED', { fields: [{ field: 'Idempotency-Key', rule: 'uuid' }] })
    if (!scope) throw new Error(`${op.name} needs to know who asks`)
    const requestHash = createHash('sha256').update(JSON.stringify([req.params, req.query, req.body ?? null])).digest('hex'), endpoint = op.name
    return from(this.db.transaction(async (tx) => {
      // Held until this transaction ends, also when the process dies.
      const [lock] = await tx.$queryRaw<{ mine: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtextextended(${`${scope} ${endpoint} ${key}`}, 0)) AS mine`
      if (!lock?.mine) throw new DomainError('IDEMPOTENCY_IN_PROGRESS', { retryAfter: 1 })
      const where = { scope_endpoint_key: { scope, endpoint, key } }, old = await tx.idempotencyKey.findUnique({ where })
      if (old && old.expiresAt > new Date()) {
        if (old.requestHash !== requestHash) throw new DomainError('IDEMPOTENCY_MISMATCH')
        return old.responseBody
      }
      if (old) await tx.idempotencyKey.delete({ where })
      const answer: unknown = await lastValueFrom(next.handle())
      await tx.idempotencyKey.create({ data: { id: newId(), scope, key, endpoint, requestHash, responseStatus: op.status, responseBody: JSON.parse(JSON.stringify(answer)) as Prisma.InputJsonValue, expiresAt: new Date(Date.now() + DAY) } })
      return answer
    }))
  }
}
