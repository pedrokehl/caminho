import { fromGenerator } from '../../src'
import { sleep } from '../mocks/sleep'
import { getNumberOfItemsFlowing } from '../mocks/caminhoInternals'
import { getMockedJobGenerator } from '../mocks/generator.mock'
import { type Job } from '../mocks/job.mock'

describe('Backpressure', () => {
  test('Should finish with number of items flowing as 0 with pipe operators', async () => {
    const generatorMock = getMockedJobGenerator(10)
    const saveJob = jest.fn()
    const saveFn = jest.fn()

    const caminho = fromGenerator({ fn: generatorMock, provides: 'job' }, { maxItemsFlowing: 2 })
      .pipe({ fn: saveJob })
      .pipe({ fn: saveFn })

    await caminho.run()

    expect(getNumberOfItemsFlowing(caminho)).toBe(0)
  })

  test('Should finish with number of items flowing as 0 with a reduce operator', async () => {
    const generatorMock = getMockedJobGenerator(10)
    const saveJob = jest.fn()
    const reduceFn = jest.fn().mockImplementation((acc) => acc + 1)
    const saveFn = jest.fn()

    const caminho = fromGenerator({ fn: generatorMock, provides: 'job' }, { maxItemsFlowing: 2 })
      .pipe({ fn: saveJob })
      .reduce({ fn: reduceFn, provides: 'count', seed: 100 })
      .pipe({ fn: saveFn })

    await caminho.run()

    expect(getNumberOfItemsFlowing(caminho)).toBe(0)
  })

  test('Should finish with number of items flowing as 0 with filtering only part of the records', async () => {
    const generatorMock = getMockedJobGenerator(10)
    const saveJob = jest.fn()
    const saveFn = jest.fn()

    const caminho = fromGenerator({ fn: generatorMock, provides: 'job' }, { maxItemsFlowing: 2 })
      .pipe({ fn: saveJob })
      .filter({ fn: ({ job }: { job: Job }) => Number(job.job_id) % 2 === 0 })
      .pipe({ fn: saveFn })

    await caminho.run()

    expect(getNumberOfItemsFlowing(caminho)).toBe(0)
  })

  test('Should never hold more than maxItemsFlowing items with parallel steps of different speeds', async () => {
    const generatorMock = getMockedJobGenerator(10)
    const observedCounts: number[] = []

    const caminho = fromGenerator({ fn: generatorMock, provides: 'job' }, { maxItemsFlowing: 2 })
      .parallel([
        { fn: async () => { await sleep(1) }, name: 'fast' },
        {
          fn: async ({ job }: { job: Job }) => { await sleep(Number(job.job_id) % 3 === 0 ? 15 : 1) },
          name: 'slow',
        },
      ])
      .pipe({ fn: () => { observedCounts.push(getNumberOfItemsFlowing(caminho) as number) } })

    await caminho.run()

    expect(observedCounts).toHaveLength(10)
    expect(Math.max(...observedCounts)).toBeLessThanOrEqual(2)
    expect(getNumberOfItemsFlowing(caminho)).toBe(0)
  })

  test('Should finish with number of items flowing as 0 with filtering all records', async () => {
    const generatorMock = getMockedJobGenerator(10)
    const saveJob = jest.fn()
    const saveFn = jest.fn()

    const caminho = fromGenerator({ fn: generatorMock, provides: 'job' }, { maxItemsFlowing: 2 })
      .pipe({ fn: saveJob })
      .filter({ fn: () => true })
      .pipe({ fn: saveFn })

    await caminho.run()

    expect(getNumberOfItemsFlowing(caminho)).toBe(0)
  })

  test('Should not pull items from the generator ahead of maxItemsFlowing capacity', async () => {
    let produced = 0
    async function* generator() {
      for (let i = 1; i <= 5; i += 1) {
        produced += 1
        yield i
      }
    }

    const resolvers: Array<() => void> = []
    let notifyReachedTwo!: () => void
    const reachedTwo = new Promise<void>((resolve) => { notifyReachedTwo = resolve })

    const caminho = fromGenerator({ fn: generator, provides: 'item' }, { maxItemsFlowing: 2 })
      .pipe({
        fn: () => new Promise<void>((resolve) => {
          resolvers.push(resolve)
          if (resolvers.length === 2) {
            notifyReachedTwo()
          }
        }),
      })

    const runPromise = caminho.run()
    await reachedTwo
    await new Promise((resolve) => { setImmediate(resolve) })

    expect(produced).toBe(2)

    while (produced < 5 || resolvers.length > 0) {
      resolvers.shift()?.()
      await new Promise((resolve) => { setImmediate(resolve) })
    }

    await runPromise
    expect(produced).toBe(5)
    expect(getNumberOfItemsFlowing(caminho)).toBe(0)
  })
})
