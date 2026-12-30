import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Catch, createParamDecorator, HttpCode, HttpException, Req, RequestMapping, RequestMethod, Res, SetMetadata, type ArgumentsHost, type CallHandler, type CanActivate, type ExceptionFilter, type ExecutionContext, type NestInterceptor } from '@nestjs/common'
import { map } from 'rxjs'
import { operation, type Operation } from './contract.ts'
import type { Access } from './modules/access/access.rules.ts'
import { DomainError, errors, type ErrorCode } from './errors.ts'
import { strictOf, type Limits } from './limits.ts'

/** The few things we use of Express; it comes without types. */
export type Request = IncomingMessage & { method: string; ip?: string; params: Record<string, string>; query: Record<string, unknown>; body?: unknown; route?: { path?: string }; is: (type: string) => string | false | null; input?: Input }
export type Response = ServerResponse & { status: (code: number) => Response; json: (body: unknown) => Response }
export type Next = (e?: unknown) => void

/** `who` is `user:<id>`, `device:<id>`, `guest:<cart id>` or `table:<guest id>`. */
export type Person = { who: string; table?: { guestId: string; sessionId: string; token: string }; userId?: string; sessionId?: string; kind?: 'CUSTOMER' | 'STAFF'; staff?: { access: Access; isOwner: boolean; homeScreen: string; branches: 'everywhere' | ReadonlySet<string>; device?: string }; device?: { id: string; branchId: string }; /** Of a guest without an account. */ guestCartId?: string }
/** What belongs to the request that is being answered, reachable everywhere without passing it on. */
export type Context = { requestId: string; ip?: string; agent?: string; cookie?: (line: string) => void } & Partial<Person>
const running = new AsyncLocalStorage<Context>()
export const context = () => running.getStore()

/** One line per event. Only the fields named here are ever written: no body, address, query, token or phone number. */
export type LogLine = { level: 'info' | 'error'; event: string; requestId?: string; method?: string; route?: string; status?: number; ms?: number; userId?: string; error?: string; at?: string[]; job?: string }
export type Log = (line: LogLine) => void
export const print: Log = (line) => { process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), ...line })}\n`) }
/** The message of an unknown error can hold personal data (a database error shows the value), so only its name and place are written. */
export const nameOf = (e: unknown): Pick<LogLine, 'error' | 'at'> => {
  if (!(e instanceof Error)) return { error: typeof e }
  const code = 'code' in e && typeof e.code === 'string' && /^[\w-]{1,40}$/.test(e.code) ? ` ${e.code}` : ''
  return { error: e.name + code, at: (e.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 6).map((l) => l.trim().replace(/\(.*[\\/](?=[^\\/]+$)/, '(')) }
}

export type Input<Body = unknown> = { params: Record<string, string>; query: Record<string, string | number | boolean | undefined>; body: Body }
const OPERATION = 'hbz:operation'
export const operationOf = (c: ExecutionContext) => Reflect.getMetadata(OPERATION, c.getHandler()) as Operation | undefined
const inputOf = createParamDecorator((_: unknown, c: ExecutionContext) => c.switchToHttp().getRequest<Request>().input)

/**
 * Connects a method with an operation of the contract: address, status, who may call and the checked input (first argument).
 * A stream also gets the request and the response.
 * Node runs this TypeScript without a build step and does not read the @ form of decorators, so they are applied by hand.
 */
export function route<T extends object>(controller: { prototype: T }, method: keyof T & string, name: string, ...more: MethodDecorator[]) {
  const op = operation(name), how = Object.getOwnPropertyDescriptor(controller.prototype, method)
  if (!how) throw new Error(`${method} does not exist`)
  const verb = RequestMethod[op.method as keyof typeof RequestMethod]
  for (const d of [RequestMapping({ path: op.path.replace(/\{(\w+)\}/g, ':$1'), method: verb }), HttpCode(op.status), SetMetadata(OPERATION, op), ...more]) d(controller.prototype, method, how)
  inputOf()(controller.prototype, method, 0)
  // A stream answers by itself, for as long as somebody listens.
  if (op.isStream) { Req()(controller.prototype, method, 1); Res()(controller.prototype, method, 2) }
}

/** Who asks. Undefined: nobody we know. Refuses with FORBIDDEN when `op.permission` is missing. */
export type SignIn = (req: Request, op: Operation) => Promise<Person | undefined>

/** Every route is closed, unless the contract says that nobody has to sign in. It also counts, so that nobody can try without end. */
export class Door implements CanActivate {
  private readonly signIn: SignIn
  private readonly limits: Limits
  constructor(signIn: SignIn, limits: Limits) { this.signIn = signIn; this.limits = limits }
  async canActivate(c: ExecutionContext) {
    const op = operationOf(c), req = c.switchToHttp().getRequest<Request>(), here = context(), ip = req.ip ?? 'unknown'
    if (!op || !here) throw new Error('A route that is not connected with route()')
    // The sign of life must also work when the database is away.
    if (op.path.startsWith('/health/')) return true
    // High, because all guests of a restaurant share one address.
    await this.limits.hit('all', ip, 1_200, 60)
    const person = await this.signIn(req, op), strict = strictOf(c)
    if (person) Object.assign(here, person)
    if (person) await this.limits.hit('person', person.who, 300, 60)
    if (strict) await this.limits.hit(op.name, person?.who ?? ip, strict, 60)
    if (!person && !op.isPublic) throw new DomainError('UNAUTHENTICATED')
    return true
  }
}

/** Refuses what the contract does not allow. Outside production it also refuses to send an answer that breaks the contract. */
export class ByContract implements NestInterceptor {
  private readonly checkAnswers: boolean
  constructor(checkAnswers: boolean) { this.checkAnswers = checkAnswers }
  intercept(c: ExecutionContext, next: CallHandler) {
    const op = operationOf(c), req = c.switchToHttp().getRequest<Request>()
    if (!op) throw new Error('A route that is not connected with route()')
    const input = { params: { ...req.params }, query: { ...req.query } as Input['query'], body: req.body }
    const fields = [...op.wrongIn('path', input.params), ...op.wrongIn('query', input.query), ...op.wrongIn('body', input.body)]
    if (fields.length) throw new DomainError('VALIDATION_FAILED', { fields })
    req.input = input
    if (op.isStream || !this.checkAnswers) return next.handle()
    return next.handle().pipe(map((answer: unknown) => {
      // As the client gets it: dates become text and undefined fields disappear.
      const sent: unknown = answer === undefined ? undefined : JSON.parse(JSON.stringify(answer)), wrong = op.wrongAnswer(sent)
      // As the name, because only names are logged; it holds names of fields, never a value.
      if (wrong.length) throw Object.assign(new Error(), { name: `The answer of ${op.name} breaks the contract: ${wrong.join('; ')}` })
      return answer
    }))
  }
}

const codeOf = (status: number): ErrorCode => status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : status === 404 || status === 405 ? 'NOT_FOUND' : status === 429 ? 'RATE_LIMITED' : status < 500 ? 'VALIDATION_FAILED' : 'INTERNAL_ERROR'
/** Every error leaves in the one shape of the contract. Never a stack, a query or the name of a library. */
export class ErrorAnswers implements ExceptionFilter {
  private readonly log: Log
  constructor(log: Log) { this.log = log }
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>(), known = e instanceof DomainError ? e : e instanceof HttpException ? new DomainError(codeOf(e.getStatus())) : new DomainError('INTERNAL_ERROR')
    const [status, message] = errors[known.code], requestId = context()?.requestId ?? ''
    if (status >= 500) this.log({ level: 'error', event: 'broke', requestId, ...nameOf(e) })
    if (res.headersSent) { res.end(); return }
    const wait = known.details?.['retryAfter']
    if (typeof wait === 'number') res.setHeader('Retry-After', wait)
    res.status(status).json({ error: { code: known.code, message, requestId, ...(known.details ? { details: known.details } : {}) } })
  }
}
Catch()(ErrorAnswers)

/** First step of every request: its number, safe headers, and one log line at the end. */
export const begin = (log: Log) => (req: Request, res: Response, next: Next) => {
  const started = performance.now(), mine: Context = { requestId: `req_${randomBytes(8).toString('hex')}`, ...(req.ip ? { ip: req.ip } : {}), ...(req.headers['user-agent'] ? { agent: req.headers['user-agent'].slice(0, 255) } : {}), cookie: (line) => res.setHeader('Set-Cookie', line) }
  res.setHeader('X-Request-Id', mine.requestId)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Strict-Transport-Security', 'max-age=31536000')
  // Whoever sends the mark of the last answer asks whether it is still right. With "no-cache" next to it Express would send everything again.
  delete req.headers['cache-control']
  // Nothing is kept unless a route says so.
  res.setHeader('Cache-Control', 'no-store')
  res.once('close', () => {
    const pattern = req.route?.path
    log({ level: 'info', event: 'request', requestId: mine.requestId, method: req.method, route: pattern?.startsWith('/') ? pattern : 'unknown', status: res.statusCode, ms: Math.round(performance.now() - started), ...(mine.userId ? { userId: mine.userId } : {}) })
  })
  running.run(mine, next)
}
/** `is` gives null without a body and false for another kind. A browser sends "length 0" for a call without a body, and that is no kind at all. */
export const onlyJson = (req: Request, _: Response, next: Next) => {
  const slow = setTimeout(() => { if (!req.complete) req.destroy() }, 10_000).unref()
  req.once('close', () => clearTimeout(slow))
  next(req.headers['content-length'] !== '0' && req.is('application/json') === false ? new DomainError('VALIDATION_FAILED', { fields: [{ field: '', rule: 'contentType' }] }) : undefined)
}
