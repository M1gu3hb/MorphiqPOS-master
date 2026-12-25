import { MOVIMIENTOS_CAJA, OTROS_TURNOS, TICKETS_EJEMPLO, TURNO } from '~/data/caja'
import { CAJAS_DE_FABRICA, diaDe } from '~/data/cajas'
import { CLIENTES_EJEMPLO } from '~/data/clientes'
import { comandasIniciales, RONDA_EJEMPLO } from '~/data/cocina'
import { COMANDA_EJEMPLO, MESA_EJEMPLO } from '~/data/menu'
import { SALON_INICIAL } from '~/data/salon'

import { cajasDelNegocio, conCuantoAbre } from '../cajas'
import { prefs, type CajaAlEmpezar } from '../prefs'
import type { EnCaja, Movimiento, OtraCaja, Sesion, Turno } from './estado'

// Con qué abre la demostración: un turno a medias, a las 19:40, con sus mesas, sus comandas y su caja.

/** El turno con el que abre el ejemplo: lo abrió caja a la una, con el fondo de siempre. */
const FONDO_EJEMPLO = MOVIMIENTOS_CAJA[0].monto
const TURNO_EJEMPLO: Turno = { abrio: TURNO.abrio, quien: TURNO.cajera, fondo: FONDO_EJEMPLO, folio: TURNO.folio, ejemplo: 'hoy' }
const MOVIMIENTOS_EJEMPLO: readonly Movimiento[] = MOVIMIENTOS_CAJA.slice(1).map((m, i) => ({ ...m, id: `e${i}` }))

const vacia = (fondoDejado: number | null): EnCaja => ({ turno: null, turnoPrevio: null, fondoDejado, movimientos: [] })
/** La que alguien dejó abierta anoche, con lo que vendió ese día. */
function deAyer(): Turno {
  const ayer = new Date()
  ayer.setDate(ayer.getDate() - 1)
  return { abrio: OTROS_TURNOS[1].abrio, quien: OTROS_TURNOS[1].quien, fondo: FONDO_EJEMPLO, folio: OTROS_TURNOS[1].folio, dia: diaDe(ayer), ejemplo: 'ayer' }
}

const DE_FABRICA = CAJAS_DE_FABRICA.cajas.map((c) => c.id)
/** La de este aparato, y las que tienen otros. Van por su id y no por su lugar: ordenarlas no cambia quién tiene cuál. */
const [LA_DE_AQUI, ...DE_OTROS] = DE_FABRICA.slice(0, 3)

/** Las que tienen otros, cada una con su turno. Las que se añadieron toman los que sobran. */
function enOtrosAparatos(ids: readonly string[], todas: readonly string[]): Record<string, OtraCaja> {
  const sobran = OTROS_TURNOS.filter((_, i) => !todas.includes(DE_FABRICA[i]!))
  const nuevas = todas.filter((id) => !DE_FABRICA.includes(id)).sort()
  return Object.fromEntries(
    ids.flatMap((id) => {
      const suyo = OTROS_TURNOS[DE_FABRICA.indexOf(id)] ?? sobran[nuevas.indexOf(id)]
      if (!suyo) return []
      const { donde, ...turno } = suyo
      return [[id, { ...vacia(null), donde, turno: { ...turno, fondo: FONDO_EJEMPLO } }] as const]
    }),
  )
}

/** Las cajas al abrir la página. */
export function cajasDeEjemplo(como: CajaAlEmpezar): EnCaja & Pick<Sesion, 'aqui' | 'otras'> {
  const ids = cajasDelNegocio().cajas.map((c) => c.id)
  if (como === 'ocupadas') return { ...vacia(null), aqui: null, otras: enOtrosAparatos(ids, ids) }
  const aqui = ids.find((id) => id === LA_DE_AQUI) ?? ids.find((id) => !DE_OTROS.includes(id)) ?? ids[0]!
  const mia = { ...vacia(conCuantoAbre(aqui) / 100), aqui }
  if (como === 'ayer') return { ...mia, turno: deAyer(), otras: {} }
  const otras = enOtrosAparatos(ids.filter((id) => id !== aqui && DE_OTROS.includes(id)), ids)
  return { ...mia, ...(como === 'abierta' && { turno: TURNO_EJEMPLO, movimientos: MOVIMIENTOS_EJEMPLO }), otras }
}

export const EJEMPLO: Sesion = {
  mesas: SALON_INICIAL,
  espera: [
    { id: 'e-1', nombre: 'Familia Ortega', personas: 5, llego: Date.now() - 14 * 60_000 },
    { id: 'e-2', nombre: 'Lucía', personas: 2, llego: Date.now() - 6 * 60_000 },
  ],
  mesa: MESA_EJEMPLO,
  comandas: { [MESA_EJEMPLO]: COMANDA_EJEMPLO.map((l) => ({ ...l, ronda: RONDA_EJEMPLO })) },
  previo: Object.fromEntries(SALON_INICIAL.filter((m) => m.n !== MESA_EJEMPLO).map((m) => [m.n, m.consumo])),
  cocina: comandasIniciales(),
  pagos: TICKETS_EJEMPLO.map((t) => ({ ...t, ejemplo: true, turno: TURNO.folio })),
  ...cajasDeEjemplo(prefs().cajaAlEmpezar),
  descuentos: {},
  cancelaciones: [],
  rebajas: [],
  clientes: CLIENTES_EJEMPLO,
  clienteDe: {},
}
