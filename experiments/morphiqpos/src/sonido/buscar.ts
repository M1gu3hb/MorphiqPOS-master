import { MOMENTO_IDS, MOMENTOS, type MomentoId } from '~/momentos'
import { enPalabras } from '~/site/buscar-ajustes'

import { BIBLIOTECA, ESTANTES, type Receta } from './biblioteca'
import { FAMILIA_IDS, FAMILIAS, sonidosDe, type Familia } from './mapa'

// ELEGIR ENTRE TODOS LOS SONIDOS: los que le quedan a un momento, el buscador y la forma que se dibuja al oírlo.

/** Los que le quedan a un momento: los de la familia puesta primero y luego los de las otras. */
export function leQuedan(id: MomentoId, familia: Familia): Receta[] {
  const orden = [familia, ...FAMILIA_IDS.filter((f) => f !== familia)]
  return [...new Set(orden.flatMap((f) => [sonidosDe(f)[id].receta, ...sonidosDe(f)[id].otros]))]
}

export type Estante = Readonly<{ familia: Familia; recetas: readonly Receta[] }>
const TODO: readonly Estante[] = FAMILIA_IDS.map((familia) => ({ familia, recetas: ESTANTES[familia] }))

/** El nombre que trae de su biblioteca, si aquí se le dice de otra forma. */
const original = (r: Receta) => ('original' in BIBLIOTECA[r] ? BIBLIOTECA[r].original : '')

/** Con qué palabras se encuentra cada uno: su nombre (el de aquí y el de su biblioteca), cómo suena, su familia y los momentos en los que ya se usa. */
let indice: Map<Receta, { nombre: string[]; otras: string[] }> | null = null
function hacerIndice() {
  const sirve = new Map<Receta, string[]>()
  for (const f of FAMILIA_IDS) for (const id of MOMENTO_IDS) sirve.set(sonidosDe(f)[id].receta, [...(sirve.get(sonidosDe(f)[id].receta) ?? []), MOMENTOS[id].titulo])
  return new Map(
    TODO.flatMap(({ familia, recetas }) =>
      recetas.map((r) => [r, { nombre: enPalabras(`${BIBLIOTECA[r].nombre} ${original(r)}`), otras: enPalabras([BIBLIOTECA[r].nota, FAMILIAS[familia].nombre, ...(sirve.get(r) ?? [])].join(' ')) }] as const),
    ),
  )
}
/** Los que tienen todas las palabras, cada uno en su estante; primero los que la llevan en el nombre. Sin escribir nada, todos. */
export function buscarSonidos(pedido: string): readonly Estante[] {
  const pedidas = enPalabras(pedido)
  if (!pedidas.length) return TODO
  indice ??= hacerIndice()
  const de = indice
  const vale = (r: Receta) => {
    const { nombre, otras } = de.get(r)!
    const puntos = pedidas.map((p) => (nombre.some((n) => n.startsWith(p)) ? 2 : otras.some((o) => o.startsWith(p)) ? 1 : 0))
    return puntos.includes(0) ? 0 : puntos.reduce((a: number, b) => a + b, 0)
  }
  return TODO.map(({ familia, recetas }) => ({
    familia,
    recetas: recetas
      .map((r) => [r, vale(r)] as const)
      .filter(([, v]) => v > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([r]) => r),
  })).filter((e) => e.recetas.length > 0)
}

/** Debajo de esto no se dibuja nada: 46 dB menos que lo más fuerte. */
const NADA = 0.005
/** La forma de un sonido en `cuantas` barras, de 0 a 1. La raíz levanta la cola, que se oye más de lo que se ve. */
export function formaDe(b: Pick<AudioBuffer, 'length' | 'numberOfChannels' | 'getChannelData'>, cuantas: number): number[] {
  const canales = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c))
  const paso = b.length / cuantas
  const picos = Array.from({ length: cuantas }, (_, k) => {
    let mayor = 0
    for (const c of canales) for (let i = Math.floor(k * paso); i < Math.floor((k + 1) * paso); i++) mayor = Math.max(mayor, Math.abs(c[i]!))
    return mayor
  })
  const tope = Math.max(...picos, 1e-6)
  return picos.map((p) => (p / tope < NADA ? 0 : Math.sqrt(p / tope)))
}
