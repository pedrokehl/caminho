import {
  fromArray,
  fromGenerator,
  fromValue,
  fromFn,
  type BatchConfig,
  type Caminho,
  type CaminhoOptions,
  type InitialCaminho,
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
  InitialCaminho,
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

// Guards against TS4094/TS4023/TS2411 on exported inferred flows
export const exportedInitialFlow = fromArray({ items: [1, 2, 3], provides: 'n' })
export const exportedFlow = exportedInitialFlow.pipe({ fn: (bag) => bag.n * 2, provides: 'double' })
export const exportedWithInitial = fromArray({ items: [1, 2], provides: 'n' })
  .withInitialBag<{ factor: number }>()
  .parallel([{ fn: ({ n, factor }) => n * factor, provides: 'scaled' }])
  .reduce({ fn: (acc, { scaled }) => acc + scaled, seed: 0, provides: 'sum', keep: ['factor'] })
const dynamicKey: string = 'dyn'
export const exportedDynamicKeyFlow = fromArray({ items: [1, 2], provides: dynamicKey })
  .pipe({ fn: () => 'hi', provides: 'label' })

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

  const fromArrWithInitial = fromArray({ items: [1, 2], provides: 'n' })
    .withInitialBag<{ factor: number }>()
    .pipe({ fn: ({ n, factor }) => n * factor, provides: 'scaled' })
    .reduce({ fn: (acc, { scaled }) => acc + scaled, seed: 0, provides: 'sum', keep: ['factor'] })

  void (() => {
    // @ts-expect-error initialBag is required by fromGenerator
    genFlow.run()
    // @ts-expect-error initialBag is required by fromFn
    fnFlow.run()
    // @ts-expect-error initialBag is required by withInitialBag
    fromArrWithInitial.run()
    // @ts-expect-error withInitialBag is only available right after from*
    exportedFlow.withInitialBag<{ factor: number }>()
  })

  const arrInitialResult = await fromArrWithInitial.run({ factor: 3 })
  const arrInitialExact: IsExactly<typeof arrInitialResult, { factor: number, sum: number }> = true
  void arrInitialExact
  void arrInitialResult

  const fromGen = await genFlow.run({ manufacturer: 'subaru' })
  const fromFnResult = await fnFlow.run({ manufacturer: 'honda' })
  const typesMatch: IsExactly<typeof fromGen, typeof fromFnResult> = true
  void typesMatch

  return fromFnResult.car ? fromGen : fromFnResult
}
