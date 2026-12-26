import type { PersonaDelEquipo, PersonasDelNegocio, PinDado } from '@morphiqpos/contracts'
import { useSyncExternalStore } from 'react'

import { deCorto, nombreLimpio, type Persona as QuienEntro } from '~/data/personal'
import { seDa, type PuestoDado } from '~/data/puestos-del-equipo'

import { personaActual } from '../persona'
import type { Hecho, No, Persona, PersonasVivas, Salio } from '../personas'
import { comando } from './comandos/comando'
import { conPin, esDeGesto, NoSePudo } from './gesto'
import { traerEquipo } from './mesas-vivas'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'
import { LA_CAMBIAN, soloLaVe } from './puestos'

// EL EQUIPO DEL NEGOCIO, COMO LO TIENE EL SERVIDOR (P10). Los mismos nombres que la demostración (site/personas.ts); la pantalla llama a
// datos/personas.ts. Aquí no se decide nada: quién puede qué, qué PIN está libre y si alguien puede irse lo contesta el servidor.
//
// · Vive en memoria y mientras la misma persona siga dentro. Nada del equipo se escribe en el aparato.
// · UN PIN SÓLO PASA. Viene en la respuesta de darlo o de verlo, se le entrega a quien lo pidió y aquí no se queda. El que alguien
//   escogió viaja aparte (`aparte`, datos/intentos.ts): ni él ni su huella se guardan.
// · Si la respuesta se perdió, el cambio pasó pero su PIN ya nadie lo sabe, y el servidor no lo repite: se le pone otro.

let yo: string | null = null
let vivas: PersonasVivas | null = null
let texto = ''
let pedidas = 0
let puestas = 0
/** Quien está dentro se cambió el nombre: sus mesas y su caja se reconocen por él (datos/vigia.ts). */
let otroNombre = false
const oyentes = new Set<() => void>()

function poner(v: PersonasVivas | null) {
  const nuevo = JSON.stringify(v)
  if (nuevo === texto) return
  texto = nuevo
  vivas = v
  oyentes.forEach((o) => o())
}

/** Alguien empieza, o se va: del equipo que veía la persona de antes no queda nada. */
export function empezarPersonas(persona: QuienEntro | null) {
  yo = persona?.id ?? null
  otroNombre = false
  poner(null)
}
export function meLlamoDeOtroModo() {
  const si = otroNombre
  otroNombre = false
  return si
}

export const personasVivas = () => vivas
/** Al abrirse la pantalla se piden ya; después, en cada vuelta del vigía. */
function suscribir(o: () => void) {
  oyentes.add(o)
  if (oyentes.size === 1) void traerPersonas().catch(() => undefined)
  return () => void oyentes.delete(o)
}
export const usePersonas = () => useSyncExternalStore(suscribir, personasVivas)

// ─── Leerlas ────────────────────────────────────────────────────────────────

function persona({ nombre: suyo, ultima, ...p }: PersonaDelEquipo): Persona {
  const nombre = nombreLimpio(suyo) || 'Sin nombre'
  return { ...p, nombre, corto: deCorto(nombre).corto, ultima: ultima === null ? null : Date.parse(ultima) }
}
const traducir = ({ personas, yaNoEstan, doy, veoPin, seDeshace }: PersonasDelNegocio): PersonasVivas => ({ personas: personas.map(persona), yaNoEstan, doy: doy.filter(seDa), veoPin, puedeDeshacer: seDeshace !== null, guardado: true })
const NADIE: PersonasVivas = { personas: [], yaNoEstan: [], doy: [], veoPin: false, puedeDeshacer: false, guardado: true }
/** El último cambio de quien mira, como lo conoce el servidor. */
let seDeshace: string | null = null

function porQueNoLlegan({ codigo, message }: FalloMotor) {
  if (codigo === SIN_RESPUESTA) return 'No hay conexión.'
  return codigo === SERVIDOR ? 'El servidor no las dio.' : message
}

/** `cuando`: hasta cuándo aguanta sin moverle la pantalla a quien la toca. `sola`: nadie tocó nada (datos/motor.ts). */
export async function traerPersonas(cuando?: () => Promise<void>, sola = false): Promise<void> {
  const de = yo
  if (!de) return
  if (soloLaVe()) return poner({ ...NADIE, porque: `El equipo lo ve y lo cambia ${LA_CAMBIAN}.` })
  const turno = ++pedidas
  try {
    const { datos } = await pedir<PersonasDelNegocio>('personas', {}, { sola })
    await cuando?.()
    // Entró alguien más, o ya se puso una que se pidió después: ésta es de antes.
    if (yo !== de || turno < puestas) return
    puestas = turno
    seDeshace = datos.seDeshace
    poner(traducir(datos))
  } catch (e) {
    if (e instanceof FalloMotor && yo === de && !vivas?.personas.length) poner({ ...NADIE, porque: porQueNoLlegan(e) })
    throw e
  }
}

// ─── Lo que se le pide al servidor ──────────────────────────────────────────

/** Quién atiende también sale del equipo: la lista de a quién se le pasa una mesa se pone al día con él. */
const luego = async () => {
  void traerEquipo()
  await traerPersonas()
}
type Oye<T> = (datos: T) => void
const oido = <T>(oye: Oye<T>) => (datos: unknown) => oye(datos as T)

const anadir = /* @__PURE__ */ comando('anadirPersona', {
  ruta: 'anadir-persona',
  nombre: 'persona.anadir',
  arma: (nombre: string, puesto: PuestoDado, oye: Oye<PinDado>) => ({ sobre: 'nueva', cuerpo: { nombre, puesto }, si: 'La persona nueva ya está en el equipo', no: 'No se pudo añadir', contesta: oido(oye) }),
  luego,
})
const nombrar = /* @__PURE__ */ comando('nombrarPersona', {
  ruta: 'nombrar-persona',
  nombre: 'persona.nombrar',
  arma: (id: string, nombre: string) => ({ sobre: id, cuerpo: { persona: id, nombre }, si: 'El nombre se cambió', no: 'El nombre no se cambió' }),
  luego,
})
const cambiarPuesto = /* @__PURE__ */ comando('cambiarPuesto', {
  ruta: 'poner-puesto',
  nombre: 'persona.cambiar_puesto',
  arma: (id: string, puesto: PuestoDado) => ({ sobre: id, cuerpo: { persona: id, puesto }, si: 'El puesto se cambió', no: 'El puesto no se cambió' }),
  luego,
})
const dar = /* @__PURE__ */ comando('darPin', {
  ruta: 'dar-pin',
  nombre: 'persona.dar_pin',
  arma: (id: string, pin: string | undefined, oye: Oye<PinDado>) => ({ sobre: id, cuerpo: { persona: id }, ...(pin !== undefined && { aparte: { pin } }), si: 'El PIN se cambió', no: 'El PIN no se cambió', contesta: oido(oye) }),
  luego,
})
const ver = /* @__PURE__ */ comando('verPin', {
  ruta: 'ver-pin',
  nombre: 'persona.ver_pin',
  arma: (id: string, oye: Oye<PinDado>) => ({ sobre: id, cuerpo: { persona: id }, si: 'El PIN se vio', no: 'El PIN no se pudo ver', contesta: oido(oye) }),
  luego: () => undefined,
})
const darDeBaja = /* @__PURE__ */ comando('bajaPersona', {
  ruta: 'baja-de-persona',
  nombre: 'persona.dar_de_baja',
  arma: (id: string, oye: Oye<{ mesas: number }>) => ({ sobre: id, cuerpo: { persona: id }, si: 'La baja se hizo', no: 'La baja no se hizo', contesta: oido(oye) }),
  luego,
})
const regresar = /* @__PURE__ */ comando('regresaPersona', {
  ruta: 'regresar-persona',
  nombre: 'persona.regresar',
  arma: (id: string, oye: Oye<PinDado>) => ({ sobre: id, cuerpo: { persona: id }, si: 'Ya está otra vez en el equipo', no: 'No se pudo regresar', contesta: oido(oye) }),
  luego,
})
const deshacer = /* @__PURE__ */ comando('deshacerPersona', {
  ruta: 'deshacer-persona',
  nombre: 'persona.deshacer',
  arma: (cambio: string) => ({ sobre: cambio, cuerpo: { cambio }, si: 'Se deshizo', no: 'No se deshizo' }),
  luego,
  unica: true,
})

// ─── Hacerlo ────────────────────────────────────────────────────────────────

const no = (porque: string): No => ({ ok: false, porque })
const ESCRIBE_SU_NOMBRE = no('Escribe su nombre.')
type Con = (hacer: () => Promise<void>) => Promise<void>

/** Lo que se está pidiendo: el segundo toque en lo mismo espera la misma respuesta, con el mismo PIN. */
const van = new Map<string, Promise<unknown>>()
/** `con`: hace una acción con el PIN de quien la pide, si lo puso. */
function pide<Mas>(que: readonly unknown[], miPin: string | undefined, hacer: (con: Con) => Promise<Mas>): Hecho<Mas & { autorizo: string }> {
  const id = JSON.stringify([...que, miPin])
  const va = van.get(id)
  if (va) return va as Hecho<Mas & { autorizo: string }>
  const esta = intentar(miPin, hacer).finally(() => van.delete(id))
  van.set(id, esta)
  return esta
}
async function intentar<Mas>(miPin: string | undefined, hacer: (con: Con) => Promise<Mas>): Promise<(Salio<Mas & { autorizo: string }>) | No> {
  const de = yo
  try {
    const mas = await hacer((f) => (miPin === undefined ? f() : conPin(miPin, f)))
    // Ya está otra persona: ni el PIN ni lo que se diga son suyos.
    if (yo !== de) return no('Cambió la persona.')
    return { ok: true, autorizo: personaActual()?.corto ?? '', ...mas }
  } catch (e) {
    if (!esDeGesto(e)) throw e
    return { ok: false, porque: e.detalle, ...(e instanceof NoSePudo && e.regla === 'PIN_DE_GERENCIA_REQUERIDO' && { faltaPin: true }) }
  }
}

/** Lo que contestó, si alcanzó a llegar. */
async function oir<T>(hacer: (oye: Oye<T>) => Promise<void>): Promise<T | null> {
  const dicho: { es: T | null } = { es: null }
  await hacer((datos) => (dicho.es = datos))
  return dicho.es
}
/** El PIN de ahora. Si ya había pasado y nadie alcanzó a saberlo, se pide otra vez: al dar, es otro. */
async function suPin(hacer: (oye: Oye<PinDado>) => Promise<void>) {
  return ((await oir(hacer))?.pin ?? (await oir(hacer))?.pin) ?? null
}
/** A quien ya quedó en el equipo y su PIN no llegó. Si tampoco se puede ahora, se dice: la persona sí está. */
async function leDaOtro(id: string, con: Con) {
  try {
    return await suPin((oye) => con(() => dar(id, undefined, oye)))
  } catch (e) {
    if (!esDeGesto(e)) throw e
    return null
  }
}

export const anadirPersona = ({ nombre, puesto, conMiPin }: { nombre: string; puesto: PuestoDado; conMiPin?: string }) => {
  const limpio = nombreLimpio(nombre)
  if (limpio.length < 2) return Promise.resolve(ESCRIBE_SU_NOMBRE)
  return pide(['anadir', limpio, puesto], conMiPin, async (con) => {
    const dado = await oir<PinDado>((oye) => con(() => anadir(limpio, puesto, oye)))
    const id = dado?.id ?? vivas?.personas.find((p) => p.nombre === limpio)?.id ?? ''
    return { id, pin: dado?.pin ?? (id ? await leDaOtro(id, con) : null) }
  })
}
export const ponerNombre = (id: string, nombre: string) => {
  const limpio = nombreLimpio(nombre)
  if (limpio.length < 2) return Promise.resolve(ESCRIBE_SU_NOMBRE)
  const soyYo = vivas?.personas.some((p) => p.id === id && p.esYo) === true
  return pide(['nombre', id, limpio], undefined, async () => {
    await nombrar(id, limpio)
    if (soyYo) otroNombre = true
    return {}
  })
}
export const ponerPuesto = (id: string, puesto: PuestoDado, conMiPin?: string) =>
  pide(['puesto', id, puesto], conMiPin, async (con) => {
    await con(() => cambiarPuesto(id, puesto))
    return {}
  })
export const darPin = (id: string, { pin, conMiPin }: { pin?: string; conMiPin?: string } = {}) => pide(['pin', id, pin], conMiPin, async (con) => ({ pin: await suPin((oye) => con(() => dar(id, pin, oye))) }))
export const verPin = (id: string, conMiPin: string) => pide(['ver', id], conMiPin, async (con) => ({ pin: await suPin((oye) => con(() => ver(id, oye))) }))
export const bajaPersona = (id: string, conMiPin?: string) => pide(['baja', id], conMiPin, async (con) => ({ mesas: (await oir<{ mesas: number }>((oye) => con(() => darDeBaja(id, oye))))?.mesas ?? 0 }))
export const regresaPersona = (id: string, conMiPin?: string) =>
  pide(['regresa', id], conMiPin, async (con) => {
    const dado = await oir<PinDado>((oye) => con(() => regresar(id, oye)))
    return { pin: dado?.pin ?? (await leDaOtro(id, con)) }
  })
export const deshacerPersonas = () => {
  const cambio = seDeshace
  if (!cambio || !vivas?.puedeDeshacer) return Promise.resolve(no('No hay nada que deshacer.'))
  return pide(['deshacer', cambio], undefined, async () => {
    await deshacer(cambio)
    return {}
  })
}
/** Aquí nada se queda a medias: lo que no se pudo se dice al momento y se vuelve a tocar. */
export const reintentarPersonas = () => pide(['ver'], undefined, async () => ({}))
