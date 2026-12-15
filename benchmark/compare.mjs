import { readFileSync } from 'node:fs'
import { argv, stdout } from 'node:process'

function loadResults(filePath) {
  const parsed = JSON.parse(readFileSync(filePath, 'utf8'))
  if (Array.isArray(parsed)) {
    return { throughput: parsed, peakHeap: [] }
  }
  return { throughput: parsed.throughput ?? [], peakHeap: parsed.peakHeap ?? [] }
}

function classifyDelta(pct, biggerIsBetter) {
  const signed = biggerIsBetter ? pct : -pct
  if (signed >= 5) {
    return '🟢'
  }
  if (signed <= -10) {
    return '🔴'
  }
  return ''
}

function formatDelta(baseVal, headVal, biggerIsBetter) {
  if (!baseVal) {
    return 'n/a'
  }
  const pct = ((headVal - baseVal) / baseVal) * 100
  const sign = pct > 0 ? '+' : ''
  const badge = classifyDelta(pct, biggerIsBetter)
  return `${badge ? `${badge} ` : ''}${sign}${pct.toFixed(1)}%`
}

function buildRows(baseEntries, headEntries, biggerIsBetter) {
  const baseByName = new Map(baseEntries.map((entry) => [entry.name, entry.value]))
  return headEntries.map((entry) => {
    const baseVal = baseByName.get(entry.name)
    const baseText = baseVal === undefined ? '—' : `\`${baseVal}\``
    const delta = formatDelta(baseVal, entry.value, biggerIsBetter)
    return `| \`${entry.name}\` | ${baseText} | \`${entry.value}\` | ${delta} |`
  })
}

const base = loadResults(argv[2])
const head = loadResults(argv[3])

const lines = [
  '<!-- caminho-benchmark-comment -->',
  '### 📈 Benchmark (same-runner: `base` vs PR)',
  '',
  '| Benchmark | Base (ops/s) | PR (ops/s) | Change |',
  '|---|---:|---:|---:|',
  ...buildRows(base.throughput, head.throughput, true),
]

if (base.peakHeap.length > 0 && head.peakHeap.length > 0) {
  lines.push(
    '',
    '#### Peak heap (approximate, informational)',
    '',
    '| Scenario | Base (MB) | PR (MB) | Change |',
    '|---|---:|---:|---:|',
    ...buildRows(base.peakHeap, head.peakHeap, false),
  )
}

lines.push('', '_Measured back-to-back on the same runner (median ops/s, 300ms warmup, 1.5s per task)._')

stdout.write(`${lines.join('\n')}\n`)
