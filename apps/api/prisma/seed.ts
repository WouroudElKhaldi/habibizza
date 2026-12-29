// pnpm --filter @hbz/api db:seed base|catalogue|demo|load      Needs DATABASE_URL.
import { registerHooks } from 'node:module'
import { connect, refuseInProduction } from './db.ts'

const which = process.argv[2] ?? '', url = process.env.DATABASE_URL
if (!['base', 'catalogue', 'demo', 'load'].includes(which)) throw new Error('Say which seed: base, catalogue, demo or load')
if (!url) throw new Error('DATABASE_URL is missing')
if (which === 'demo' || which === 'load') refuseInProduction(which)

if (which === 'load') await (await import('./seed-load.ts')).seedLoad(url)
else {
  const db = connect(url)
  try {
    if (which === 'base') await (await import('./seed-base.ts')).seedBase(db)
    if (which === 'catalogue') await (await import('./seed-catalogue.ts')).seedCatalogue(db)
    if (which === 'demo') {
      // The shared packages are written for the bundlers of the apps and leave ".ts" out of their imports; Node wants it.
      registerHooks({ resolve: (name, context, next) => { try { return next(name, context) } catch (e) { if (name.startsWith('.')) return next(`${name}.ts`, context); throw e } } })
      await (await import('./seed-demo.ts')).seedDemo(db)
    }
  } finally { await db.$disconnect() }
}
console.log(`Seed "${which}" is done.`)
