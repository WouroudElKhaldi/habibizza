import path from 'node:path'
import type { NextConfig } from 'next'

/** On every page, also those of the phone app and the table (tests/unit/headers.test.ts). The server sets its own. */
const guard = Object.entries({
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Only our own pages may show a page in a frame, as /dashboard/demo/together does.
  'Content-Security-Policy': "frame-ancestors 'self'",
  // The camera scans the code of a table, the place finds an address and shows where a rider is.
  'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(), payment=()',
}).map(([key, value]) => ({ key, value }))

/** One origin for every window: that is what lets them share the fake restaurant through localStorage. */
const config: NextConfig = {
  transpilePackages: ['@hbz/fixtures', '@hbz/pizza', '@hbz/shared', '@hbz/tokens', '@hbz/ui', '@hbz/contracts'],
  devIndicators: false,
  // A second copy beside `pnpm dev` keeps its own files (tests/e2e-server/up.ts).
  ...(process.env['NEXT_FOLDER'] ? { distDir: process.env['NEXT_FOLDER'] } : {}),
  ...(process.env['NEXT_TSCONFIG'] ? { typescript: { tsconfigPath: process.env['NEXT_TSCONFIG'] } } : {}),
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: path.join(import.meta.dirname, '../..') },
  // On one computer, zipping the 8 MB drawing engine takes longer than sending it.
  compress: process.env.NODE_ENV === 'production',
  // The phone app's files carry a code of their content in the name, so a browser may keep them. The drawing engine has no such code: one day.
  async headers() {
    const keep = (source: string, seconds: number) => ({ source, headers: [{ key: 'Cache-Control', value: `public, max-age=${seconds}` }] })
    return [{ source: '/((?!v1/).*)', headers: guard }, keep('/app/_expo/:path*', 31_536_000), keep('/app/assets/:path*', 31_536_000), keep('/app/canvaskit.wasm', 86_400)]
  },
  // Staff pages used to stand beside the website. Old bookmarks and printed notes still arrive.
  async redirects() {
    const staff = ['kitchen', 'waiter', 'till', 'desk', 'rider', 'overview', 'menu', 'looks', 'promotions', 'floor-plan', 'tables', 'money', 'staff', 'roles', 'settings', 'audit', 'demo']
    return [
      ...staff.map((p) => ({ source: `/${p}/:rest*`, destination: `/dashboard/${p}/:rest*`, permanent: false })),
      ...['/sign-in', '/dashboard/sign-in'].map((source) => ({ source, destination: '/dashboard', permanent: false })),
    ]
  },
  async rewrites() {
    return [
      // Only with NEXT_PUBLIC_API_URL=http://localhost:3000/v1 does a page ask here. One address for pages and server: no cookie of another site.
      { source: '/v1/:path*', destination: `${process.env['API_ORIGIN'] ?? 'http://127.0.0.1:3001'}/v1/:path*` },
      { source: '/t/:path*', destination: 'http://localhost:3002/t/:path*' },
      { source: '/table-assets/:path*', destination: 'http://localhost:3002/table-assets/:path*' },
      // The phone app is a ready-made copy in public/app (scripts/phone-web.mjs). Real files are served first; every other address is a screen inside the app.
      { source: '/app', destination: '/app/index.html' },
      { source: '/app/:path((?!_expo/|assets/).*)', destination: '/app/index.html' },
    ]
  },
}
export default config
