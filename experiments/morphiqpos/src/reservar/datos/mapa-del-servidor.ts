import type { MapaDeReservas, MesaDelSalon, PlanoDeReservas } from '@morphiqpos/contracts'

import type { Mesa } from '~/data/acomodo'
import { mapaDelMotor } from '~/data/mapa-del-motor'
import { esBarra, traducirSalon } from '~/site/datos/traducir'

import { planoDe } from './plano'
import type { Plano } from './tipos'

// EL MAPA DE UN NEGOCIO, PARA DIBUJARLO EN LA PÁGINA: el mismo que ve el restaurante (site/datos/mapa-vivo.ts), con las mesas que se
// dan en línea y nada de lo que pasa en ellas. Se baja sólo si ahí se escoge la mesa en el mapa.

/** De lo que pasa en la mesa no llega nada: todas se dibujan igual. */
const SIN_NADIE = {
  nombre: null, estado: 'libre', cuentaId: null, unidaA: null, personas: 0, ocupadaDesde: null, consumoCentavos: 0, atiende: null,
  deFijo: null, llamada: null, reserva: null, enLinea: [], fuera: null, cuentaEnMesa: false,
} as unknown as Omit<MesaDelSalon, keyof MapaDeReservas['mesas'][number]>

export function planoDelServidor({ mapa, plano }: { mapa: MapaDeReservas; plano: PlanoDeReservas }): Plano {
  const salon = { pisos: mapa.pisos, zonas: mapa.zonas, mesas: mapa.mesas.map((m) => ({ ...SIN_NADIE, ...m })) }
  const vista = traducirSalon(salon, { ahora: 0, yo: '' })
  const porNumero = new Map(vista.mesas.map((m) => [m.n, m]))
  const vistas = new Map<string, Mesa>([...vista.ids].map(([n, id]) => [id, porNumero.get(n)!]))
  const entero = planoDe(mapaDelMotor(salon, { piso: 'piso', seccion: 'salon', atiende: () => 0, vistas, esBarra }))
  const seDan = new Map(plano.mesas.map((m) => [m.id, m.nombre]))
  const mesas = entero.mesas.flatMap((m) => (seDan.has(m.id) ? [{ ...m, nombre: seDan.get(m.id)! }] : []))
  const zonas = entero.zonas.filter((z) => mesas.some((m) => m.zona === z.id))
  return { pisos: entero.pisos.filter((p) => zonas.some((z) => z.piso === p.id)), zonas, mesas }
}
