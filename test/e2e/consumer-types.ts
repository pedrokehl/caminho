import {
  fromArray,
  fromGenerator,
  fromValue,
  fromFn,
  type Caminho,
  type CaminhoOptions,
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

export type ExportedTypes = [
  Caminho,
  CaminhoOptions,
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

export async function consumeFlow(options?: CaminhoOptions): Promise<ValueBag> {
  const fromArr = await fromArray({ items: [1, 2, 3], provides: 'n' }, options)
    .pipe({ fn: (bag: ValueBag) => bag.n * 2, provides: 'double' })
    .reduce({ fn: (acc: number, bag: ValueBag) => acc + bag.double, seed: 0, provides: 'sum' })
    .run()

  async function* letters() {
    yield 'a'
  }
  await fromGenerator({ fn: letters, provides: 'letter' }).run()
  await fromValue({ item: 1, provides: 'v' }).run()
  await fromFn({ fn: async () => [1], provides: 'items' }).run()

  return fromArr
}
