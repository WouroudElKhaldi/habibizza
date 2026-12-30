import path from 'node:path'
import type { NextConfig } from 'next'

/** The same as in apps/dashboard/next.config.ts, for a table page with its own address. */
const guard = Object.entries({
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Only our own pages may show a page in a frame, as /dashboard/demo/together does.
  'Content-Security-Policy': "frame-ancestors 'self'",
  // The camera scans the code of a table, the place finds an address and shows where a rider is.
  'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(), payment=()',
}).map(([key, value]) => ({ key, value }))

const config: NextConfig = {
  // The dashboard on port 3000 passes /t and /table-assets through to this app, so all windows share one origin.
  assetPrefix: '/table-assets',
  transpilePackages: ['@hbz/contracts', '@hbz/fixtures', '@hbz/pizza', '@hbz/shared', '@hbz/tokens', '@hbz/ui'],
  turbopack: { root: path.join(import.meta.dirname, '../..') },
  devIndicators: false,
  headers: async () => [{ source: '/:path*', headers: guard }],
}
export default config
