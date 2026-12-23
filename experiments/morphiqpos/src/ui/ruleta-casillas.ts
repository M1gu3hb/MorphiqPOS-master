// Las cuentas de una rueda que se repite: en qué casilla cae.

export const mod = (a: number, n: number) => ((a % n) + n) % n
/** El paso que se puede elegir más cercano a donde iba a quedar una rueda que se repite cada `vuelta`. Sin ninguno, `null`. */
export function masCerca(a: number, vuelta: number, puede: (paso: number) => boolean): number | null {
  const r = Math.round(a)
  const lado = a >= r ? 1 : -1
  for (let i = 0; i <= vuelta; i++) for (const p of i ? [r + i * lado, r - i * lado] : [r]) if (puede(mod(p, vuelta))) return p
  return null
}
