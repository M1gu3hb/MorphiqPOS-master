import { MOVIMIENTOS_CAJA, OTROS_TURNOS, TICKETS_EJEMPLO, TURNO } from '~/data/caja'
import { diaDe } from '~/data/cajas'
import { CLIENTES_EJEMPLO } from '~/data/clientes'
import { comandasIniciales, RONDA_EJEMPLO } from '~/data/cocina'
import { COMANDA_EJEMPLO, MESA_EJEMPLO } from '~/data/menu'
import { SALON_INICIAL } from '~/data/salon'

import { cajasDelNegocio } from '../cajas'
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

/** Las cajas al abrir la página: la primera es la de este aparato; la segunda y la tercera las tienen otros. */
export function cajasDeEjemplo(como: CajaAlEmpezar): EnCaja & Pick<Sesion, 'aqui' | 'otras'> {
  const { cajas, monto } = cajasDelNegocio()
  const tomada = (i: number): OtraCaja => {
    const { donde, ...turno } = OTROS_TURNOS[i % OTROS_TURNOS.length]!
    return { ...vacia(null), donde, turno: { ...turno, fondo: monto, folio: i < OTROS_TURNOS.length ? turno.folio : `MP-C-${String(209 - i).padStart(4, '0')}` } }
  }
  const quienes = como === 'ocupadas' ? cajas.map((_, i) => i) : como === 'ayer' ? [] : [1, 2]
  const otras = Object.fromEntries(cajas.flatMap((c, i) => (quienes.includes(i) ? [[c.id, tomada(i)] as const] : [])))
  if (como === 'ocupadas') return { ...vacia(null), aqui: null, otras }
  const aqui = cajas[0]!.id
  if (como === 'ayer') return { ...vacia(monto), turno: deAyer(), aqui, otras }
  return { ...vacia(monto), ...(como === 'abierta' && { turno: TURNO_EJEMPLO, movimientos: MOVIMIENTOS_EJEMPLO }), aqui, otras }
}

export const EJEMPLO: Sesion = {
  mesas: SALON_INICIAL,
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
