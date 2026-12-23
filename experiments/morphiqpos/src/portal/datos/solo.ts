import { avisa, termino } from './reglas'
import type { Estado } from './tipos'

// La demostración sin el punto de venta abierto: alguien tiene que confirmar, cocinar y cobrar. Se calcula por el tiempo
// que ha pasado, así que todas las pestañas llegan a lo mismo. Con el punto de venta abierto en este aparato, manda él.

/** Milisegundos desde que se pidió. */
export const SOLO = { confirma: 8_000, empieza: 13_000, cadaUno: 5_000, cobra: 30_000 } as const

export function avanzaSolo(e: Estado, ahora: number): Estado {
  let s = e.estado === 'sin-abrir' ? avisa(e, { que: 'mesa', estado: 'abierta' }, ahora) : e
  s = avisa(s, { que: 'llego', rondas: s.rondas.map((r) => r.id), llama: true, cuenta: true }, ahora)
  for (const r of s.rondas) {
    const t = ahora - r.pidio
    if (t < SOLO.confirma || r.fase === 'listo') continue
    const suyas = s.lineas.filter((l) => l.ronda === r.id).map((l) => l.id)
    const hechas = suyas.slice(0, Math.max(0, Math.floor((t - SOLO.empieza) / SOLO.cadaUno)))
    s = avisa(s, { que: 'parada', ronda: r.id, fase: t < SOLO.empieza ? 'recibido' : hechas.length < suyas.length ? 'encurso' : 'listo', hechas }, ahora)
  }
  return s.cuenta && s.estado === 'abierta' && ahora - s.cuenta.pidio >= SOLO.cobra ? avisa(s, { que: 'mesa', estado: 'pagada' }, ahora) : s
}
/** Falta algo por pasar: vale la pena seguir mirando. */
export const pendienteSolo = (e: Estado) => !termino(e) && (e.estado === 'sin-abrir' || !!e.cuenta || (!!e.llama && !e.llama.llego) || e.rondas.some((r) => r.fase !== 'listo'))
