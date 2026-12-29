// Lets plain `node` run our TypeScript packages (extensionless imports) in small scripts.
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@hbz/')) return next(new URL(`../packages/${spec.slice(5)}/src/index.ts`, import.meta.url).href, ctx)
    if (spec.startsWith('.') && ctx.parentURL?.endsWith('.ts') && !/\.(ts|tsx|mjs|js|json)$/.test(spec)) {
      const u = new URL(spec + '.ts', ctx.parentURL)
      if (existsSync(fileURLToPath(u))) return next(u.href, ctx)
    }
    return next(spec, ctx)
  },
})
