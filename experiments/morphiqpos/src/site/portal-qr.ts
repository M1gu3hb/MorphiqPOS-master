import { useSyncExternalStore } from 'react'

import { CATEGORIAS, type Categoria } from '~/data/menu'
import type { Hex } from '~/portal/colores'
import { CLAVE_CONFIG } from '~/portal/datos/almacen'
import { cartaDelMenu } from '~/portal/datos/carta'
import { leerAjustes, leerColores } from '~/portal/datos/esquema'
import type { Ajustes } from '~/portal/datos/tipos'
import { leerEstilo, type Guardado } from '~/portal/estilos'

import { guardaPuestoEnElMotor, oyePuesto, puestoDelMotor } from './datos/puesto-del-motor'
import { enEsteAparato } from './en-este-aparato'

// LO QUE EL NEGOCIO ELIGIÓ PARA SU PORTAL. Vive donde lo lee el teléfono del cliente (`CLAVE_CONFIG`): al guardar aquí, los
// que están abiertos cambian. Con el motor, en el servidor (datos/puesto-del-motor.ts). Se guarda sólo lo que se tocó: si en otra ventana cambiaron otra cosa, no se pierde.

export type Colores = Partial<Record<Categoria, Hex>>
export type Puesto = { guardado: Guardado; colores: Colores; puede: Ajustes }

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Lo que cambió de `antes` a `nuevo`, puesto encima de lo que hay ahora. */
export function encima(hay: Puesto, antes: Puesto, nuevo: Puesto): Puesto {
  const tocado = Object.fromEntries((Object.keys(nuevo.puede) as (keyof Ajustes)[]).filter((k) => !igual(antes.puede[k], nuevo.puede[k])).map((k) => [k, nuevo.puede[k]]))
  return {
    guardado: igual(antes.guardado, nuevo.guardado) ? hay.guardado : nuevo.guardado,
    colores: igual(antes.colores, nuevo.colores) ? hay.colores : nuevo.colores,
    puede: { ...hay.puede, ...tocado },
  }
}

const guardado = enEsteAparato<Puesto>(CLAVE_CONFIG, (crudo) => {
  const x = (crudo ?? {}) as Record<keyof Puesto, unknown>
  return { guardado: leerEstilo(x.guardado), colores: leerColores(x.colores), puede: leerAjustes(x.puede) }
})
const useDelMotor = () => useSyncExternalStore(oyePuesto, puestoDelMotor, puestoDelMotor)
export const usePuesto: () => Puesto = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useDelMotor : guardado.usa
/** Pone lo nuevo y lo guarda. `false`: se ve aquí, pero este aparato no lo dejó guardar. */
export const guardaPuesto = (antes: Puesto, nuevo: Puesto): boolean => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? guardaPuestoEnElMotor(antes, nuevo) : guardado.guarda((hay) => encima(hay, antes, nuevo)))

/** Las secciones que tienen algo a la venta, en el orden de la carta, con cuántos platillos. */
export function seccionesDeLaCarta(): readonly { id: Categoria; nombre: string; platillos: number }[] {
  const carta = cartaDelMenu()
  return CATEGORIAS.map((c) => ({ ...c, platillos: carta.filter((p) => p.categoria === c.id).length })).filter((s) => s.platillos)
}
