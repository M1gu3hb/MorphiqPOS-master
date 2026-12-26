import { useSyncExternalStore } from 'react'

import { COMISION_EJEMPLO } from '~/data/caja'
import { CAJAS_DE_FABRICA, leerCajas, mismasCajas, montoDeCaja, type CajaDelNegocio, type CajasDelNegocio, type Reglas } from '~/data/cajas'

import { MOTOR } from './datos/encendido'

// Las cajas del negocio y las reglas de su dinero, como están guardadas en este equipo. Aquí sólo se leen y se guardan: lo
// que se les puede hacer está en site/reglas-caja.ts, que ya sabe de turnos. Este archivo no: de aquí sale el ejemplo con
// el que empieza la sesión.

export const CLAVE_DE_CAJAS = 'morphiqpos-cajas'
/** Con cuáles empieza este aparato: las de fábrica, con la comisión de la terminal de la demostración. Con el motor, ninguna hasta que lleguen. */
export const CAJAS_AL_EMPEZAR: CajasDelNegocio = MOTOR ? { ...CAJAS_DE_FABRICA, cajas: [], montoCentavos: 0 } : { ...CAJAS_DE_FABRICA, reglas: { ...CAJAS_DE_FABRICA.reglas, comision: COMISION_EJEMPLO } }

function leer(): CajasDelNegocio {
  // Con el motor las sabe el servidor: lo que haya guardado este aparato es de la demostración.
  if (MOTOR) return CAJAS_AL_EMPEZAR
  try {
    return leerCajas(JSON.parse(localStorage.getItem(CLAVE_DE_CAJAS) ?? 'null'), CAJAS_AL_EMPEZAR)
  } catch {
    return CAJAS_AL_EMPEZAR
  }
}
let puestas = leer()
/** Las que este aparato no pudo guardar. */
let sinGuardar: CajasDelNegocio | null = null
/** Las que otra ventana quitó y aquí tienen turno: se ven hasta su corte, pero al guardar no regresan. */
let hastaSuCorte: readonly string[] = []
const oyentes = new Set<() => void>()

/** Todo, en centavos. Con `alCambiarCajas` se sabe cuándo cambia. */
export const cajasGuardadas = () => puestas
export const seGuardaron = () => puestas !== sinGuardar
export function alCambiarCajas(o: () => void) {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
const avisar = () => oyentes.forEach((o) => o())

/** Las pone y las guarda. `false`: se ven, pero este aparato no las pudo guardar. */
export function guardarCajas(c: CajasDelNegocio): boolean {
  puestas = c
  sinGuardar = null
  if (MOTOR) {
    avisar()
    enElMotor?.guarda(c)
    return true
  }
  const yaNo = c.cajas.filter((x) => hastaSuCorte.includes(x.id))
  const van = yaNo.length ? { ...c, cajas: c.cajas.filter((x) => !yaNo.includes(x)), quitadas: [...c.quitadas, ...yaNo] } : c
  try {
    // Si quedan como al empezar no se guardan: así, sin cambios, este aparato queda como nuevo.
    if (mismasCajas(van, CAJAS_AL_EMPEZAR)) localStorage.removeItem(CLAVE_DE_CAJAS)
    else localStorage.setItem(CLAVE_DE_CAJAS, JSON.stringify(van))
  } catch {
    sinGuardar = c
  }
  avisar()
  return seGuardaron()
}

/** Las que contestó el motor (datos/cajas-vivas.ts y datos/cajas-ajustes.ts). No se guardan aquí: son del negocio. `reglas`: a quien no le toca verlas no le llegan. */
export function ponerCajasDelMotor(cajas: readonly CajaDelNegocio[], montoCentavos: number, reglas?: Reglas, quitadas = puestas.quitadas) {
  const nuevas = { cajas, montoCentavos, reglas: reglas ?? puestas.reglas, quitadas }
  // Si quedaron como se ven, son las mismas: el último cambio todavía se puede deshacer.
  if (comoEstan(nuevas) !== comoEstan(puestas)) puestas = nuevas
  sinGuardar = null
  avisar()
}

const comoEstan = (c: CajasDelNegocio) => JSON.stringify([c.cajas.map((x) => [x.id, x.nombre, x.color, x.montoCentavos]), c.montoCentavos, Object.entries(c.reglas).sort(([a], [b]) => (a < b ? -1 : 1)), c.quitadas.map((q) => q.id).sort()])

/** Con el motor, quién guarda lo que se cambia en Cajas (datos/cajas-ajustes.ts). */
type EnElMotor = Readonly<{
  guarda: (c: CajasDelNegocio) => void
  /** ¿Todavía va en camino? */
  falta: () => boolean
  /** El id que el servidor le va a dar a una nueva. */
  suId: (c: CajasDelNegocio) => string
  /** Se entra a Cajas: pide lo suyo. Lo que devuelve va al salir. */
  ver: (alLlegar: () => void, alFallar: (porque: string) => void) => () => void
}>
let enElMotor: EnElMotor | null = null
export const alGuardarCajas = (m: EnElMotor) => void (enElMotor = m)
export const ajustesDelMotor = () => enElMotor
/** Las que se ven aquí y el servidor todavía no tiene: «Reintentar». */
export function noSeGuardaron() {
  sinGuardar = puestas
  avisar()
}

/** Toma las que guardó otra ventana. `seQuedan`: las que aquí no pueden irse, porque tienen un turno abierto. */
export function tomarCajas(seQuedan: (id: string) => boolean) {
  const nuevas = leer()
  const quedan = puestas.cajas.filter((c) => seQuedan(c.id) && !nuevas.cajas.some((n) => n.id === c.id))
  hastaSuCorte = quedan.map((c) => c.id)
  const con = quedan.length ? { ...nuevas, cajas: [...nuevas.cajas, ...quedan], quitadas: nuevas.quitadas.filter((q) => !quedan.some((c) => c.id === q.id)) } : nuevas
  if (mismasCajas(con, puestas)) return
  puestas = con
  sinGuardar = null
  avisar()
}

// ─── Lo que leen las demás pantallas ────────────────────────────────────────

let enPesos: { de: CajasDelNegocio; son: Pick<CajasDelNegocio, 'cajas'> & { monto: number } } | undefined
/** Cuáles hay y con cuánto abren todas, en pesos: como van las cifras del turno y del corte. */
export function cajasDelNegocio() {
  if (enPesos?.de !== puestas) enPesos = { de: puestas, son: { cajas: puestas.cajas, monto: puestas.montoCentavos / 100 } }
  return enPesos.son
}
export const useCajasDelNegocio = () => useSyncExternalStore(alCambiarCajas, cajasDelNegocio)
export const reglasDeCaja = () => puestas.reglas
/** Con cuánto abre una, en centavos. */
export const conCuantoAbre = (id: string | null) => montoDeCaja(puestas, id)
/** «Barra», aunque ya se haya quitado. Sin caja a la mano (la vitrina, un turno viejo), «Caja». */
export const nombreDeCaja = (id: string | null) => [...puestas.cajas, ...puestas.quitadas].find((c) => c.id === id)?.nombre ?? 'Caja'
