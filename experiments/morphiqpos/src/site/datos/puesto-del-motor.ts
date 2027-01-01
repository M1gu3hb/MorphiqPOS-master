import type { PortalDelNegocio } from '@morphiqpos/contracts'

import type { Categoria } from '~/data/menu'
import { aspectoDeAlla, guardadoParaAlla, secciones, type Secciones } from '~/portal/datos/traducir'
import { DE_FABRICA, type Ajustes } from '~/portal/datos/tipos'
import { avisar } from '~/ui/aviso'

import { personaActual } from '../persona'
import { encima, type Puesto } from '../portal-qr'
import { comando } from './comandos/comando'
import { esDeGesto, NoSePudo } from './gesto'
import { FalloMotor, pedir, SIN_RESPUESTA } from './motor'

// «PORTAL QR», GUARDADO EN EL MOTOR: encenderlo, qué se puede hacer desde el teléfono, el diseño y los colores. Es lo mismo que lee el
// teléfono del comensal. La pantalla lo cambia al instante; aquí se manda sólo lo que quedó distinto, junto y de uno en uno.

/** Lo que se toca seguido va en un solo envío (ms). */
const JUNTA = 600
const APAGADO: Puesto = { guardado: { diseno: 'color', cambios: {} }, colores: {}, puede: { ...DE_FABRICA, encendido: false } }

type Llegado = Readonly<{ puesto: Puesto; version: number; s: Secciones }>
let llegado: Llegado | null = null
/** Lo que se cambió aquí y el servidor todavía no tiene, y de quién es: con la sesión de otra persona ni se ve ni sale. */
let mio: Readonly<{ de: string; puesto: Puesto }> | null = null
/** Por qué no se puede ver, si contestó que no. */
let porque: string | null = null
let nada = APAGADO
let pedidas = 0
let puestas = 0

const oyen = new Set<() => void>()
export function oyePuesto(f: () => void) {
  oyen.add(f)
  return () => void oyen.delete(f)
}
const avisa = () => oyen.forEach((f) => f())

const lo = () => (mio && mio.de === personaActual()?.id ? mio.puesto : null)
export const puestoDelMotor = (): Puesto => lo() ?? llegado?.puesto ?? nada
export const llegoElPuesto = () => llegado !== null
/** Ya se guardó alguna vez. Nulo: en este aparato no se ha abierto. */
export const yaSeGuardoElPuesto = () => (llegado ? llegado.version > 0 : null)
export const porqueNoHayPuesto = () => porque
/** Falta que salga algo: el vigía lo repite. */
export const faltaElPuesto = () => lo() !== null

function llego(d: PortalDelNegocio) {
  const s = secciones(d.secciones)
  llegado = { puesto: { ...aspectoDeAlla(d, s), puede: d.puede }, version: d.version, s }
  porque = null
}

export async function traerPuesto(sola = false): Promise<void> {
  if (lo()) return void (await guarda())
  const turno = ++pedidas
  try {
    const { datos } = await pedir<PortalDelNegocio>('portal-del-negocio', {}, { sola })
    if (turno < puestas || lo()) return
    puestas = turno
    llego(datos)
  } catch (e) {
    if (!(e instanceof FalloMotor) || e.codigo === SIN_RESPUESTA || llegado) throw e
    porque = e.message
    nada = { ...APAGADO }
  }
  avisa()
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
type Cambios = Readonly<{ guardado?: object; puede?: Partial<Omit<Ajustes, 'porcentajes'>>; colores?: Readonly<Record<string, string | null>> }>
/** Sólo lo que cambió: lo que otra persona tocó mientras tanto no se le regresa. */
export function loDistinto({ puesto: a, s }: Llegado, b: Puesto): Cambios {
  const puede = Object.fromEntries((Object.keys(b.puede) as (keyof Ajustes)[]).filter((k) => k !== 'porcentajes' && !igual(a.puede[k], b.puede[k])).map((k) => [k, b.puede[k]]))
  const ids = [...new Set([...Object.keys(a.colores), ...Object.keys(b.colores)])] as Categoria[]
  const colores = Object.fromEntries(ids.filter((c) => a.colores[c] !== b.colores[c] && s.alla.has(c)).map((c) => [s.alla.get(c)!, b.colores[c] ?? null]))
  return {
    ...(!igual(a.guardado, b.guardado) && { guardado: guardadoParaAlla(b.guardado, s) }),
    ...(Object.keys(puede).length > 0 && { puede }),
    ...(Object.keys(colores).length > 0 && { colores }),
  }
}

const fijar = /* @__PURE__ */ comando('fijarPortal', {
  ruta: 'fijar-portal',
  nombre: 'portal.fijar_ajustes',
  arma: (version: number, cambios: Cambios) => ({ sobre: 'portal', cuerpo: { version, ...cambios }, si: 'El portal quedó guardado', no: 'El portal no se guardó', contesta: (d) => llego(d as PortalDelNegocio) }),
  luego: () => undefined,
})

async function mandar(): Promise<void> {
  const van = mio
  if (!llegado || !van || !lo()) return
  const cambios = loDistinto(llegado, van.puesto)
  if (Object.keys(cambios).length) await fijar(llegado.version, cambios)
  // Lo que se siguió cambiando mientras iba sale en el que sigue.
  if (mio === van) mio = null
  avisa()
}

let cola: Promise<void> = Promise.resolve()
let yaDicho = false
async function guarda(): Promise<void> {
  const va = cola.then(mandar)
  cola = va.catch(() => undefined)
  try {
    await va
    yaDicho = false
  } catch (e) {
    if (!esDeGesto(e)) throw e
    if (e instanceof NoSePudo && e.codigo === SIN_RESPUESTA) {
      if (!yaDicho) avisar({ titulo: 'Todavía no se guarda', detalle: 'No hay conexión. Deja abierta esta página: se guarda solo en cuanto vuelva.', tono: 'alerta' })
      yaDicho = true
      return
    }
    // Dijo que no, o no se sabe: se ve lo que de verdad hay, y se dice por qué.
    mio = null
    avisa()
    avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta' })
    await traerPuesto().catch(() => undefined)
  }
}

let reloj = 0
export function guardaPuestoEnElMotor(antes: Puesto, nuevo: Puesto): boolean {
  const de = personaActual()?.id
  if (!de || !llegado) return false
  mio = { de, puesto: encima(puestoDelMotor(), antes, nuevo) }
  avisa()
  window.clearTimeout(reloj)
  reloj = window.setTimeout(() => void guarda(), JUNTA)
  return true
}
