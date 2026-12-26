import type { Rol as Puesto } from '@morphiqpos/contracts'
import { useSyncExternalStore } from 'react'

import { deCorto, equipo, LARGO_PIN, nombreLimpio, type Persona as DeEjemplo, type Rol } from '~/data/personal'
import { DADOS, puedeDar, type PuestoDado } from '~/data/puestos-del-equipo'

import { devolverEquipo, PUESTOS as SE_DICE, useEquipo } from './equipo'
import { personaActual } from './persona'
import { cajasVivas } from './reglas-caja'
import { consumoDe, sesion } from './sesion'

// LAS PERSONAS DEL EQUIPO, EN VIVO (P10). DE EJEMPLO: guarda en este aparato, junto al equipo de siempre (site/equipo.ts), para
// que el PIN nuevo sirva en la entrada. Con el motor lo sustituye datos/personas-vivas.ts, con los mismos nombres; cuál de los dos
// es lo escoge datos/personas.ts, y a ése llama la pantalla. Se deshace el último cambio, uno solo.
// Un PIN sólo sale de aquí al darlo, o al verlo con el PIN de quien mira, si es dueño o administración: nunca viaja en la lista.

export type Persona = Readonly<{
  id: string
  nombre: string
  corto: string
  puesto: Puesto
  conPin: boolean
  /** Cuándo entró por última vez. Nulo: nunca. */
  ultima: number | null
  esYo: boolean
  /** Si quien mira la puede cambiar: administración no toca a quien es dueño ni a otra administración. */
  seCambia: boolean
}>
export type PersonasVivas = Readonly<{
  personas: readonly Persona[]
  /** A las que se dio de baja: su historia sigue y pueden volver. `seCambia`: con el motor, si quien está puede regresarla; sin él, lo dice `doy`. */
  yaNoEstan: readonly (Pick<Persona, 'id' | 'nombre' | 'puesto'> & Partial<Pick<Persona, 'seCambia'>>)[]
  /** Qué puestos da quien está mirando. */
  doy: readonly PuestoDado[]
  /** Quien es dueño o administración ve el PIN de quien puede cambiar. Falso: la pantalla sólo ofrece «Cambiar». */
  veoPin: boolean
  puedeDeshacer: boolean
  /** `false`: el cambio se ve, pero no se pudo guardar. */
  guardado: boolean
  /** Por qué no se pueden ver. Entonces no viene nadie. */
  porque?: string
}>
/** `faltaPin`: lleva el PIN de quien lo hace, y no venía. */
export type No = Readonly<{ ok: false; porque: string; faltaPin?: true }>
export type Salio<Mas> = Readonly<{ ok: true }> & Mas
export type Hecho<Mas = unknown> = Promise<Salio<Mas> | No>
type Bien = { ok: true }

const CLAVE = 'morphiqpos-personas'
const ROL: Readonly<Record<PuestoDado, Rol>> = { mesero: 'mesero', cajero: 'caja', cocina: 'cocina', gerente: 'duena', administrador: 'duena', dueno: 'duena' }
const PUESTO: Readonly<Record<Rol, PuestoDado>> = { mesero: 'mesero', caja: 'cajero', cocina: 'cocina', duena: 'dueno' }
const DIA = 86_400_000
/** Lo que el equipo de ejemplo no guarda. */
type Suyo = Readonly<{ puesto?: PuestoDado; ultima?: number | null }>
type DeMas = Readonly<{ suyo: Readonly<Record<string, Suyo>>; bajas: readonly DeEjemplo[] }>

function leer(): DeMas {
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as DeMas | null
    if (x && typeof x.suyo === 'object' && Array.isArray(x.bajas)) return x
  } catch {
    // Lo que no se puede leer no cuenta.
  }
  return { suyo: {}, bajas: [] }
}
let demas = /* @__PURE__ */ leer()
let guardado = true
let ultimo: { equipo: readonly DeEjemplo[]; demas: DeMas; de: string | undefined } | null = null
const oyentes = new Set<() => void>()

const puestoDe = (p: DeEjemplo): PuestoDado => demas.suyo[p.id]?.puesto ?? PUESTO[p.rol]
const yo = () => personaActual()
const miPuesto = (): PuestoDado => {
  const p = yo()
  return p ? puestoDe(equipo().find((x) => x.id === p.id) ?? p) : 'dueno'
}
const alcanzo = (p: DeEjemplo) => p.id === yo()?.id || puedeDar(miPuesto()).includes(puestoDe(p))
/** Lo deshace sólo quien lo hizo. */
const seDeshace = () => ultimo !== null && ultimo.de === yo()?.id
const ultimaDe = (p: DeEjemplo) => {
  const { ultima } = demas.suyo[p.id] ?? {}
  if (ultima !== undefined) return ultima
  // En el ejemplo, quien no tiene hora de entrada descansa desde hace unos días.
  return Date.now() - (p.entro ? 0 : 3 * DIA)
}

const veoPin = () => puedeDar(miPuesto()).length > 0

let foto: { de: unknown[]; son: PersonasVivas } | undefined
export function personasVivas(): PersonasVivas | null {
  const de = [equipo(), demas, guardado, ultimo, yo()]
  if (!foto || foto.de.some((x, i) => x !== de[i])) {
    const personas = equipo().map((p): Persona => ({ id: p.id, nombre: p.nombre, corto: p.corto, puesto: puestoDe(p), conPin: p.pin !== '', ultima: ultimaDe(p), esYo: p.id === yo()?.id, seCambia: alcanzo(p) }))
    const yaNoEstan = demas.bajas.map((p) => ({ id: p.id, nombre: p.nombre, puesto: puestoDe(p) }))
    foto = { de, son: { personas, yaNoEstan, doy: puedeDar(miPuesto()), veoPin: veoPin(), puedeDeshacer: seDeshace(), guardado } }
  }
  return foto.son
}
/** Nulo: todavía no llegan. */
export function usePersonas() {
  useEquipo()
  return useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => void oyentes.delete(o)
  }, personasVivas)
}

const no = (porque: string): No => ({ ok: false, porque })
function guardar(personas: readonly DeEjemplo[], mas: DeMas) {
  demas = mas
  guardado = true
  devolverEquipo(personas)
  try {
    localStorage.setItem(CLAVE, JSON.stringify(mas))
  } catch {
    guardado = false
  }
  oyentes.forEach((o) => o())
}
/** Lo que ya pidió el PIN no se deshace de un toque: sería la forma de saltárselo. */
function cambiar(personas: readonly DeEjemplo[], mas: DeMas = demas, conPin = false): Bien {
  ultimo = conPin ? null : { equipo: equipo(), demas, de: yo()?.id }
  guardar(personas, mas)
  return { ok: true }
}
const con = (id: string, que: Partial<DeEjemplo>) => equipo().map((p) => (p.id === id ? { ...p, ...que } : p))
const suyoDe = (id: string, que: Suyo): DeMas => ({ ...demas, suyo: { ...demas.suyo, [id]: { ...demas.suyo[id], ...que } } })
const quien = (id: string) => equipo().find((p) => p.id === id)
const YA_NO = no('Esa persona ya no está en el equipo.')

// ─── El PIN ─────────────────────────────────────────────────────────────────

const libre = (pin: string, menos?: string) => !equipo().some((p) => p.pin === pin && p.id !== menos)
/** 1111, 1234 y 4321 se adivinan: no se proponen ni se dejan poner. */
const facil = (pin: string) => new Set(pin).size === 1 || '0123456789'.includes(pin) || '9876543210'.includes(pin)
function unoLibre(): string {
  for (;;) {
    const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** LARGO_PIN).padStart(LARGO_PIN, '0')
    if (!facil(pin) && libre(pin)) return pin
  }
}
/** El que piden, si se puede; sin pedir ninguno, uno libre. */
function elegido(pin: string | undefined, menos?: string): string | No {
  if (pin === undefined) return unoLibre()
  if (!new RegExp(`^\\d{${LARGO_PIN}}$`).test(pin)) return no(`Son ${LARGO_PIN} números.`)
  if (facil(pin)) return no('Ése se adivina. Prueba otro.')
  // Sin decir de quién: sería enseñar un PIN ajeno.
  return libre(pin, menos) ? pin : no('Ése no se puede. Prueba otro.')
}
const soyYo = (pin: string) => quien(yo()?.id ?? '')?.pin === pin
const NO_ES_TUYO = no('Ese PIN no es el tuyo')
const autorizo = () => yo()?.corto ?? ''
const NO_TE_TOCA = no('Eso lo cambia quien es dueño.')
/** Si no se puede, por qué. `puestos`: el que deja y el que toma; si alguno manda, hace falta el PIN de quien lo hace. */
function impide(puestos: readonly PuestoDado[], conMiPin: string | undefined): No | null {
  if (conMiPin === undefined) return puestos.some((p) => DADOS[p].manda) ? no('Falta tu PIN.') : null
  return soyYo(conMiPin) ? null : NO_ES_TUYO
}
/** Sin nadie que sea dueño, ya nadie podría dar ese puesto. */
const esLaUltima = (p: DeEjemplo) => puestoDe(p) === 'dueno' && !equipo().some((x) => x.id !== p.id && puestoDe(x) === 'dueno')
const LA_ULTIMA = no('Alguien tiene que poder todo. Dale antes ese puesto a otra persona.')

// ─── Lo que se hace ─────────────────────────────────────────────────────────

const nombreBien = (nombre: string) => {
  const limpio = nombreLimpio(nombre)
  return limpio.length >= 2 && limpio.length <= 40 ? limpio : null
}
const repetido = (nombre: string, menos?: string) => equipo().some((p) => p.id !== menos && p.nombre.toLocaleLowerCase('es') === nombre.toLocaleLowerCase('es'))

let serie = 0
/** Alguien nuevo. Contesta su PIN: se enseña una vez, para decírselo. Nulo: ya está, pero no hay PIN que decirle. `conMiPin`: si va a mandar. */
export async function anadirPersona({ nombre, puesto, conMiPin }: { nombre: string; puesto: PuestoDado; conMiPin?: string }): Hecho<{ id: string; pin: string | null; autorizo: string }> {
  const limpio = nombreBien(nombre)
  if (!limpio) return no('Escribe su nombre.')
  if (repetido(limpio)) return no('Ya hay alguien con ese nombre. Ponle su apellido.')
  if (!puedeDar(miPuesto()).includes(puesto)) return NO_TE_TOCA
  const falta = impide([puesto], conMiPin)
  if (falta) return falta
  const id = `p-${Date.now().toString(36)}-${++serie}`
  const pin = unoLibre()
  const nueva: DeEjemplo = { id, nombre: limpio, ...deCorto(limpio), rol: ROL[puesto], puesto: SE_DICE[ROL[puesto]], pin }
  return { ...cambiar([...equipo(), nueva], suyoDe(id, { puesto, ultima: null }), conMiPin !== undefined), id, pin, autorizo: autorizo() }
}
export async function ponerNombre(id: string, nombre: string): Hecho {
  const limpio = nombreBien(nombre)
  if (!limpio) return no('Escribe su nombre.')
  if (repetido(limpio, id)) return no('Ya hay alguien con ese nombre.')
  const p = quien(id)
  if (!p) return YA_NO
  return alcanzo(p) ? cambiar(con(id, { nombre: limpio, ...deCorto(limpio) })) : NO_TE_TOCA
}
/** `conMiPin`: si el puesto que deja o el que toma manda. */
export async function ponerPuesto(id: string, puesto: PuestoDado, conMiPin?: string): Hecho<{ autorizo: string }> {
  const p = quien(id)
  if (!p) return YA_NO
  if (id === yo()?.id) return no('Tu propio puesto no lo puedes cambiar.')
  if (!alcanzo(p) || !puedeDar(miPuesto()).includes(puesto)) return NO_TE_TOCA
  if (puesto !== 'dueno' && esLaUltima(p)) return LA_ULTIMA
  const falta = impide([puestoDe(p), puesto], conMiPin)
  if (falta) return falta
  return { ...cambiar(con(id, { rol: ROL[puesto], puesto: SE_DICE[ROL[puesto]] }), suyoDe(id, { puesto }), conMiPin !== undefined), autorizo: autorizo() }
}
/** Le da otro PIN: el que se escriba o uno libre. El de antes deja de entrar. */
export async function darPin(id: string, { pin, conMiPin }: { pin?: string; conMiPin?: string } = {}): Hecho<{ pin: string | null; autorizo: string }> {
  const p = quien(id)
  if (!p) return YA_NO
  if (!alcanzo(p)) return NO_TE_TOCA
  const falta = impide([puestoDe(p)], conMiPin)
  if (falta) return falta
  const nuevo = elegido(pin, id)
  if (typeof nuevo !== 'string') return nuevo
  return { ...cambiar(con(id, { pin: nuevo }), demas, conMiPin !== undefined), pin: nuevo, autorizo: autorizo() }
}
/** Quien es dueño o administración, con el suyo, y sólo de quien puede cambiar. Queda registrado. */
export async function verPin(id: string, conMiPin: string): Hecho<{ pin: string | null; autorizo: string }> {
  const p = quien(id)
  if (!p) return YA_NO
  if (!veoPin() || !alcanzo(p)) return NO_TE_TOCA
  if (!soyYo(conMiPin)) return NO_ES_TUYO
  return { ok: true, pin: p.pin, autorizo: autorizo() }
}
/** Ya no entra. Su historia se queda. `mesas`: las que atendía y ahora son de todos. `conMiPin`: con el motor, si manda. */
export async function bajaPersona(id: string, conMiPin?: string): Hecho<{ mesas: number; autorizo: string }> {
  const p = quien(id)
  if (!p) return YA_NO
  if (id === yo()?.id) return no('No te puedes dar de baja.')
  if (!alcanzo(p)) return NO_TE_TOCA
  if (esLaUltima(p)) return LA_ULTIMA
  if (conMiPin !== undefined && !soyYo(conMiPin)) return NO_ES_TUYO
  const suya = cajasVivas().cajas.find((c) => c.turno && [p.nombre, p.corto].includes(c.turno.quien))
  if (suya) return no(`Primero hay que cerrar su caja, ${suya.nombre}.`)
  const s = sesion()
  const mesas = p.mesero === undefined ? 0 : s.mesas.filter((m) => m.mesero === p.mesero && m.unidaCon === undefined && consumoDe(s, m.n) > 0).length
  return { ...cambiar(equipo().filter((x) => x.id !== id), { ...demas, bajas: [p, ...demas.bajas] }), mesas, autorizo: autorizo() }
}
/** Regresa con su puesto y un PIN nuevo: el de antes ya lo pudo ver alguien más. `conMiPin`: si manda. */
export async function regresaPersona(id: string, conMiPin?: string): Hecho<{ pin: string | null; autorizo: string }> {
  const p = demas.bajas.find((x) => x.id === id)
  if (!p) return no('Ya está en el equipo.')
  if (!alcanzo(p)) return NO_TE_TOCA
  const falta = impide([puestoDe(p)], conMiPin)
  if (falta) return falta
  const pin = unoLibre()
  return { ...cambiar([...equipo(), { ...p, pin }], { ...demas, bajas: demas.bajas.filter((x) => x.id !== id) }, conMiPin !== undefined), pin, autorizo: autorizo() }
}
export async function deshacerPersonas(): Hecho {
  if (!ultimo || !seDeshace()) return no('No hay nada que deshacer.')
  const { equipo: antes, demas: mas } = ultimo
  ultimo = null
  guardar(antes, mas)
  return { ok: true }
}
export async function reintentarPersonas(): Hecho {
  guardar(equipo(), demas)
  return guardado ? { ok: true } : no('Sigue sin guardarse.')
}
