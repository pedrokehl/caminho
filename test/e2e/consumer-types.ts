import {
  fromArray,
  fromGenerator,
  fromValue,
  fromFn,
  type BatchConfig,
  type Caminho,
  type CaminhoOptions,
  type ParallelStep,
  type ValueBag,
  type PipeParams,
  type BatchParams,
  type PipeGenericParams,
  type ReduceParams,
  type FilterPredicate,
  type OnStepStartedParams,
  type OnStepFinishedParams,
  type FromArrayParams,
  type FromGeneratorParams,
  type fromValueParams,
  type FromFnParams,
} from 'caminho'

type IsExactly<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false

export type ExportedTypes = [
  BatchConfig,
  Caminho,
  CaminhoOptions,
  ParallelStep<{ n: number }>,
  ValueBag,
  PipeParams,
  BatchParams,
  PipeGenericParams,
  ReduceParams<number>,
  FilterPredicate,
  OnStepStartedParams,
  OnStepFinishedParams,
  FromArrayParams,
  FromGeneratorParams,
  fromValueParams,
  FromFnParams,
]

// Proves exported flows emit clean declarations without TS4094 on private class fields
export const exportedFlow = fromArray({ items: [1, 2, 3], provides: 'n' })
  .pipe({ fn: (bag) => bag.n * 2, provides: 'double' })

export async function consumeTypedFlow(options?: CaminhoOptions): Promise<number> {
  const base = fromArray({ items: [1, 2, 3], provides: 'n' }, options)
    .pipe({ fn: (bag) => bag.n * 2, provides: 'double' })
    .filter({ fn: (bag) => bag.double > 2 })
    .parallel([
      { fn: (bag) => `n-${bag.n}`, provides: 'label' },
      { fn: async (bag) => bag.n % 2 === 0, provides: 'even' },
    ])
    .pipe({
      fn: (bags) => bags.map((bag) => bag.double + 1),
      batch: { maxSize: 2, timeoutMs: 100 },
      provides: 'inc',
    })

  const result = await base
    .reduce({ fn: (acc, bag) => acc + bag.inc, seed: 0, provides: 'sum', keep: ['label'] })
    .run()

  const resultTypeIsExact: IsExactly<typeof result, { label: string, sum: number }> = true
  void resultTypeIsExact

  // Compile-only negative checks against published declarations
  void (() => {
    base.reduce({
      fn: (acc, bag) => acc + bag.inc,
      seed: 0,
      provides: 'sum',
      // @ts-expect-error invalid keep key on closed bag
      keep: ['nonExistent'],
    })
  })

  return result.sum
}

export async function consumeInitialBagFlow(): Promise<{ manufacturer: string, car: string }> {
  async function* generateCars(initialBag: { manufacturer: string }) {
    yield `${initialBag.manufacturer}-1`
  }

  const genFlow = fromGenerator({ fn: generateCars, provides: 'car' })
  const fnFlow = fromFn({ fn: async (bag: { manufacturer: string }) => `${bag.manufacturer}-fn`, provides: 'car' })
  await fromValue({ item: 1, provides: 'v' }).run()

  const pipeStep: PipeParams = { fn: (bag) => bag.v, provides: 'copy' }
  const dynamicStep: PipeGenericParams = pipeStep
  const untypedFlow: Caminho = fromValue({ item: 1, provides: 'v' })
  await untypedFlow.pipe(dynamicStep).run()

  void (() => {
    // @ts-expect-error initialBag is required by fromGenerator
    genFlow.run()
    // @ts-expect-error initialBag is required by fromFn
    fnFlow.run()
  })

  const fromGen = await genFlow.run({ manufacturer: 'subaru' })
  const fromFnResult = await fnFlow.run({ manufacturer: 'honda' })
  const typesMatch: IsExactly<typeof fromGen, typeof fromFnResult> = true
  void typesMatch

  return fromFnResult.car ? fromGen : fromFnResult
}
