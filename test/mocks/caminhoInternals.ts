import type { Caminho as CaminhoClass } from '../../src/Caminho'
import type { Caminho } from '../../src'

export function getNumberOfItemsFlowing(caminho: Caminho): number | undefined {
  return (caminho as unknown as CaminhoClass).getNumberOfItemsFlowing()
}
