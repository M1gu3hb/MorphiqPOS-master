import { useSyncExternalStore } from 'react'

import { COLORES, DE_FABRICA, generalDe, leerCocina, vaA, type Cocina, type Estacion } from '~/data/estaciones'
import { platillo } from '~/data/menu'
import { MENU } from '~/data/menus'

import { MOTOR } from './datos/encendido'

// Las estaciones de la cocina y sus minutos, como están guardados en este equipo. Las lee la configuración, la Cocina de diario
// y la pantalla de cada estación: hay una sola verdad. La voz va aparte, porque es de este aparato y no del negocio.

/** Cada carta de muestra guarda las suyas: preparan secciones distintas. */
export const CLAVE_DE_ESTACIONES = MENU ? `morphiqpos-estaciones-${MENU.id}` : 'morphiqpos-estaciones'
const CLAVE_DE_VOZ = 'morphiqpos-voz-de-cocina'

const deAqui = (clave: string): Record<string, unknown> | null => {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? 'null')
  } catch {
    return null
  }
}
// Con el motor, las estaciones y los minutos son del negocio y los manda él; de este aparato sólo es la voz. Mientras llegan, una sola.
const SIN_LLEGAR = { estaciones: [{ id: 'general', nombre: 'Cocina', color: COLORES[1], general: true }] }
const leer = () => leerCocina({ ...(MOTOR ? SIN_LLEGAR : deAqui(CLAVE_DE_ESTACIONES)), ...deAqui(CLAVE_DE_VOZ) })
let puesta = leer()
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((o) => o())

export const cocinaGuardada = () => puesta
export function alCambiarEstaciones(o: () => void) {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
export const useEstaciones = () => useSyncExternalStore(alCambiarEstaciones, cocinaGuardada)

// ── Con el motor (datos/cocina-ajustes.ts) ──
type DelMotor = Readonly<{ /** `false`: se siguió cambiando y va con lo de después. */ guardar: () => Promise<boolean>; traer: () => Promise<void>; soltar: () => void }>
let motor: DelMotor | null = null
export const alGuardarEstaciones = (m: DelMotor) => void (motor = m)
/** Pide lo que Configuración necesita, y al salir suelta lo que no se guardó. En la demostración no hace nada. */
export const traerEstaciones = () => motor?.traer()
export const soltarEstaciones = () => motor?.soltar()
/** Lo del negocio, como lo dijo el servidor. */
export function ponerDelNegocio(n: Partial<Cocina>) {
  const nueva = { ...puesta, ...n }
  if (JSON.stringify(nueva) === JSON.stringify(puesta)) return
  puesta = nueva
  avisar()
}
const sinVoz = ({ lee: _, avisa: __, ...negocio }: Cocina) => JSON.stringify(negocio)

/** La pone y la guarda. `false`: se ve, pero este aparato no la pudo guardar. Con el motor, lo del negocio tarda: una promesa. */
export function guardarEstaciones(c: Cocina): boolean | Promise<boolean> {
  const esDelNegocio = MOTOR && sinVoz(c) !== sinVoz(puesta)
  puesta = c
  let bien = true
  try {
    const { lee, avisa, ...negocio } = c
    // Lo de fábrica no se guarda: así, sin cambios, este aparato queda como nuevo.
    const pon = (clave: string, v: object, fabrica: object) => (JSON.stringify(v) === JSON.stringify(fabrica) ? localStorage.removeItem(clave) : localStorage.setItem(clave, JSON.stringify(v)))
    const { lee: l, avisa: a, ...F } = DE_FABRICA
    if (!MOTOR) pon(CLAVE_DE_ESTACIONES, negocio, F)
    pon(CLAVE_DE_VOZ, { lee, avisa }, { lee: l, avisa: a })
  } catch {
    bien = false
  }
  avisar()
  return esDelNegocio && motor ? motor.guardar() : bien
}

// Otra ventana la cambió.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== CLAVE_DE_ESTACIONES && e.key !== CLAVE_DE_VOZ) return
    const { lee, avisa } = leer()
    puesta = MOTOR ? { ...puesta, lee, avisa } : leer()
    avisar()
  })
}

/** Quién lo prepara. */
export const estacionDe = (platilloId: string) => vaA(puesta, platillo(platilloId))
/** Con su nombre y su color, aunque ya se haya quitado. */
export const laEstacion = (id: string): Estacion => [...puesta.estaciones, ...(puesta.quitadas ?? [])].find((e) => e.id === id) ?? { ...generalDe(puesta), id, color: COLORES[0] }
