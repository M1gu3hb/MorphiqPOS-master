import { diaDeSemana, nombreDelMes, numeroDelDia, sumaDias } from './datos/fechas'
import type { Dia, DiaLibre } from './datos/tipos'

export { sumaDias as mas }

/** Un día del calendario. `pasado`: ya pasó, o cae fuera de lo que se puede escoger. */
export type Casilla = Readonly<{ dia: Dia; n: number; hay: DiaLibre['hay'] | 'pasado'; hoy: boolean; /** En el primero de cada mes: «ene». */ mes: string | null }>

/** Semanas corridas de lunes a domingo, desde la de hoy hasta la última que se puede. */
export function semanasDe(libres: readonly DiaLibre[]): readonly (readonly Casilla[])[] {
  if (!libres.length) return []
  const [hoy, ultimo] = [libres[0].dia, libres[libres.length - 1].dia]
  const de = new Map(libres.map((d) => [d.dia, d.hay]))
  const lunes = sumaDias(hoy, -((diaDeSemana(hoy) + 6) % 7))
  const semanas: Casilla[][] = []
  for (let d = lunes; d <= ultimo; d = sumaDias(d, 7))
    semanas.push(
      Array.from({ length: 7 }, (_, i) => {
        const dia = sumaDias(d, i)
        const n = numeroDelDia(dia)
        return { dia, n, hay: de.get(dia) ?? 'pasado', hoy: dia === hoy, mes: n === 1 ? nombreDelMes(dia).slice(0, 3) : null }
      }),
    )
  return semanas
}
