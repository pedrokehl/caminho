import type { ValueBag, PipeGenericParams, PipeGenericParamsProvides } from '../types'

export function getNewValueBag(oldValueBag: ValueBag, toProvide: string, newValue: unknown) {
  return { ...oldValueBag, [toProvide]: newValue }
}

function isPipeParamsProvides(pipeParams: PipeGenericParams): pipeParams is PipeGenericParamsProvides {
  return !!pipeParams.provides
}

type ProvidableEntry = { pipeParams: PipeGenericParamsProvides, branchIndex: number }

export function buildValueBagAccumulator(pipesParams: PipeGenericParams[]) {
  // The branch index must be preserved: the provided value has to be read
  // from the output of the branch that actually produced it.
  const providableEntries: ProvidableEntry[] = pipesParams
    .map((pipeParams, branchIndex) => ({ pipeParams, branchIndex }))
    .filter((entry): entry is ProvidableEntry => isPipeParamsProvides(entry.pipeParams))

  return function getAccumulatedParallelBag(baseBag: ValueBag, valueBags: ValueBag[]) {
    const accumulated = { ...baseBag }
    for (let i = 0; i < providableEntries.length; i += 1) {
      const { pipeParams, branchIndex } = providableEntries[i]
      accumulated[pipeParams.provides] = valueBags[branchIndex][pipeParams.provides]
    }
    return accumulated
  }
}
