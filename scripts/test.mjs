// Runs vitest. Windows terminals (VS Code too) may say "c:" where vitest expects "C:"; it then loads itself twice and fails with "reading 'config'".
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..').replace(/^[a-z]:/, (d) => d.toUpperCase())
const { PWD: _, ...env } = process.env
process.exit(spawnSync(process.execPath, [path.join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...process.argv.slice(2)], { cwd: root, env, stdio: 'inherit' }).status ?? 1)
