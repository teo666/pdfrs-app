// How big the built app is, against size-budget.json: JavaScript and CSS in
// dist/assets, summed by kind (the wasm comes from the engine, which checks
// its own size). A Markdown table on stdout (for the CI job summary), and a
// non-zero exit if a kind is over its budget. Run after `pnpm build-only`:
//
//   node scripts/check-size.mjs
//
// The budgets started a few percent above the sizes of December 2026 (JS
// 0.75 MB, CSS 55 KB). Raise one on purpose, in the commit that makes the
// app bigger, saying why.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const budget = JSON.parse(readFileSync(join(root, 'size-budget.json'), 'utf8'))
const assets = join(root, 'dist', 'assets')
const kb = (bytes) => `${(bytes / 1000).toFixed(0)} KB`

const totals = {}
for (const name of readdirSync(assets)) {
  const kind = extname(name).slice(1)
  if (!(kind in budget)) continue
  const file = join(assets, name)
  const raw = statSync(file).size
  const gzip = gzipSync(readFileSync(file), { level: 9 }).length
  totals[kind] ??= { raw: 0, gzip: 0 }
  totals[kind].raw += raw
  totals[kind].gzip += gzip
}

let over = false
console.log('| Kind | Size | gzip -9 | Budget |')
console.log('| --- | --- | --- | --- |')
for (const [kind, limit] of Object.entries(budget)) {
  const { raw, gzip } = totals[kind] ?? { raw: 0, gzip: 0 }
  const fits = raw <= limit
  if (!fits) over = true
  console.log(`| ${kind} | ${kb(raw)} | ${kb(gzip)} | ${kb(limit)} ${fits ? '' : '**over**'} |`)
}
if (over) {
  console.error('The app is over its budget in size-budget.json.')
  process.exit(1)
}
