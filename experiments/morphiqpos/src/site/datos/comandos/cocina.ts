import type { Comanda, Pieza } from '~/data/cocina'

import { deQuien } from '../../comanda-dice'
import { dejarIr, retener, tocar } from '../cocina-viva'
import { estado } from '../estado'
import { NoSePudo } from '../gesto'
import { porConectar } from './comando'

// Lo que ya llegó a cocina. No usa `comando` como los demás: aquí se toca con la mano mojada y muchas veces seguidas, y sin red se
// sigue cocinando. Cada toque se ve al instante, se guarda en el aparato y se manda en orden (datos/cocina-viva.ts).

const laDe = (id: string) => {
  const c = estado.cocina.find((x) => x.id === id)
  // La puso Orden: cocina todavía no la tiene, o a esta persona no le toca verla. No hay a qué platillos moverles nada.
  if (c && !c.cuenta) throw new NoSePudo(`${deQuien(c)}: no se pudo`, estado.comandasDelMotor?.porque ?? 'La comanda va en camino a cocina. Inténtalo en un momento.', 'EN_CAMINO')
  return c
}
const vivas = (c: Comanda) => c.piezas.filter((p) => p.cantidad > 0)
const ids = (ps: readonly Pieza[]) => ps.map((p) => p.id)

export const cocina = () => ({
  /** «Empezar»: quien la mandó lee «En preparación». Desde una estación, sólo lo suyo que nadie ha tomado. */
  tomarComanda(id: string, estacion?: string) {
    const c = laDe(id)
    if (!c) return
    if (estacion !== undefined) return tocar('en_preparacion', c.cuenta, ids(vivas(c).filter((p) => p.estacion === estacion && !p.empezada)))
    if (!c.vista) tocar('en_preparacion', c.cuenta, ids(vivas(c)))
  },
  alternarPieza(comanda: string, pieza: string) {
    const c = laDe(comanda)
    const p = c?.piezas.find((x) => x.id === pieza)
    if (!c || !p) return
    if (p.hecha) return tocar('regresa', c.cuenta, [pieza])
    retener(comanda)
    tocar('listo', c.cuenta, [pieza])
  },
  terminarPiezas(comanda: string, piezas: readonly string[]) {
    const c = laDe(comanda)
    if (!c) return
    retener(comanda)
    tocar('listo', c.cuenta, ids(vivas(c).filter((p) => piezas.includes(p.id) && !p.hecha)))
  },
  darseEnterado(comanda: string, pieza: string) {
    tocar('enterado', laDe(comanda)?.cuenta, [pieza])
  },
  /** Al pase, con lo que le falte. Si ya estaba todo, sólo deja de verse aquí. */
  sacarComanda(id: string) {
    const c = laDe(id)
    dejarIr(id)
    if (c) tocar('listo', c.cuenta, ids(vivas(c).filter((p) => !p.hecha)))
  },
  /** Vuelve entera a cocina. */
  regresarComanda(id: string) {
    const c = laDe(id)
    if (c) tocar('regresa', c.cuenta, ids(vivas(c).filter((p) => p.hecha)))
  },
  /** Deshacer «Sale»: vuelve lo que faltaba. Si ya no faltaba nada, vuelve entera. */
  restaurarComanda(antes: Comanda): boolean {
    const c = laDe(antes.id)
    if (!c?.salio || c.servida) return false
    const faltaban = ids(antes.piezas.filter((p) => !p.hecha))
    const vuelven = vivas(c).filter((p) => p.hecha && (faltaban.length === 0 || faltaban.includes(p.id)))
    tocar('regresa', c.cuenta, ids(vuelven))
    return true
  },
  /** Ya está en la mesa. Lo que sigue en el fuego se sirve cuando salga. */
  servirComanda(id: string) {
    const c = laDe(id)
    if (c && !c.servida) tocar('entregado', c.cuenta, ids(vivas(c).filter((p) => p.hecha)))
  },
  /** El servidor ya sabe que la mesa pagó con esto en el fuego: la comanda llega marcada. */
  saleAlCobrar: (_id: string) => undefined,
  // Son de la cocina simulada de la demostración: con el motor nadie las llama.
  ...porConectar('entraComanda', 'falloEnvio', 'llegoComanda', 'llegoSinAvisar'),
})
