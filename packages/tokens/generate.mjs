// tokens.json -> CSS variables + typed TypeScript. `--check` fails when the generated files are stale.
import { readFileSync, writeFileSync } from 'node:fs'
const at = (f) => new URL(f, import.meta.url)
const t = JSON.parse(readFileSync(at('tokens.json'), 'utf8'))
const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
const css = [':root {']
for (const [k, v] of Object.entries(t.color)) css.push(`  --${kebab(k)}: ${v};`)
t.guest.forEach((v, i) => css.push(`  --guest-${i}: ${v};`))
for (const [k, v] of Object.entries(t.space)) css.push(`  --${k}: ${v}px;`)
for (const [k, v] of Object.entries(t.radius)) css.push(`  --r-${k}: ${v}px;`)
for (const [k, v] of Object.entries(t.size)) css.push(`  --size-${kebab(k)}: ${v}px;`)
for (const [k, v] of Object.entries(t.durationMs)) css.push(`  --ms-${kebab(k)}: ${v}ms;`)
for (const [k, v] of Object.entries(t.curve)) css.push(`  --ease-${kebab(k)}: cubic-bezier(${v.join(', ')});`)
for (const [k, [s, l, w, f]] of Object.entries(t.type)) css.push(`  --t-${kebab(k)}: ${w} ${s / 16}rem/${(l / s).toFixed(3)} var(--font-${f});`)
css.push('}', ':root[data-theme=dark] {', '  color-scheme: dark;')
for (const [k, v] of Object.entries(t.dark)) css.push(`  --${kebab(k)}: ${v};`)
css.push('}', '')
const ts = `// Generated from tokens.json by generate.mjs. Do not edit.\nexport const tokens = ${JSON.stringify(t, null, 2)} as const\n`
const files = { 'src/tokens.css': css.join('\n'), 'src/tokens.gen.ts': ts }
let stale = false
for (const [f, body] of Object.entries(files)) {
  if (process.argv.includes('--check')) { let old = ''; try { old = readFileSync(at(f), 'utf8') } catch {} if (old !== body) { stale = true; console.error('stale:', f) } }
  else writeFileSync(at(f), body)
}
if (stale) process.exit(1)
console.log(process.argv.includes('--check') ? 'tokens up to date' : 'tokens generated')
