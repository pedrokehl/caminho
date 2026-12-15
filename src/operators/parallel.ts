import { map, Observable, share } from 'rxjs'
import type { PipeGenericParams, ValueBag } from '../types'
import { buildValueBagAccumulator } from '../utils/valueBag'
import { type OperatorApplier } from './helpers/operatorHelpers'

// Symbol-keyed so it survives the object spreads performed by pipe/batch steps.
const PARALLEL_ITEM_ID = Symbol('caminhoParallelItemId')

type PendingEntry = { baseBag: ValueBag, valueBags: ValueBag[], received: number }

export function parallel(params: PipeGenericParams[], operatorAppliers: OperatorApplier[]): OperatorApplier {
  const getAccumulatedBag = buildValueBagAccumulator(params)
  const branchCount = operatorAppliers.length

  // This function is invoked once per run, so the pending map is per-run.
  return function parallelOperatorApplier(observable: Observable<ValueBag>) {
    let itemIdSequence = 0
    const pending = new Map<number, PendingEntry>()

    const tagged$ = observable.pipe(
      map((valueBag: ValueBag) => {
        const itemId = itemIdSequence++
        pending.set(itemId, { baseBag: valueBag, valueBags: new Array(branchCount), received: 0 })
        return { ...valueBag, [PARALLEL_ITEM_ID]: itemId }
      }),
      share(),
    )

    const branches = operatorAppliers.map((applier) => applier(tagged$))
    return joinBranches(branches, pending, getAccumulatedBag)
  }
}

/**
 * Branches emit in completion order, not input order, so results cannot be paired positionally (e.g. with zip).
 * Instead, emissions are grouped by their item id and emitted once every branch has produced the item.
 */
function joinBranches(
  branches: Observable<ValueBag>[],
  pending: Map<number, PendingEntry>,
  getAccumulatedBag: (baseBag: ValueBag, valueBags: ValueBag[]) => ValueBag,
): Observable<ValueBag> {
  return new Observable<ValueBag>((subscriber) => {
    const branchCount = branches.length
    if (branchCount === 0) {
      subscriber.complete()
      return undefined
    }
    let remaining = branchCount

    function onBranchEmission(branchIndex: number, valueBag: ValueBag) {
      const itemId = valueBag[PARALLEL_ITEM_ID]
      const entry = pending.get(itemId) as PendingEntry
      entry.valueBags[branchIndex] = valueBag
      entry.received += 1

      if (entry.received === branchCount) {
        pending.delete(itemId)
        subscriber.next(getAccumulatedBag(entry.baseBag, entry.valueBags))
      }
    }

    function onBranchComplete() {
      remaining -= 1
      if (remaining === 0) {
        subscriber.complete()
      }
    }

    const subscriptions = branches.map((branch$, branchIndex) => branch$.subscribe({
      next: (valueBag) => onBranchEmission(branchIndex, valueBag),
      error: (err) => subscriber.error(err),
      complete: onBranchComplete,
    }))

    return () => {
      pending.clear()
      subscriptions.forEach((subscription) => subscription.unsubscribe())
    }
  })
}
