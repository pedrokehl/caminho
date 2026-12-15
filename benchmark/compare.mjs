import { readFileSync } from 'node:fs'
import { argv, env, stdout } from 'node:process'

function loadOne(filePath) {
  const parsed = JSON.parse(readFileSync(filePath, 'utf8'))
  if (Array.isArray(parsed)) {
    return { throughput: parsed, peakHeap: [] }
  }
  return { throughput: parsed.throughput ?? [], peakHeap: parsed.peakHeap ?? [] }
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(2))
}

function aggregateRuns(runs, key) {
  const byName = new Map()
  for (const run of runs) {
    for (const entry of run[key]) {
      const list = byName.get(entry.name) ?? []
      list.push(entry.value)
      byName.set(entry.name, list)
    }
  }
  return [...byName.entries()].map(([name, values]) => ({ name, value: median(values) }))
}

function loadGroup(csvPaths) {
  const runs = csvPaths.split(',').filter(Boolean).map(loadOne)
  return {
    rounds: runs.length,
    throughput: aggregateRuns(runs, 'throughput'),
    peakHeap: aggregateRuns(runs, 'peakHeap'),
  }
}

function classifyDelta(pct, showBadge) {
  if (!showBadge) {
    return ''
  }
  if (pct >= 10) {
    return '🟢 '
  }
  return pct <= -10 ? '🔴 ' : ''
}

function formatDelta(baseVal, headVal, showBadge) {
  if (!baseVal) {
    return 'n/a'
  }
  const pct = ((headVal - baseVal) / baseVal) * 100
  const sign = pct > 0 ? '+' : ''
  return `${classifyDelta(pct, showBadge)}${sign}${pct.toFixed(1)}%`
}

function buildRows(baseEntries, headEntries, showBadge) {
  const baseByName = new Map(baseEntries.map((entry) => [entry.name, entry.value]))
  return headEntries.map((entry) => {
    const baseVal = baseByName.get(entry.name)
    const baseText = baseVal === undefined ? '—' : `\`${baseVal}\``
    const delta = formatDelta(baseVal, entry.value, showBadge)
    return `| \`${entry.name}\` | ${baseText} | \`${entry.value}\` | ${delta} |`
  })
}

function formatCommits(baseSha, headSha) {
  if (!baseSha || !headSha) {
    return ''
  }
  return ` (\`${baseSha.slice(0, 7)}\` → \`${headSha.slice(0, 7)}\`)`
}

const base = loadGroup(argv[2])
const head = loadGroup(argv[3])
const commits = formatCommits(env.BASE_SHA, env.HEAD_SHA)

const lines = [
  '<!-- caminho-benchmark-comment -->',
  `### 📈 Benchmark${commits}`,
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

lines.push(
  '',
  `_Median across ${head.rounds} interleaved rounds on the same runner`
    + ' (median ops/s per round, 300ms warmup; badges at ±10%)._',
)

stdout.write(`${lines.join('\n')}\n`)
