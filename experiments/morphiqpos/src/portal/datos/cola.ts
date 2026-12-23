import { leeJson, type Entorno } from './almacen'
import { leerGesto, TOPE } from './esquema'
import type { Gesto } from './tipos'

// Lo que se hizo sin internet: se guarda en orden y sale en orden cuando vuelve. Cada gesto lleva su clave, así que aunque
// salga dos veces cuenta una.

const clave = (yo: string) => `morphiqpos-portal-cola-${yo}`
/** Lo que puede esperar. Llamar o pedir la cuenta no: harían creer que alguien ya sabe. */
export const ESPERA: readonly Gesto['que'][] = ['sumar', 'quitar', 'nombre', 'alergia', 'pedir']

export const enCola = (t: Entorno, yo: string | null): readonly Gesto[] => {
  const x = yo ? leeJson(t.disco, clave(yo)) : null
  return Array.isArray(x) ? x.slice(0, TOPE.intentos).map(leerGesto).filter((g) => g !== null) : []
}
export function ponCola(t: Entorno, yo: string, gestos: readonly Gesto[]) {
  if (gestos.length) t.disco.setItem(clave(yo), JSON.stringify(gestos))
  else t.disco.removeItem(clave(yo))
}
