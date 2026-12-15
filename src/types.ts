import type { BatchParams } from './operators/batch'
import type { PipeParams } from './operators/pipe'
import type { InternalOnStepFinished } from './utils/onStepFinished'
import type { InternalOnStepStarted } from './utils/onStepStarted'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ValueBag = any

export type BatchConfig = {
  /**
  * Defines the maximum number of items that a batch can contain.
  */
  maxSize: number
  /**
  * Time before a batch is dispatched if the maxSize is not achieved before.
  */
  timeoutMs: number
}

type StepCommonParams = {
  /**
  * Name of the step, useful when logging the steps
  */
  name?: string
  /**
  * Concurrency is unlimited by default, it means a step can be run concurrently as many times as the flow produces
  * You can limit the concurrency by using the `maxConcurrency` property.
  */
  maxConcurrency?: number
}

export type PipeParamsProvides<Bag, P extends string, V> = StepCommonParams & {
  provides: P
  batch?: undefined
  fn: (valueBag: Bag) => V
}

export type PipeParamsNoProvides<Bag> = StepCommonParams & {
  provides?: undefined
  batch?: undefined
  fn: (valueBag: Bag) => unknown
}

export type BatchParamsProvides<Bag, P extends string, V> = StepCommonParams & {
  provides: P
  batch: BatchConfig
  fn: (valueBags: Bag[]) => readonly V[] | Promise<readonly V[]>
}

export type BatchParamsNoProvides<Bag> = StepCommonParams & {
  provides?: undefined
  batch: BatchConfig
  fn: (valueBags: Bag[]) => unknown
}

export type DynamicPipeParams<Bag> =
  | (StepCommonParams & { provides?: string, batch?: undefined, fn: (valueBag: Bag) => unknown })
  | (StepCommonParams & {
    provides?: string
    batch: BatchConfig
    fn: (valueBags: Bag[]) => readonly ValueBag[] | Promise<readonly ValueBag[]> | void | Promise<void>
  })

export type ParallelStep<Bag> =
  | (StepCommonParams & {
    provides: string
    batch: BatchConfig
    fn: (valueBags: Bag[]) => readonly ValueBag[] | Promise<readonly ValueBag[]>
  })
  | (StepCommonParams & { provides?: undefined, batch: BatchConfig, fn: (valueBags: Bag[]) => unknown })
  | (StepCommonParams & { provides?: string, batch?: undefined, fn: (valueBag: Bag) => unknown })

type IsAny<T> = 0 extends 1 & T ? true : false
type IsUnknown<T> = IsAny<T> extends true ? false : unknown extends T ? true : false
type Flatten<T> = { [K in keyof T]: T[K] } & {}

/**
 * Starting bag of a flow: keeps untyped (`ValueBag`) when `I` is `any`, starts closed from
 * `provides` when `I` is `unknown` (0-arg entry point), and distributes over `I` otherwise
 * (`provides` overwrites any conflicting key).
 */
export type SeededBag<I, P extends string, V> =
  IsAny<I> extends true ? ValueBag
  : IsUnknown<I> extends true ? Record<P, V>
  : I extends unknown ? Flatten<Omit<I, P> & Record<P, V>>
  : never

/** Providing an existing key replaces its type, matching the runtime overwrite (object spread). */
export type Provided<Bag, P extends string, V> =
  IsAny<Bag> extends true ? ValueBag : Flatten<Omit<Bag, P> & Record<P, V>>

type StepProvidedValue<S> = S extends { batch: BatchConfig, fn: (...args: never[]) => infer R }
  ? (Awaited<R> extends readonly (infer E)[] ? E : unknown)
  : S extends { fn: (...args: never[]) => infer R } ? Awaited<R> : never

// Fold branches left-to-right so duplicate `provides` keys follow runtime last-branch-wins semantics
type MergeParallelSteps<Bag, Steps extends readonly unknown[]> =
  Steps extends readonly [infer Head, ...infer Tail]
    ? MergeParallelSteps<
      Head extends { provides: infer P extends string }
        ? Omit<Bag, P> & Record<P, StepProvidedValue<Head>>
        : Bag,
      Tail
    >
    : Bag

export type ParallelResult<Bag, Steps extends readonly unknown[]> =
  IsAny<Bag> extends true ? ValueBag : Flatten<MergeParallelSteps<Bag, Steps>>

export type ReduceKeepKey<Bag> = IsAny<Bag> extends true ? string : Extract<keyof Bag, string>

export type TypedReduceParams<Bag, P extends string, A, K extends ReduceKeepKey<Bag>> = {
  name?: string
  /**
  * Similar to a callback provided to Array.reduce
  */
  fn: (acc: A, value: Bag, index: number) => A
  /**
  * Properties to keep in the bag after reducing, keep in mind only the last known value is kept
  */
  keep?: readonly K[]
  seed: A
  provides: P
}

export type ReducedBag<Bag, P extends string, A, K extends string> =
  IsAny<Bag> extends true ? ValueBag
  : Flatten<Omit<Pick<Bag, Extract<K, keyof Bag>>, P> & Record<P, A>>

export type RunArgs<InitialBag> =
  IsAny<InitialBag> extends true ? [initialBag?: ValueBag]
  : IsUnknown<InitialBag> extends true ? [initialBag?: ValueBag]
  : Record<never, never> extends InitialBag ? [initialBag?: InitialBag]
  : [initialBag: InitialBag]

export interface Caminho<Bag = ValueBag, InitialBag = ValueBag> {
  getNumberOfItemsFlowing(): number | undefined
  pipe<P extends string, V>(pipeParams: BatchParamsProvides<Bag, P, V>): Caminho<Provided<Bag, P, V>, InitialBag>
  pipe(pipeParams: BatchParamsNoProvides<Bag>): Caminho<Bag, InitialBag>
  pipe<P extends string, V>(
    pipeParams: PipeParamsProvides<Bag, P, V>,
  ): Caminho<Provided<Bag, P, Awaited<V>>, InitialBag>
  pipe(pipeParams: PipeParamsNoProvides<Bag>): Caminho<Bag, InitialBag>
  pipe(pipeParams: DynamicPipeParams<Bag>): Caminho<ValueBag, InitialBag>
  /**
  * Runs each step concurrently for the same item, useful only for asynchronous operations
  * given NodeJS's single-threaded nature. Values are emitted in completion order.
  */
  parallel<const Steps extends readonly ParallelStep<Bag>[]>(
    steps: Steps,
  ): Caminho<ParallelResult<Bag, Steps>, InitialBag>
  filter(filterParams: { fn: (valueBag: Bag, index: number) => boolean, name?: string }): Caminho<Bag, InitialBag>
  reduce<P extends string, A, K extends ReduceKeepKey<Bag> = never>(
    reduceParams: TypedReduceParams<Bag, P, A, K>,
  ): Caminho<ReducedBag<Bag, P, A, K>, InitialBag>
  run(...args: RunArgs<InitialBag>): Promise<Bag>
}

export type PipeGenericParams = PipeParams | BatchParams
export type PipeGenericParamsProvides = PipeGenericParams & { provides: string }

export type OnStepStarted = (params: OnStepStartedParams) => void
export type OnStepFinished = (params: OnStepFinishedParams) => void

export type OnStepStartedParams = {
  name: string
  received: number
  valueBags: ValueBag[]
}

export type OnStepFinishedParams = {
  name: string
  tookMs: number
  emitted: number
  valueBags: ValueBag[]
  error?: Error
}

export type Loggers = { onStepFinished: InternalOnStepFinished; onStepStarted: InternalOnStepStarted }

export type CaminhoOptions = {
  /**
  * Callback to execute for each step execution start.
  * Useful for logging.
  */
  onStepStarted?: OnStepStarted
  /**
  * Callback to execute for each step execution end.
  * Useful for logging.
  */
  onStepFinished?: OnStepFinished
  /**
  * Number of items allowed to be in the flow in any given point in time.
  * Useful for applying backpressure and making sure the flow won't produce data faster than it can consume.
  * Keep in mind the budget is shared between concurrent runs of the same Caminho instance.
  */
  maxItemsFlowing?: number
}
