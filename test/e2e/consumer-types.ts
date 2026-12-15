import {
  fromArray,
  fromGenerator,
  fromValue,
  fromFn,
  type CaminhoOptions,
  type ValueBag,
} from 'caminho'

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
