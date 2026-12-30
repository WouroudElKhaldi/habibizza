// pnpm lint: the house rules that TypeScript cannot check. Give folders to check only those: pnpm lint apps/table
// An exception needs a reason, on the same line or the line above:  lint-ok: why this value has no token
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { secretIn } from './secrets.ts'

const root = join(import.meta.dirname, '..'), only = process.argv.slice(2).map((x) => x.replaceAll('\\', '/').replace(/\/$/, ''))
const skipped = new Set(['node_modules', '.next', '.expo', 'dist', 'out', 'public', 'test-results', 'playwright-report'])
const generated = new Set(['packages/contracts/src/schema.ts', 'packages/tokens/src/tokens.gen.ts', 'packages/tokens/src/tokens.css'])
/** These define colours and sizes or draw the artwork, so raw numbers belong there. */
const draws = /^packages\/(tokens|pizza)\/|^packages\/ui\/src\/PizzaArt\.tsx$/
// Hidden folders are never entered: the phone build makes and removes one while you work.
// Written by Prisma after every install and not in git: nobody edits it.
const made = new Set(['apps/api/src/generated'])
const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((f) => (f.name.startsWith('.') || skipped.has(f.name) || made.has(`${dir}/${f.name}`) ? [] : f.isDirectory() ? walk(`${dir}/${f.name}`) : [`${dir}/${f.name}`]))
const files = ['apps', 'packages', 'scripts', 'tests'].flatMap(walk)
  .filter((f) => /\.(tsx?|mjs|js|css|json|html)$/.test(f) && !generated.has(f) && (!only.length || only.some((o) => f === o || f.startsWith(o + '/'))))

const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])/i, COLOUR = new RegExp(`${HEX.source}|\\b(?:rgba?|hsla?|oklch|oklab|hwb)\\(\\s*[\\d.]`, 'i')
const SIDE = /^(?:left|right|(?:margin|padding)(?:Left|Right)|border(?:Left|Right)(?:Width|Color|Style)?|border(?:Top|Bottom)(?:Left|Right)Radius)$/
const SIZE = /^(?:(?:min|max)?(?:width|height)|(?:min|max)(?:Width|Height)|(?:inline|block)Size|(?:padding|margin)\w*|(?:row|column)?gap|(?:row|column)Gap|fontSize|lineHeight|letterSpacing|border\w*Radius|top|bottom|start|end|inset\w*)$/
const TIME = /^(?:duration|delay|animationDuration|transitionDuration)$/
/** Up to 3 is a line, not a size; 0 is nothing. */
const LINE = 3
const banned = new RegExp('for' + 'no', 'i')
const found = []

for (const file of files) {
  const text = readFileSync(join(root, file), 'utf8'), lines = text.split(/\r?\n/)
  const add = (line, rule, what) => { if (!/lint-ok: \S+/.test(`${lines[line - 1] ?? ''}\n${lines[line] ?? ''}`)) found.push({ file, line: line + 1, rule, what: what.replace(/\s+/g, ' ').slice(0, 90) }) }
  lines.forEach((l, i) => {
    if (banned.test(l)) add(i, 'name of another restaurant', l.trim())
    if (/\$(?:query|execute)RawUnsafe\b|\bPrisma\.raw\(/.test(l)) add(i, 'database query put together from text', l.trim())
  })
  if (file.endsWith('.css') && !draws.test(file)) css(text, add)
  if (/\.tsx?$/.test(file)) code(file, text, lines, add)
}

function css(text, add) {
  // Comments become spaces, so line numbers stay right.
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
  clean.split(/\r?\n/).forEach((full, i) => {
    // A media query cannot read a token.
    const l = full.replace(/@(?:media|container)[^{]*\{/g, '')
    for (const m of l.matchAll(/(?<![\w-])([\w-]+)\s*:\s*([^;{}]+)/g)) {
      const [all, key, value] = m
      if (COLOUR.test(value)) add(i, 'raw colour', all)
      if (/(?:^|-)(?:left|right)(?:-|$)/.test(key) || (/^(?:text-align|float|clear)$/.test(key) && /\b(?:left|right)\b/.test(value))) add(i, 'left/right instead of start/end', all)
      for (const [n, , unit] of value.matchAll(/(?<![\w.#-])-?(\d*\.?\d+)(px|rem|em|pt|ms|s)\b/g)) {
        const size = Math.abs(parseFloat(n))
        // Letter spacing in em follows the text size, which is a token.
        if (size === 0 || (key === 'letter-spacing' && unit === 'em')) continue
        if (unit === 'ms' || unit === 's') add(i, 'raw duration', all)
        else if (unit !== 'px' || size > LINE) add(i, 'raw size', all)
      }
    }
  })
}

function code(file, text, lines, add) {
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const at = (n) => src.getLineAndCharacterOfPosition(n.getStart(src)).line, screen = /^(apps|packages)\//.test(file) && !draws.test(file), component = screen && file.endsWith('.tsx')
  const number = (n) => ts.isNumericLiteral(n) ? Number(n.text) : ts.isPrefixUnaryExpression(n) && ts.isNumericLiteral(n.operand) ? Number(n.operand.text) : ts.isStringLiteral(n) && /^-?[\d.]+(px|rem|em|ms|s)$/.test(n.text) ? parseFloat(n.text) : undefined
  // `a ? 4 : 8` holds two raw numbers.
  const values = (n) => ts.isConditionalExpression(n) ? [...values(n.whenTrue), ...values(n.whenFalse)] : ts.isParenthesizedExpression(n) ? values(n.expression) : [n]
  const explained = (n) => { const end = src.getLineAndCharacterOfPosition(n.end).line; return /\/\/|\/\*/.test(lines[end] ?? '') || /^\s*(\/\/|\/?\*)/.test(lines[at(n) - 1] ?? '') }
  const visit = (n) => {
    if (n.kind === ts.SyntaxKind.AnyKeyword) add(at(n), 'any', n.parent.getText(src))
    if ((ts.isNonNullExpression(n) || ((ts.isPropertyDeclaration(n) || ts.isVariableDeclaration(n)) && n.exclamationToken)) && !explained(n)) add(at(n), '"!" without a comment', n.getText(src))
    if (screen && (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) && COLOUR.test(n.text)) add(at(n), 'raw colour', n.getText(src))
    if (component && ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name))) {
      const key = n.name.text, raw = values(n.initializer)
      if (SIDE.test(key) || (key === 'textAlign' && raw.some((v) => ts.isStringLiteral(v) && /^(left|right)$/.test(v.text)))) add(at(n), 'left/right instead of start/end', n.getText(src))
      if (SIZE.test(key) && raw.some((v) => Math.abs(number(v) ?? 0) > LINE)) add(at(n), 'raw size', n.getText(src))
      if (TIME.test(key) && raw.some((v) => number(v))) add(at(n), 'raw duration', n.getText(src))
    }
    if (component && ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && TIME.test(n.expression.name.text) && n.arguments[0] && number(n.arguments[0])) add(at(n), 'raw duration', `.${n.expression.name.text}(${n.arguments[0].getText(src)})`)
    ts.forEachChild(n, visit)
  }
  visit(src)
}

// Everything that git would take, also notes and settings. The secret itself is not printed.
for (const file of execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }).split('\n')) {
  if (!file || !existsSync(join(root, file)) || (only.length && !only.some((o) => file === o || file.startsWith(o + '/')))) continue
  const text = readFileSync(join(root, file))
  if (text.includes(0)) continue
  const lines = text.toString().split(/\r?\n/)
  lines.forEach((l, i) => { const what = secretIn(l); if (what && !/lint-ok: \S+/.test(`${lines[i - 1] ?? ''}\n${l}`)) found.push({ file, line: i + 1, rule: 'secret', what }) })
}

for (const f of found) console.log(`${f.file}:${f.line}  ${f.rule}: ${f.what}`)
console.log(found.length ? `\n${found.length} to fix in ${new Set(found.map((f) => f.file)).size} of ${files.length} files.` : `${files.length} files follow the house rules.`)
process.exitCode = found.length || !files.length ? 1 : 0
