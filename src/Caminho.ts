import { from, lastValueFrom, tap } from 'rxjs'

import type {
  ValueBag,
  PipeGenericParams,
  CaminhoOptions,
  Loggers,
  Caminho as CaminhoInterface,
  InitialCaminho,
  PipeParamsProvides,
  PipeParamsNoProvides,
  BatchParamsProvides,
  BatchParamsNoProvides,
  DynamicPipeParams,
  ParallelStep,
  ParallelResult,
  Provided,
  ReduceKeepKey,
  TypedReduceParams,
  ReducedBag,
  RunArgs,
  WithInitialBag,
  MergedInitialBag,
} from './types'
import type { FromGeneratorParams } from './from'

import { wrapGenerator, wrapGeneratorWithBackPressure } from './operators/generator'
import { pipe } from './operators/pipe'
import { batch } from './operators/batch'
import { parallel } from './operators/parallel'
import { reduce, type ReduceParams } from './operators/reduce'
import { filter, type FilterPredicate } from './operators/filter'

import {
  applyOperator,
  isBatch,
  type OperatorApplier,
  type OperatorApplierWithRunId,
} from './operators/helpers/operatorHelpers'
import { type PendingDataControl, PendingDataControlInMemory } from './utils/PendingDataControl'

import { getOnStepFinished } from './utils/onStepFinished'
import { getOnStepStarted } from './utils/onStepStarted'
import { generateId } from './utils/generateId'

type Generator = (initialBag: ValueBag, runId: string) => AsyncGenerator<ValueBag>

export class Caminho<Bag = ValueBag, InitialBag = ValueBag> implements InitialCaminho<Bag, InitialBag> {
  private generator: Generator
  private operators: OperatorApplierWithRunId[] = []
  private pendingDataControl?: PendingDataControl

  constructor(generatorParams: FromGeneratorParams, private options?: CaminhoOptions) {
    this.addOperatorApplier = this.addOperatorApplier.bind(this)
    this.run = this.run.bind(this)

    if (options?.maxItemsFlowing) {
      this.pendingDataControl = new PendingDataControlInMemory()
    }

    this.generator = this.getGenerator(generatorParams)
  }

  public getNumberOfItemsFlowing(): number | undefined {
    return this.pendingDataControl?.size
  }

  public withInitialBag<I>(): CaminhoInterface<WithInitialBag<Bag, I>, MergedInitialBag<InitialBag, I>> {
    return this as unknown as CaminhoInterface<WithInitialBag<Bag, I>, MergedInitialBag<InitialBag, I>>
  }

  public pipe<P extends string, V>(
    params: BatchParamsProvides<Bag, P, V>,
  ): CaminhoInterface<Provided<Bag, P, V>, InitialBag>

  public pipe(params: BatchParamsNoProvides<Bag>): CaminhoInterface<Bag, InitialBag>
  public pipe<P extends string, V>(
    params: PipeParamsProvides<Bag, P, V>,
  ): CaminhoInterface<Provided<Bag, P, Awaited<V>>, InitialBag>

  public pipe(params: PipeParamsNoProvides<Bag>): CaminhoInterface<Bag, InitialBag>
  public pipe(params: DynamicPipeParams<Bag>): CaminhoInterface<ValueBag, InitialBag>
  public pipe(params: PipeGenericParams): CaminhoInterface<ValueBag, InitialBag> {
    const operatorApplier = this.getApplierForPipeOrBatch(params)
    this.addOperatorApplier(() => operatorApplier)
    return this as unknown as CaminhoInterface<ValueBag, InitialBag>
  }

  public parallel<const Steps extends readonly ParallelStep<Bag>[]>(
    steps: Steps,
  ): CaminhoInterface<ParallelResult<Bag, Steps>, InitialBag>

  public parallel(params: PipeGenericParams[]): CaminhoInterface<ValueBag, InitialBag> {
    const operatorAppliers: OperatorApplier[] = params.map((param) => this.getApplierForPipeOrBatch(param))
    const operatorApplier = parallel(params, operatorAppliers)
    this.addOperatorApplier(() => operatorApplier)
    return this as unknown as CaminhoInterface<ValueBag, InitialBag>
  }

  public filter(
    params: { fn: (valueBag: Bag, index: number) => boolean, name?: string },
  ): CaminhoInterface<Bag, InitialBag> {
    const loggers = this.getLoggers(params)
    this.addOperatorApplier(filter(params.fn as FilterPredicate, loggers, this.pendingDataControl))
    return this
  }

  public reduce<P extends string, A, K extends ReduceKeepKey<Bag> = never>(
    reduceParams: TypedReduceParams<Bag, P, A, K>,
  ): CaminhoInterface<ReducedBag<Bag, P, A, K>, InitialBag>

  public reduce<T>(reduceParams: ReduceParams<T>): CaminhoInterface<ValueBag, InitialBag> {
    const loggers = this.getLoggers(reduceParams)
    this.addOperatorApplier(reduce(reduceParams, loggers, this.pendingDataControl))
    return this as unknown as CaminhoInterface<ValueBag, InitialBag>
  }

  public async run(...args: RunArgs<InitialBag>): Promise<Bag> {
    const [initialBag] = args as [ValueBag?]
    const runId = generateId()
    const initial$ = from(this.generator({ ...initialBag }, runId))
    const observable$ = this.operators.reduce((acc, operator) => applyOperator(acc, operator, runId), initial$)

    const finalObservable$ = this.options?.maxItemsFlowing
      ? observable$.pipe(tap(() => (this.pendingDataControl as PendingDataControl).decrement(runId)))
      : observable$

    try {
      return await lastValueFrom(finalObservable$, { defaultValue: initialBag })
    } finally {
      this.pendingDataControl?.destroyBucket(runId)
    }
  }

  private getGenerator(generatorParams: FromGeneratorParams): Generator {
    const loggers = this.getLoggers(generatorParams)
    if (this.options?.maxItemsFlowing) {
      const pendingDataControl = this.pendingDataControl as PendingDataControl
      return wrapGeneratorWithBackPressure(generatorParams, this.options.maxItemsFlowing, pendingDataControl, loggers)
    }

    return wrapGenerator(generatorParams, loggers)
  }

  private addOperatorApplier(operatorApplier: OperatorApplierWithRunId) {
    this.operators.push(operatorApplier)
  }

  private getApplierForPipeOrBatch(params: PipeGenericParams): OperatorApplier {
    return isBatch(params)
      ? batch(params, this.getLoggers(params))
      : pipe(params, this.getLoggers(params))
  }

  private getLoggers(params: { name?: string, fn: { name: string } }): Loggers {
    const stepName = params.name ?? params.fn.name
    const onStepStarted = getOnStepStarted(stepName, this.options?.onStepStarted)
    const onStepFinished = getOnStepFinished(stepName, this.options?.onStepFinished)
    return { onStepFinished, onStepStarted }
  }
}
