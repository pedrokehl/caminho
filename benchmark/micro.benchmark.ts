import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { Bench } from 'tinybench'
import * as defaultCaminho from '../src'
import type { ValueBag } from '../src'
import { getNumberedArray } from '../test/mocks/array.mock'
import { getMockedGenerator } from '../test/mocks/generator.mock'

type CaminhoModule = Pick<typeof defaultCaminho, 'fromArray' | 'fromGenerator'>
type SampleFn = () => void
type BenchmarkEntry = { name: string, unit: string, value: number }

const ITEMS = getNumberedArray(10_000)
const PARENT_ITEMS = getNumberedArray(500)
const CHILD_ITEMS = getNumberedArray(20)
const MANY_ITEMS = getNumberedArray(200_000)

async function loadCaminho(): Promise<CaminhoModule> {
  const customEntry = process.env.CAMINHO_ENTRY
  if (customEntry) {
    return import(pathToFileURL(customEntry).href) as Promise<CaminhoModule>
  }
  return defaultCaminho
}

function createFlows({ fromArray, fromGenerator }: CaminhoModule) {
  const noop = () => {}

  return {
    pipeFlow: () => fromArray({ items: ITEMS, provides: 'n' })
      .pipe({ fn: () => 1, provides: 'a' })
      .pipe({ fn: () => 2, provides: 'b' })
      .pipe({ fn: () => 3 })
      .run(),

    pipeFlowWithLoggers: () => fromArray({ items: ITEMS, provides: 'n' }, { onStepStarted: noop, onStepFinished: noop })
      .pipe({ fn: () => 1, provides: 'a' })
      .pipe({ fn: () => 2, provides: 'b' })
      .pipe({ fn: () => 3 })
      .run(),

    batchFlow: () => fromArray({ items: ITEMS, provides: 'n' })
      .pipe({ fn: (bags: ValueBag[]) => bags.map(() => 1), provides: 'a', batch: { maxSize: 50, timeoutMs: 10 } })
      .pipe({ fn: () => 2 })
      .run(),

    parallelFlow: () => fromArray({ items: ITEMS, provides: 'n' })
      .parallel([
        { fn: async () => 1, provides: 'a' },
        { fn: async () => 2, provides: 'b' },
      ])
      .pipe({ fn: () => 3 })
      .run(),

    backpressureFlow: () => fromGenerator({ fn: getMockedGenerator(ITEMS), provides: 'n' }, { maxItemsFlowing: 100 })
      .pipe({ fn: async () => 1, provides: 'a' })
      .pipe({ fn: () => 2 })
      .run(),

    reduceFlow: () => fromArray({ items: ITEMS, provides: 'n' })
      .pipe({ fn: () => 1, provides: 'a' })
      .reduce({ fn: (acc: number, bag: ValueBag) => acc + bag.a, seed: 0, provides: 'sum' })
      .run(),

    nestedFlow: () => {
      const childCaminho = fromArray({ items: CHILD_ITEMS, provides: 'childItem' })
        .reduce({ fn: (acc: number) => acc + 1, seed: 0, provides: 'count' })

      return fromArray({ items: PARENT_ITEMS, provides: 'parent' })
        .pipe({ fn: childCaminho.run, provides: 'child' })
        .reduce({ fn: (acc: number, bag: ValueBag) => acc + bag.child.count, seed: 0, provides: 'total' })
        .run()
    },

    slowConsumerFlow: (sample: SampleFn) => fromArray({ items: MANY_ITEMS, provides: 'n' })
      .pipe({ fn: async () => 1, maxConcurrency: 500, provides: 'a' })
      .pipe({ fn: sample })
      .run(),

    slowConsumerFlowWithBackpressure: (sample: SampleFn) => fromGenerator(
      { fn: getMockedGenerator(MANY_ITEMS), provides: 'n' },
      { maxItemsFlowing: 1_000 },
    )
      .pipe({ fn: async () => 1, maxConcurrency: 500, provides: 'a' })
      .pipe({ fn: sample })
      .run(),
  }
}

// These flows are one long microtask chain, so timer-based sampling would starve;
// memory is sampled from inside the pipeline instead.
async function measurePeakHeap(flow: (sample: SampleFn) => Promise<ValueBag>): Promise<number> {
  global.gc?.()
  const baseline = process.memoryUsage().heapUsed
  let peak = 0
  let counter = 0
  const sample = () => {
    counter += 1
    if (counter % 500 === 0) {
      peak = Math.max(peak, process.memoryUsage().heapUsed - baseline)
    }
  }
  await flow(sample)
  return peak
}

async function collectPeakHeap(
  flows: Pick<ReturnType<typeof createFlows>, 'slowConsumerFlow' | 'slowConsumerFlowWithBackpressure'>,
): Promise<BenchmarkEntry[]> {
  const entries: BenchmarkEntry[] = []
  console.log('\n---- Peak heap usage (approximate, informational only) ----')
  for (const [name, flow] of [
    ['200k items, async step at concurrency 500, no backpressure', flows.slowConsumerFlow],
    ['200k items, async step at concurrency 500, maxItemsFlowing 1k', flows.slowConsumerFlowWithBackpressure],
  ] as const) {
    const peakBytes = await measurePeakHeap(flow)
    const peakMb = Number((peakBytes / 1024 / 1024).toFixed(2))
    console.log(`${name}: ~${peakMb} MB over baseline`)
    entries.push({ name, unit: 'MB', value: peakMb })
  }
  return entries
}

async function main() {
  const caminho = await loadCaminho()
  const flows = createFlows(caminho)
  const taskTimeMs = Number(process.env.BENCHMARK_TIME_MS ?? 1_000)
  const bench = new Bench({ time: taskTimeMs, warmupTime: 300 })

  bench.add('pipe: 10k items, 3 sync steps', flows.pipeFlow)
  bench.add('pipe with onStep loggers: 10k items, 3 sync steps', flows.pipeFlowWithLoggers)
  bench.add('batch: 10k items, maxSize 50', flows.batchFlow)
  bench.add('parallel: 10k items, 2 branches', flows.parallelFlow)
  bench.add('backpressure: 10k items, maxItemsFlowing 100', flows.backpressureFlow)
  bench.add('reduce: 10k items', flows.reduceFlow)
  bench.add('nested flows: 500 parents x 20 children', flows.nestedFlow)

  await bench.run()
  console.table(bench.table())

  // Use median (p50) throughput to reduce noise from GC pauses and OS jitter.
  const throughput: BenchmarkEntry[] = bench.tasks.map((task) => {
    const median = task.result?.state === 'completed' ? task.result.throughput.p50 : 0
    return {
      name: task.name,
      unit: 'ops/sec',
      value: Number(median.toFixed(2)),
    }
  })

  const peakHeap = await collectPeakHeap(flows)

  const outputPath = process.env.BENCHMARK_OUTPUT
  if (outputPath) {
    writeFileSync(outputPath, JSON.stringify({ throughput, peakHeap }, null, 2))
    console.log(`\nResults written to ${outputPath}`)
  }
}

main()
