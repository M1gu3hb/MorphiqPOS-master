import { useSyncExternalStore } from 'react'

import { COLORES, DE_FABRICA, generalDe, leerCocina, vaA, type Cocina, type Estacion } from '~/data/estaciones'
import { platillo } from '~/data/menu'

// Las estaciones de la cocina y sus minutos, como están guardados en este equipo. Las lee la configuración, la Cocina de diario
// y la pantalla de cada estación: hay una sola verdad. La voz va aparte, porque es de este aparato y no del negocio.

export const CLAVE_DE_ESTACIONES = 'morphiqpos-estaciones'
const CLAVE_DE_VOZ = 'morphiqpos-voz-de-cocina'

const deAqui = (clave: string): Record<string, unknown> | null => {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? 'null')
  } catch {
    return null
  }
}
const leer = () => leerCocina({ ...deAqui(CLAVE_DE_ESTACIONES), ...deAqui(CLAVE_DE_VOZ) })
let puesta = leer()
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((o) => o())

export const cocinaGuardada = () => puesta
export function alCambiarEstaciones(o: () => void) {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
export const useEstaciones = () => useSyncExternalStore(alCambiarEstaciones, cocinaGuardada)

/** La pone y la guarda. `false`: se ve, pero este aparato no la pudo guardar. */
export function guardarEstaciones(c: Cocina): boolean {
  puesta = c
  let bien = true
  try {
    const { lee, avisa, ...negocio } = c
    // Lo de fábrica no se guarda: así, sin cambios, este aparato queda como nuevo.
    const pon = (clave: string, v: object, fabrica: object) => (JSON.stringify(v) === JSON.stringify(fabrica) ? localStorage.removeItem(clave) : localStorage.setItem(clave, JSON.stringify(v)))
    const { lee: l, avisa: a, ...F } = DE_FABRICA
    pon(CLAVE_DE_ESTACIONES, negocio, F)
    pon(CLAVE_DE_VOZ, { lee, avisa }, { lee: l, avisa: a })
  } catch {
    bien = false
  }
  avisar()
  return bien
}

// Otra ventana la cambió.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== CLAVE_DE_ESTACIONES && e.key !== CLAVE_DE_VOZ) return
    puesta = leer()
    avisar()
  })
}

/** Quién lo prepara. */
export const estacionDe = (platilloId: string) => vaA(puesta, platillo(platilloId))
/** Con su nombre y su color, aunque ya se haya quitado. */
export const laEstacion = (id: string): Estacion => [...puesta.estaciones, ...(puesta.quitadas ?? [])].find((e) => e.id === id) ?? { ...generalDe(puesta), id, color: COLORES[0] }
