import type { Caminho } from '../../src'

export function getNumberOfItemsFlowing(caminho: Caminho): number | undefined {
  return (caminho as unknown as { getNumberOfItemsFlowing(): number | undefined }).getNumberOfItemsFlowing()
}
