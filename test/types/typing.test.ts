import { expectTypeOf } from 'expect-type'
import {
  fromArray,
  fromFn,
  fromGenerator,
  fromValue,
  type BatchConfig,
  type BatchParams,
  type Caminho,
  type ParallelStep,
  type PipeGenericParams,
  type PipeParams,
  type ReduceParams,
  type ValueBag,
} from '../../src'

describe('ValueBag typing', () => {
  test('from* entry points type the bag from provides, including readonly arrays', () => {
    const readonlyItems = [1, 2] as const
    expectTypeOf(fromArray({ items: [1, 2], provides: 'n' }).run).returns.resolves.toEqualTypeOf<{ n: number }>()
    expectTypeOf(fromArray({ items: readonlyItems, provides: 'n' }).run)
      .returns.resolves.toEqualTypeOf<{ n: 1 | 2 }>()
    expectTypeOf(fromValue({ item: 'hi', provides: 's' }).run).returns.resolves.toEqualTypeOf<{ s: string }>()

    async function* generate() {
      yield true
    }
    expectTypeOf(fromGenerator({ fn: generate, provides: 'flag' }).run)
      .returns.resolves.toEqualTypeOf<{ flag: boolean }>()

    expectTypeOf(fromFn({ fn: () => 42, provides: 'sync' }).run).returns.resolves.toEqualTypeOf<{ sync: number }>()
    expectTypeOf(fromFn({ fn: async () => 42, provides: 'async' }).run)
      .returns.resolves.toEqualTypeOf<{ async: number }>()
  })

  test('pipe accumulates provides and preserves the bag when provides is omitted', () => {
    const flow = fromArray({ items: [1, 2], provides: 'n' })
      .pipe({ fn: ({ n }) => n * 2, provides: 'double' })
      .pipe({ fn: ({ n, double }) => expectTypeOf(n + double).toBeNumber() })

    expectTypeOf(flow.run).returns.resolves.toEqualTypeOf<{ n: number, double: number }>()
  })

  test('re-providing an existing key replaces its type', () => {
    const flow = fromArray({ items: [1, 2], provides: 'n' })
      .pipe({ fn: ({ n }) => String(n), provides: 'n' })
      .pipe({ fn: (bag) => expectTypeOf(bag.n).toEqualTypeOf<string>() })

    expectTypeOf(flow.run).returns.resolves.toEqualTypeOf<{ n: string }>()
  })

  test('async pipe fn provides the awaited value', () => {
    const flow = fromArray({ items: [1, 2], provides: 'n' })
      .pipe({ fn: async () => new Date(), provides: 'when' })

    expectTypeOf(flow.run).returns.resolves.toEqualTypeOf<{ n: number, when: Date }>()
  })

  test('batch steps handle sync, async, readonly, and non-providing callbacks', () => {
    const batch: BatchConfig = { maxSize: 10, timeoutMs: 5 }

    const syncBatch = fromArray({ items: [1, 2], provides: 'n' })
      .pipe({ fn: (bags) => bags.map(({ n }) => n % 2 === 0), provides: 'even', batch })
    expectTypeOf(syncBatch.run).returns.resolves.toEqualTypeOf<{ n: number, even: boolean }>()

    const asyncReadonlyBatch = fromArray({ items: [1, 2], provides: 'n' })
      .pipe({
        fn: async (bags): Promise<readonly string[]> => bags.map(({ n }) => `${n}`),
        provides: 'label',
        batch,
      })
    expectTypeOf(asyncReadonlyBatch.run).returns.resolves.toEqualTypeOf<{ n: number, label: string }>()

    const noProvidesBatch = fromArray({ items: [1, 2], provides: 'n' })
      .pipe({ fn: (bags) => { void bags }, batch })
      .pipe({ fn: async (bags) => { void bags }, batch })
    expectTypeOf(noProvidesBatch.run).returns.resolves.toEqualTypeOf<{ n: number }>()

    void (() => {
      fromArray({ items: [1, 2], provides: 'n' })
        // @ts-expect-error providing batch step must return an array
        .pipe({ fn: () => 42, provides: 'broken', batch })
      fromArray({ items: [1, 2], provides: 'n' })
        // @ts-expect-error providing batch step cannot return void
        .pipe({ fn: () => {}, provides: 'brokenVoid', batch })
      fromArray({ items: [1, 2], provides: 'n' })
        // @ts-expect-error providing batch step cannot return Promise<void>
        .pipe({ fn: async () => {}, provides: 'brokenAsyncVoid', batch })
    })
  })

  test('exported param types, wide string provides, conditional provides, and union literal provides', () => {
    const pipeStep: PipeParams = { fn: (bag) => bag.n * 2, provides: 'double' }
    const batchStep: BatchParams = {
      fn: (bags) => bags.map((bag) => bag.n + 1),
      batch: { maxSize: 2, timeoutMs: 10 },
      provides: 'inc',
    }
    const genericStep: PipeGenericParams = pipeStep
    const reduceStep: ReduceParams<number> = { fn: (acc, bag) => acc + bag.n, seed: 0, provides: 'sum' }

    const untypedFlow: Caminho = fromArray({ items: [1, 2], provides: 'n' })
    expectTypeOf(untypedFlow.pipe(pipeStep).pipe(batchStep).pipe(genericStep).reduce(reduceStep).run)
      .returns.resolves.toEqualTypeOf<ValueBag>()

    const typedFlow = fromArray({ items: [1, 2], provides: 'n' })
    expectTypeOf(typedFlow.pipe(pipeStep).run).returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(typedFlow.pipe(batchStep).run).returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(typedFlow.pipe(genericStep).run).returns.resolves.toEqualTypeOf<ValueBag>()

    const dynamicKey: string = 'dyn'
    const maybeKey: 'x' | undefined = Math.random() > 0.5 ? 'x' : undefined
    const unionKey: 'a' | 'b' = Math.random() > 0.5 ? 'a' : 'b'

    // Wide string widens safely to ValueBag across entry points and operators
    expectTypeOf(fromArray({ items: [1, 2], provides: dynamicKey }).run).returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(fromValue({ item: 1, provides: dynamicKey }).run).returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(fromFn({ fn: (b: { a: string }) => b.a.length, provides: dynamicKey }).run)
      .returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(typedFlow.pipe({ fn: ({ n }) => Boolean(n), provides: dynamicKey }).run)
      .returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(typedFlow.reduce({ fn: (acc, { n }) => acc + n, seed: 0, provides: dynamicKey, keep: ['n'] }).run)
      .returns.resolves.toEqualTypeOf<ValueBag>()

    // Conditional provides widens safely and still enforces array return on batch
    expectTypeOf(typedFlow.pipe({ fn: ({ n }) => n * 2, provides: maybeKey }).run)
      .returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(typedFlow.parallel([{ fn: ({ n }) => n * 2, provides: maybeKey }]).run)
      .returns.resolves.toEqualTypeOf<ValueBag>()
    const batch: BatchConfig = { maxSize: 2, timeoutMs: 5 }
    expectTypeOf(typedFlow.pipe({ fn: (bags) => bags.map(({ n }) => n), provides: maybeKey, batch }).run)
      .returns.resolves.toEqualTypeOf<ValueBag>()
    void (() => {
      typedFlow
        // @ts-expect-error batch with optional provides still cannot return void
        .pipe({ fn: () => {}, provides: maybeKey, batch })
    })

    // Union literal provides distributes into a union of single-key outcomes
    expectTypeOf(fromArray({ items: [1], provides: unionKey }).run)
      .returns.resolves.toEqualTypeOf<{ a: number } | { b: number }>()
    expectTypeOf(typedFlow.pipe({ fn: ({ n }) => Boolean(n), provides: unionKey }).run)
      .returns.resolves.toEqualTypeOf<{ n: number, a: boolean } | { n: number, b: boolean }>()

    // Dynamic parallel steps widen safely to ValueBag
    expectTypeOf(typedFlow.parallel([{ fn: ({ n }) => Boolean(n), provides: dynamicKey }]).run)
      .returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(typedFlow.parallel([pipeStep]).run).returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(typedFlow.parallel([batchStep]).run).returns.resolves.toEqualTypeOf<ValueBag>()
    expectTypeOf(typedFlow.parallel([genericStep]).run).returns.resolves.toEqualTypeOf<ValueBag>()
    const dynamicSteps: ParallelStep<{ n: number }>[] = [{ fn: ({ n }) => n + 1, provides: 'm' }]
    expectTypeOf(typedFlow.parallel(dynamicSteps).run).returns.resolves.toEqualTypeOf<ValueBag>()
  })

  test('parallel accumulates provides, overwrites existing/duplicate keys, and handles explicit undefined', () => {
    const flow = fromArray({ items: [1, 2], provides: 'n' })
      .parallel([
        { fn: async ({ n }) => n * 2, provides: 'double' },
        { fn: async ({ n }) => `${n}`, provides: 'text' },
        { fn: async () => {} },
        { fn: async () => {}, provides: undefined },
      ])
    expectTypeOf(flow.run).returns.resolves.toEqualTypeOf<{ n: number, double: number, text: string }>()

    const overwritesExisting = fromArray({ items: [1, 2], provides: 'n' })
      .parallel([{ fn: async ({ n }) => `${n}`, provides: 'n' }])
    expectTypeOf(overwritesExisting.run).returns.resolves.toEqualTypeOf<{ n: string }>()

    const overwritesDuplicate = fromArray({ items: [1, 2], provides: 'n' })
      .parallel([
        { fn: async ({ n }) => n * 2, provides: 'dup' },
        { fn: async ({ n }) => `${n}`, provides: 'dup' },
      ])
    expectTypeOf(overwritesDuplicate.run).returns.resolves.toEqualTypeOf<{ n: number, dup: string }>()

    const emptyParallel = fromArray({ items: [1, 2], provides: 'n' }).parallel([])
    expectTypeOf(emptyParallel.run).returns.resolves.toEqualTypeOf<{ n: number }>()
  })

  test('batched parallel branches support sync/async arrays and reject non-array returns', () => {
    const batch: BatchConfig = { maxSize: 10, timeoutMs: 5 }

    const flow = fromArray({ items: [1, 2], provides: 'n' })
      .parallel([
        { fn: (bags) => bags.map(({ n }) => n * 2), provides: 'double', batch },
        { fn: async (bags): Promise<readonly boolean[]> => bags.map(({ n }) => n > 1), provides: 'gt1', batch },
        {
          fn: (bags: { n: number }[]) => bags.map(({ n }) => `${n}`),
          provides: 'inline',
          batch: { maxSize: 5, timeoutMs: 5 },
        },
        { fn: async () => {}, batch },
        { fn: async () => {}, provides: undefined, batch },
      ])
    expectTypeOf(flow.run)
      .returns.resolves.toEqualTypeOf<{ n: number, double: number, gt1: boolean, inline: string }>()

    void (() => {
      fromArray({ items: [1, 2], provides: 'n' })
        .parallel([
          // @ts-expect-error a providing batched parallel branch must return an array
          { fn: async () => 42, provides: 'broken', batch },
        ])
    })

    type ProvidingBranchReturningArray = { fn: (bags: { n: number }[]) => number[], provides: 'ok', batch: BatchConfig }
    type ProvidingBranchReturningValue = { fn: () => number, provides: 'broken', batch: BatchConfig }
    expectTypeOf<ProvidingBranchReturningArray>().toExtend<ParallelStep<{ n: number }>>()
    expectTypeOf<ProvidingBranchReturningValue>().not.toExtend<ParallelStep<{ n: number }>>()
  })

  test('filter preserves the bag type', () => {
    const flow = fromArray({ items: [1, 2], provides: 'n' })
      .filter({ fn: ({ n }) => n > 0 })

    expectTypeOf(flow.run).returns.resolves.toEqualTypeOf<{ n: number }>()
  })

  test('reduce handles omitted/empty/optional/readonly/union keep and constrains keys on closed bags', () => {
    const base = fromArray({ items: [1, 2], provides: 'n' })
      .pipe({ fn: ({ n }) => String(n), provides: 's' })

    expectTypeOf(base.reduce({ fn: (acc, { n }) => acc + n, seed: 0, provides: 'sum' }).run)
      .returns.resolves.toEqualTypeOf<{ sum: number }>()
    expectTypeOf(base.reduce({ fn: (acc, { n }) => acc + n, seed: 0, provides: 'sum', keep: [] }).run)
      .returns.resolves.toEqualTypeOf<{ sum: number }>()
    expectTypeOf(base.reduce({ fn: (acc, { n }) => acc + n, seed: 0, provides: 'sum', keep: ['s'] }).run)
      .returns.resolves.toEqualTypeOf<{ s: string, sum: number }>()
    expectTypeOf(base.reduce({ fn: (acc, { n }) => acc + n, seed: 0, provides: 's', keep: ['s'] }).run)
      .returns.resolves.toEqualTypeOf<{ s: number }>()

    async function* withOptionalAndReadonly(initialBag: { readonly id: string, factor?: number }) {
      yield initialBag.factor ?? 1
    }
    const keptModifiers = fromGenerator({ fn: withOptionalAndReadonly, provides: 'n' })
      .reduce({ fn: (acc, { n }) => acc + n, seed: 0, provides: 'sum', keep: ['id', 'factor'] })
    expectTypeOf(keptModifiers.run)
      .returns.resolves.toEqualTypeOf<{ readonly id: string, factor?: number, sum: number }>()

    type Discriminated = { kind: 'a', val: number } | { kind: 'b', val: string }
    const reducedUnion = fromArray({ items: [1, 2], provides: 'n' })
      .withInitialBag<Discriminated>()
      .reduce({ fn: (acc, { n }) => acc + n, seed: 0, provides: 'sum', keep: ['kind', 'val'] })
    expectTypeOf(reducedUnion.run).returns.resolves.toEqualTypeOf<
      | { kind: 'a', val: number, sum: number }
      | { kind: 'b', val: string, sum: number }
    >()

    void (() => {
      base.reduce({
        fn: (acc, { n }) => acc + n,
        seed: 0,
        provides: 'sum',
        // @ts-expect-error 'nonExistent' is not a key of { n: number, s: string }
        keep: ['nonExistent'],
      })
    })
  })

  test('untyped (ValueBag) flows stay untyped through pipe, parallel, filter, and reduce', async () => {
    async function* generate(initialBag: ValueBag) {
      yield initialBag.seedValue as number
    }

    const untypedEntry = fromGenerator({ fn: generate, provides: 'n' })
    const flow = untypedEntry
      .pipe({ fn: (bag) => bag.n + 1, provides: 'next' })
      .filter({ fn: (bag) => bag.next > 0 })
      .parallel([{ fn: async (bag) => bag.next * 2, provides: 'doubled' }])
      .reduce({ fn: (acc: number, bag) => acc + bag.doubled, seed: 0, provides: 'sum', keep: ['extra'] })

    expectTypeOf(flow.run).returns.resolves.toEqualTypeOf<ValueBag>()

    void (() => {
      // @ts-expect-error withInitialBag is not available when entry point already declared ValueBag
      untypedEntry.withInitialBag<{ a: number }>()
      // @ts-expect-error withInitialBag is not available on ValueBag fromFn either
      fromFn({ fn: (b: ValueBag) => b.x, provides: 'n' }).withInitialBag<{ a: number }>()
    })

    const result = await flow.run({ seedValue: 5, extra: 'kept' })
    expect(result).toEqual({ sum: 12, extra: 'kept' })
  })

  test('typed bags are closed: only declared properties are accessible', async () => {
    const result = await fromArray({ items: [1, 2], provides: 'n' })
      .pipe({
        fn: (bag) => {
          expectTypeOf(bag).toEqualTypeOf<{ n: number }>()
          return bag.n * 2
        },
        provides: 'double',
      })
      .run()

    expectTypeOf(result).toEqualTypeOf<{ n: number, double: number }>()
    expectTypeOf(result).not.toHaveProperty('somethingElse')
  })

  test('declared initialBag types flow bags and enforces run(initialBag) across all operators', async () => {
    async function* generate(initialBag: { factor: number }) {
      yield 1 * initialBag.factor
      yield 2 * initialBag.factor
    }

    const flow = fromGenerator({ fn: generate, provides: 'n' })
      .pipe({
        fn: (bag) => {
          expectTypeOf(bag).toEqualTypeOf<{ factor: number, n: number }>()
          return bag.n * bag.factor
        },
        provides: 'scaled',
      })
      .filter({ fn: ({ scaled }) => scaled > 0 })
      .parallel([{ fn: async ({ n }) => n + 1, provides: 'plusOne' }])

    expectTypeOf(flow.run)
      .returns.resolves.toEqualTypeOf<{ factor: number, n: number, scaled: number, plusOne: number }>()

    const reduced = flow.reduce({
      fn: (acc, { scaled }) => acc + scaled,
      seed: 0,
      provides: 'total',
      keep: ['factor'],
    })

    void (() => {
      // @ts-expect-error initialBag is required when declared on fromGenerator
      flow.run()
      // @ts-expect-error initialBag must match { factor: number }
      flow.run({ wrong: 1 })
      // @ts-expect-error factor must be a number
      flow.run({ factor: 'bad' })
      // @ts-expect-error InitialBag requirement survives reduce()
      reduced.run()
    })

    const result = await reduced.run({ factor: 10 })
    expect(result).toEqual({ factor: 10, total: 300 })
  })

  test('fromFn enforces typed initialBag, distributes union initialBag, and overwrites colliding keys', async () => {
    const fnFlow = fromFn({
      fn: async (bag: { id: string, value: string }) => Number(bag.value),
      provides: 'value',
    })

    expectTypeOf(fnFlow.run).returns.resolves.toEqualTypeOf<{ id: string, value: number }>()

    const unionFlow = fromFn({
      fn: async (bag: { a: number } | { b: string }) => ('a' in bag ? bag.a : bag.b.length),
      provides: 'len',
    })
      .pipe({ fn: ({ len }) => len * 2, provides: 'doubled' })
      .parallel([{ fn: async ({ doubled }) => `${doubled}`, provides: 'label' }])

    expectTypeOf(unionFlow.run).returns.resolves.toEqualTypeOf<
      | { a: number, len: number, doubled: number, label: string }
      | { b: string, len: number, doubled: number, label: string }
    >()

    void (() => {
      // @ts-expect-error initialBag is required when declared on fromFn
      fnFlow.run()
      // @ts-expect-error missing required property 'value'
      fnFlow.run({ id: 'a' })
      // @ts-expect-error union initialBag is required
      unionFlow.run()
    })

    const result = await fnFlow.run({ id: 'a', value: '42' })
    expect(result).toEqual({ id: 'a', value: 42 })
  })

  test('all-optional initialBag keeps run() optional while validating passed arguments', async () => {
    async function* withOptionalProps(initialBag: { factor?: number }) {
      yield initialBag.factor ?? 2
    }
    const optionalPropsFlow = fromGenerator({ fn: withOptionalProps, provides: 'n' })
    expectTypeOf(optionalPropsFlow.run).returns.resolves.toEqualTypeOf<{ factor?: number, n: number }>()
    expect(await optionalPropsFlow.run()).toEqual({ n: 2 })
    expect(await optionalPropsFlow.run({})).toEqual({ n: 2 })
    expect(await optionalPropsFlow.run({ factor: 7 })).toEqual({ factor: 7, n: 7 })

    const optionalWithInitialBag = fromArray({ items: [1, 2], provides: 'n' })
      .withInitialBag<{ factor?: number }>()
      .pipe({ fn: ({ n, factor }) => n * (factor ?? 1), provides: 'scaled' })
    expectTypeOf(optionalWithInitialBag.run)
      .returns.resolves.toEqualTypeOf<{ factor?: number, n: number, scaled: number }>()
    expect(await optionalWithInitialBag.run()).toEqual({ n: 2, scaled: 2 })
    expect(await optionalWithInitialBag.run({ factor: 3 })).toEqual({ factor: 3, n: 2, scaled: 6 })

    void (() => {
      // @ts-expect-error factor must be a number when passed
      optionalPropsFlow.run({ factor: 'bad' })
      // @ts-expect-error factor must be a number when passed
      optionalWithInitialBag.run({ factor: 'bad' })
    })
  })

  test('nested sub-flows enforce required initialBag from parent bag (fromFn and withInitialBag)', async () => {
    const fnSubFlow = fromFn({
      fn: async (bag: { factor: number }) => bag.factor * 10,
      provides: 'result',
    })
    const arraySubFlow = fromArray({ items: [1, 2], provides: 'item' })
      .withInitialBag<{ factor: number }>()
      .reduce({ fn: (acc, { item, factor }) => acc + item * factor, seed: 0, provides: 'sum' })

    const validParent = fromArray({ items: [1, 2], provides: 'factor' })
      .pipe({ fn: fnSubFlow.run, provides: 'subFn' })
      .pipe({ fn: arraySubFlow.run, provides: 'subArr' })
    expectTypeOf(validParent.run).returns.resolves.toEqualTypeOf<{
      factor: number
      subFn: { factor: number, result: number }
      subArr: { sum: number }
    }>()

    void (() => {
      fromArray({ items: [1, 2], provides: 'other' })
        // @ts-expect-error parent bag { other: number } does not satisfy fnSubFlow InitialBag
        .pipe({ fn: fnSubFlow.run, provides: 'sub' })
      fromArray({ items: [1, 2], provides: 'other' })
        // @ts-expect-error parent bag { other: number } does not satisfy arraySubFlow InitialBag
        .pipe({ fn: arraySubFlow.run, provides: 'sub' })
    })

    const result = await validParent.run()
    expect(result).toEqual({ factor: 2, subFn: { factor: 2, result: 20 }, subArr: { sum: 6 } })
  })

  test('untyped initialBag properties stay reachable through an untyped (ValueBag) flow', async () => {
    async function* generate(initialBag: ValueBag) {
      yield initialBag.initial === true
    }

    const result = await fromGenerator({ fn: generate, provides: 'fromInitial' }).run({ initial: true })
    expect(result.fromInitial).toBe(true)
    expect(result.initial).toBe(true)
  })

  test('withInitialBag types initialBag for 0-arg/array/value flows, unions, and only before operators', async () => {
    const arrayFlow = fromArray({ items: [1, 2, 3], provides: 'n' })
      .withInitialBag<{ factor: number, n: string }>()
      .pipe({ fn: ({ n, factor }) => n * factor, provides: 'scaled' })
      .reduce({ fn: (acc, { scaled }) => acc + scaled, seed: 0, provides: 'total', keep: ['factor'] })

    expectTypeOf(arrayFlow.run).returns.resolves.toEqualTypeOf<{ factor: number, total: number }>()

    const unionArrayFlow = fromArray({ items: [1, 2], provides: 'n' })
      .withInitialBag<{ a: number } | { b: string }>()
      .pipe({ fn: ({ n }) => n * 2, provides: 'double' })
      .parallel([{ fn: async ({ double }) => `${double}`, provides: 'label' }])
    expectTypeOf(unionArrayFlow.run).returns.resolves.toEqualTypeOf<
      | { a: number, n: number, double: number, label: string }
      | { b: string, n: number, double: number, label: string }
    >()

    const valueFlow = fromValue({ item: 'WBA123', provides: 'vin' })
      .withInitialBag<{ tenantId: string }>()
      .pipe({ fn: ({ vin, tenantId }) => `${tenantId}:${vin}`, provides: 'key' })

    expectTypeOf(valueFlow.run).returns.resolves.toEqualTypeOf<{ tenantId: string, vin: string, key: string }>()

    async function* generate() {
      yield 2
    }
    const genFlow = fromGenerator({ fn: generate, provides: 'n' })
      .withInitialBag<{ factor: number }>()
      .pipe({ fn: ({ n, factor }) => n * factor, provides: 'scaled' })
    expectTypeOf(genFlow.run).returns.resolves.toEqualTypeOf<{ factor: number, n: number, scaled: number }>()

    const fnFlow = fromFn({ fn: () => 5, provides: 'n' })
      .withInitialBag<{ factor: number }>()
      .pipe({ fn: ({ n, factor }) => n * factor, provides: 'scaled' })
    expectTypeOf(fnFlow.run).returns.resolves.toEqualTypeOf<{ factor: number, n: number, scaled: number }>()

    const untypedArrayFlow = fromArray({ items: [1, 2], provides: 'n' })
      .withInitialBag<ValueBag>()
      .pipe({ fn: (bag) => bag.n + bag.extra, provides: 'sum' })
    expectTypeOf(untypedArrayFlow.run).returns.resolves.toEqualTypeOf<ValueBag>()

    void (() => {
      // @ts-expect-error initialBag is required after withInitialBag
      arrayFlow.run()
      // @ts-expect-error factor must be a number
      arrayFlow.run({ factor: 'bad', n: 'x' })
      // @ts-expect-error tenantId is required after withInitialBag
      valueFlow.run()
      // @ts-expect-error withInitialBag rejects non-object primitives
      fromArray({ items: [1], provides: 'n' }).withInitialBag<string>()
      // @ts-expect-error withInitialBag is not available when fromFn already declared initialBag
      fromFn({ fn: (b: { a: number }) => b.a, provides: 'n' }).withInitialBag<{ b: string }>()
      fromGenerator({ fn: async function* (b: { a: number }) { yield b.a }, provides: 'n' })
        // @ts-expect-error withInitialBag is not available when fromGenerator already declared initialBag
        .withInitialBag<{ b: string }>()
      // @ts-expect-error withInitialBag cannot be called twice
      fromArray({ items: [1], provides: 'n' }).withInitialBag<{ a: number }>().withInitialBag<{ b: string }>()
      // @ts-expect-error withInitialBag is not available after pipe()
      fromArray({ items: [1], provides: 'n' }).pipe({ fn: () => {} }).withInitialBag<{ a: number }>()
      // @ts-expect-error withInitialBag is not available after filter()
      fromArray({ items: [1], provides: 'n' }).filter({ fn: () => true }).withInitialBag<{ a: number }>()
      // @ts-expect-error withInitialBag is not available after parallel()
      fromArray({ items: [1], provides: 'n' }).parallel([]).withInitialBag<{ a: number }>()
      fromArray({ items: [1], provides: 'n' })
        .reduce({ fn: (a) => a, seed: 0, provides: 's' })
        // @ts-expect-error withInitialBag is not available after reduce()
        .withInitialBag<{ a: number }>()
    })

    expect(await arrayFlow.run({ factor: 10, n: 'ignored' })).toEqual({ factor: 10, total: 60 })
    expect(await valueFlow.run({ tenantId: 'acme' })).toEqual({ tenantId: 'acme', vin: 'WBA123', key: 'acme:WBA123' })
    expect(await genFlow.run({ factor: 3 })).toEqual({ factor: 3, n: 2, scaled: 6 })
    expect(await fnFlow.run({ factor: 4 })).toEqual({ factor: 4, n: 5, scaled: 20 })
    expect(await untypedArrayFlow.run({ extra: 5 })).toEqual({ extra: 5, n: 2, sum: 7 })
  })

  test('runtime behavior matches the declared types', async () => {
    const result = await fromArray({ items: [1, 2, 3], provides: 'n' })
      .pipe({ fn: ({ n }) => n * 10, provides: 'tens' })
      .reduce({ fn: (acc, { tens }) => acc + tens, seed: 0, provides: 'total' })
      .run()

    expect(result).toEqual({ total: 60 })
  })
})
