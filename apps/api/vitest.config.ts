import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { root: import.meta.dirname, include: ['test/**/*.test.ts'], globalSetup: [path.join(import.meta.dirname, 'test/db/setup.ts')], environment: 'node', testTimeout: 60_000, hookTimeout: 120_000 } })
