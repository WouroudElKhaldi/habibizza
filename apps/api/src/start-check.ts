export type Env = Record<string, string | undefined>

/** The parts that can pretend. Names and values as in docs/08-infrastructure/env/api.env.example. */
const parts = ['PAYMENT_WHISH_MODE', 'EMAIL_PROVIDER'] as const
const pretending = ['', 'fake', 'console', 'simulation', 'demo']

/** A forgotten setting counts as pretending. */
export const fakesOn = (env: Env) => parts.filter((p) => pretending.includes((env[p] ?? '').trim().toLowerCase()))

/** A real restaurant must never run on a pretend payment or a pretend code. */
export function checkStart(env: Env) {
  const on = fakesOn(env)
  if (env.NODE_ENV === 'production' && on.length) throw new Error(`Not started: these are missing or only pretend, and that is not allowed in production: ${on.join(', ')}`)
  return on
}
