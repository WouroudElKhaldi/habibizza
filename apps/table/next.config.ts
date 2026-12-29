import path from 'node:path'
import type { NextConfig } from 'next'

const config: NextConfig = {
  // The dashboard on port 3000 passes /t and /table-assets through to this app, so all windows share one origin.
  assetPrefix: '/table-assets',
  transpilePackages: ['@hbz/contracts', '@hbz/fixtures', '@hbz/pizza', '@hbz/shared', '@hbz/tokens', '@hbz/ui'],
  turbopack: { root: path.join(import.meta.dirname, '../..') },
  devIndicators: false,
}
export default config
