import { useSyncExternalStore } from 'react'

import { useEstaciones } from '../estaciones'
import { alCambiarLoPuesto, loPuestoAqui } from './lugar'
import { porqueNoHayPuesto, yaSeGuardoElPuesto } from './puesto-del-motor'
import { useSalon } from './estado'

// LO QUE FALTA CONFIGURAR, con el motor: sale de lo que esta pantalla ya tiene —el negocio, sus mesas, sus estaciones—, sin
// preguntar nada más. Lo que trae un valor de fábrica que sirve (el IVA, los papeles, los sonidos) nunca falta. Mientras algo no
// llega, no se dice que falta.

/** `undefined`: todavía no se sabe. */
export type LoQueSeSabe = Readonly<{ domicilio?: boolean; mesas?: number; estaciones?: number; portal?: boolean }>

/** Los `id` de las secciones, en el orden en que conviene seguir. */
export function loQueFalta({ domicilio, mesas, estaciones, portal }: LoQueSeSabe): readonly string[] {
  return [
    ...(domicilio === false ? ['negocio'] : []),
    ...(mesas === 0 ? ['salon'] : []),
    ...(estaciones === 0 ? ['cocina'] : []),
    // Los códigos se ponen en las mesas: primero ellas.
    ...(portal === false ? ['portal'] : []),
  ]
}
const cuantas = (n: number | undefined, una: string, varias: string) => (n ? `${n} ${n === 1 ? una : varias}` : '')
/** Lo que dice cada sección a un lado de su nombre. */
export const loQueDice = ({ mesas, estaciones }: LoQueSeSabe): Readonly<Record<string, string>> => ({ salon: cuantas(mesas, 'mesa', 'mesas'), cocina: cuantas(estaciones, 'estación', 'estaciones') })

function useLoQueSeSabe(): LoQueSeSabe {
  const puesto = useSyncExternalStore(alCambiarLoPuesto, loPuestoAqui)
  const { mapa, mesas, comandasDelMotor } = useSalon()
  const { estaciones } = useEstaciones()
  // Si aquí se acaba de guardar «Portal QR», no hay que esperar a que el negocio vuelva a contestar.
  const portal = yaSeGuardoElPuesto() ?? (porqueNoHayPuesto() ? null : puesto?.portal)
  return {
    domicilio: puesto?.domicilio,
    mesas: mapa ? mesas.length : undefined,
    estaciones: comandasDelMotor?.llegaron ? estaciones.length : undefined,
    portal: portal ?? undefined,
  }
}

export const portadaDelMotor = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? { useLoQueSeSabe } : null
