import { fromFn, fromGenerator, fromValue } from '../../src'
import { sleep } from '../mocks/sleep'
import { getNumberOfItemsFlowing } from '../mocks/caminhoInternals'
import { getNumberedArray } from '../mocks/array.mock'
import { getMockedGenerator, getThrowingGenerator } from '../mocks/generator.mock'

describe('Error Handling', () => {
  test('Should pass "generator" error to run call stack', async () => {
    const caminho = fromGenerator({ fn: getThrowingGenerator(new Error('Generator error')), provides: 'generatedData' })
    await expect(caminho.run()).rejects.toMatchObject({ message: 'Generator error' })
  })

  test('Should pass "generator with backpressure" error to run call stack', async () => {
    const onStepFinished = jest.fn()
    const options = { maxItemsFlowing: 1, onStepFinished }
    const throwingGenerator = getThrowingGenerator(new Error('Generator error'))
    const caminho = fromGenerator({ fn: throwingGenerator, provides: 'generatedData' }, options)
    await expect(caminho.run()).rejects.toMatchObject({ message: 'Generator error' })
  })

  test('Should pass "pipe" error to run call stack', async () => {
    const operator = jest.fn().mockRejectedValue(new Error('Operator error'))
    const caminho = fromGenerator({ fn: getMockedGenerator([1, 2]), provides: 'number' })
      .pipe({ fn: operator })

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Operator error' })
  })

  test('Should pass "batch" error to run call stack', async () => {
    const operator = jest.fn().mockRejectedValue(new Error('Operator error'))
    const caminho = fromGenerator({ fn: getMockedGenerator([1, 2]), provides: 'number' })
      .pipe({ fn: operator, batch: { maxSize: 10, timeoutMs: 1 } })

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Operator error' })
  })

  test('Should pass "parallel" error to run call stack', async () => {
    const operator = jest.fn().mockRejectedValue(new Error('Operator error'))
    const caminho = fromGenerator({ fn: getMockedGenerator([1, 2]), provides: 'number' })
      .parallel([{ fn: operator }])

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Operator error' })
  })

  test('Should pass "filter" error to run call stack', async () => {
    const caminho = fromGenerator({ fn: getMockedGenerator([1, 2]), provides: 'number' })
      .filter({ fn: () => { throw new Error('Filter error') } })

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Filter error' })
  })

  test('Should pass "reduce" error to run call stack', async () => {
    const caminho = fromGenerator({ fn: getMockedGenerator([1, 2]), provides: 'number' })
      .reduce({
        fn: () => { throw new Error('Reduce error') },
        seed: 0,
        provides: 'doesntMatter',
      })

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Reduce error' })
  })

  test('Should not interfere with the backpressure when error happens', async () => {
    const operator = jest.fn().mockRejectedValueOnce(new Error('Operator error')).mockResolvedValue(null)
    const caminho = fromGenerator({ fn: getMockedGenerator([1, 2]), provides: 'number' }, { maxItemsFlowing: 1 })
      .pipe({ fn: operator })

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Operator error' })
    expect(getNumberOfItemsFlowing(caminho)).toBe(0)
  })

  test('Should run the generator cleanup when an error happens while waiting for capacity', async () => {
    let cleanedUp = false
    async function* generator() {
      try {
        for (let i = 0; i < 10; i += 1) {
          yield i
        }
      } finally {
        cleanedUp = true
      }
    }

    const caminho = fromGenerator({ fn: generator, provides: 'number' }, { maxItemsFlowing: 1 })
      .pipe({ fn: () => { throw new Error('Operator error') } })

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Operator error' })
    await sleep(1)
    expect(cleanedUp).toBe(true)
  })

  test('Should not underflow items flowing if generator finishes after a downstream error', async () => {
    let markTrailingFetchStarted!: () => void
    const trailingFetchStarted = new Promise<void>((resolve) => { markTrailingFetchStarted = resolve })
    let resolveTrailingFetch!: () => void

    async function* generator() {
      yield 1
      markTrailingFetchStarted()
      await new Promise<void>((resolve) => { resolveTrailingFetch = resolve })
    }

    const caminho = fromGenerator({ fn: generator, provides: 'number' }, { maxItemsFlowing: 2 })
      .pipe({
        fn: async () => {
          await trailingFetchStarted
          throw new Error('Downstream error')
        },
      })

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Downstream error' })
    resolveTrailingFetch()
    await new Promise((resolve) => { setImmediate(resolve) })
    expect(getNumberOfItemsFlowing(caminho)).toBe(0)
  })

  test('Should pass "fromFn" error to run call stack', async () => {
    const caminho = fromFn({ fn: () => { throw new Error('fromFn error') }, provides: 'value' })
    await expect(caminho.run()).rejects.toMatchObject({ message: 'fromFn error' })
  })

  test('Should pass step error to run call stack on a fromValue flow', async () => {
    const caminho = fromValue({ item: 1, provides: 'value' })
      .pipe({ fn: () => { throw new Error('Step error') } })

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Step error' })
  })

  test('Should not keep account for the pending items in the flow after an error', async () => {
    const operator = jest.fn()
      .mockImplementationOnce(() => sleep(1))
      .mockImplementationOnce(() => sleep(1))
      .mockImplementationOnce(() => sleep(1))
      .mockRejectedValueOnce(new Error('Operator error'))

    const generator = getMockedGenerator(getNumberedArray(10))

    const caminho = fromGenerator({ fn: generator, provides: 'number' }, { maxItemsFlowing: 5 })
      .pipe({ fn: operator })

    await expect(caminho.run()).rejects.toMatchObject({ message: 'Operator error' })
    expect(getNumberOfItemsFlowing(caminho)).toBe(0)
  })
})
