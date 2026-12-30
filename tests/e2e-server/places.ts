import path from 'node:path'

/** Ports that `pnpm dev` does not use, so both can run on one computer. */
export const SITE = 'http://localhost:3110', API = 'http://localhost:3111', DATABASE_PORT = 5534
export const folder = path.resolve(import.meta.dirname, '../../node_modules/.cache/e2e-server')
/** Made new at every start, and never printed. */
export const accountsFile = path.join(folder, 'accounts.json')
