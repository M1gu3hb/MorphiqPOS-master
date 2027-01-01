import { useSyncExternalStore } from 'react'

import { personaActual } from '../persona'

// EN QUÉ VA UN GESTO QUE SE LE MANDÓ AL SERVIDOR. En la demostración todo pasa al instante y nada de esto se usa. Con el
// motor, entre tocar «Abrir Barra» y que la caja esté abierta hay tres estados que la pantalla tiene que decir:
//
//   enviando   salió y nadie ha contestado todavía
//   no         no se pudo, y se sabe: nada cambió, se puede repetir
//   nose       salió y se perdió la respuesta: pudo pasar o no. No se ofrece repetir hasta haber preguntado (datos/intentos.ts)
//
// Que sí pasó no es un estado: se ve en la pantalla, que ya enseña cómo quedó.

export type Gesto = Readonly<{ fase: 'enviando' | 'no' | 'nose'; /** Por qué no, o qué se está esperando. */ porque: string }>

/** `accion` y sobre qué: «abrirTurno» de la caja «c1». Dos toques en lo mismo son un solo gesto. */
export const idDeGesto = (accion: string, sobre: string) => `${accion} ${sobre}`

let gestos: Readonly<Record<string, Gesto>> = {}
const oyentes = new Set<() => void>()
export function ponerGesto(id: string, g: Gesto | null) {
  const { [id]: _, ...demas } = gestos
  gestos = g ? { ...demas, [id]: g } : demas
  oyentes.forEach((o) => o())
}
/** Ese ya se dijo de otra manera. */
export const olvidarGesto = (accion: string, sobre: string) => ponerGesto(idDeGesto(accion, sobre), null)
/** Entró alguien más: lo que no pudo hacer quien estaba no es asunto suyo. */
export function olvidarGestos() {
  gestos = {}
  oyentes.forEach((o) => o())
}
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
export const gestoDe = (accion: string, sobre: string): Gesto | undefined => gestos[idDeGesto(accion, sobre)]
export const useGesto = (accion: string, sobre: string) => useSyncExternalStore(suscribir, () => gestoDe(accion, sobre))

/** El servidor dijo que no, o no le llegó: nada cambió. Si la pantalla no lo atrapa, lo dice datos/vigia.ts con un aviso. */
export class NoSePudo extends Error {
  constructor(
    /** «Barra no se abrió». */
    readonly titulo: string,
    readonly detalle: string,
    readonly codigo: string,
    /** Cuál regla del negocio no se cumplió (`CAJA_YA_ABIERTA`), si fue una. */
    readonly regla?: string,
    /** Es fuera del horario del negocio: se puede repetir confirmándolo. */
    readonly fueraDeHorario?: true,
    /** Lo que ya cobró la terminal quedó escrito, por aclarar. */
    readonly quedoAnotado = false,
    /** De la tarjeta de cliente frecuente: cuánto falta, cuánto tiene. */
    readonly dato?: number | string,
  ) {
    super(`${titulo}. ${detalle}`)
    this.name = 'NoSePudo'
  }
}
/** Se perdió la respuesta. Lo que venía después de hacerlo no ocurre; al volver la conexión se pregunta solo. */
export class NoSeSabe extends Error {
  constructor(
    readonly titulo: string,
    readonly detalle: string,
    /** Por qué no se pudo preguntar. */
    readonly codigo = '',
  ) {
    super(`${titulo}. ${detalle}`)
    this.name = 'NoSeSabe'
  }
}
export const esDeGesto = (e: unknown): e is NoSePudo | NoSeSabe => e instanceof NoSePudo || e instanceof NoSeSabe

/**
 * Lo que la pantalla dice o hace cuando una acción ya pasó. En la demostración es de una vez; con el motor, cuando contesta el
 * servidor. `false` es que no se pudo: entonces, `siNo`. Si el servidor dijo que no, no pasa nada de esto y lo dice
 * datos/vigia.ts. Lo que salga del toque (`e.currentTarget`) se toma antes de llamarla. Si al contestar ya está otra persona, no
 * sigue: el aviso con el nombre de un cliente, o su «Deshacer», no son de ella.
 */
export function despues<T>(r: T, luego: (r: Exclude<Awaited<T>, false>) => void, siNo?: () => void): void {
  const seguir = (v: Awaited<T>) => (v === false ? siNo?.() : luego(v as Exclude<Awaited<T>, false>))
  if (!(r instanceof Promise)) return seguir(r as Awaited<T>)
  const de = personaActual()
  void r.then((v) => {
    if (personaActual() === de) seguir(v)
  })
}

// ─── El PIN de quien autoriza ───────────────────────────────────────────────

let enMano: string | undefined
let tomado = false
/**
 * Lo que `hacer` le pida al servidor va con ese PIN. Sólo vale mientras dura la llamada: no se guarda en ningún lado. Por eso la
 * acción va antes de cualquier `await`; si nadie lo tomó a tiempo, truena aquí y no en el restaurante.
 */
export function conPin<T>(pin: string, hacer: () => T): T {
  enMano = pin
  tomado = false
  try {
    const r = hacer()
    if (!tomado) throw new Error('El PIN no llegó a ninguna acción: dentro de `conPin` va antes de cualquier `await`.')
    return r
  } finally {
    enMano = undefined
  }
}
export function pinEnMano() {
  tomado = true
  return enMano
}
