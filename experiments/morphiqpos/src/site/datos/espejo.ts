import type { AccionDelPulso, ErrorComando, LecturaDelPulso, PreguntaDelPulso } from '@morphiqpos/contracts'

import { COMPAS } from '~/data/compas'

// LO QUE LLEGÓ EN EL PULSO (datos/pulso.ts). Aquí se recuerda qué lecturas pide sola la pantalla y qué contestó el servidor la última
// vez; en cada vuelta van todas juntas, y quien pide una la recibe de aquí sin otra llamada. Nadie tuvo que cambiar cómo pide: lo
// resuelve `pedir` (datos/motor.ts).
//
// · Lo que alguien pide con el dedo no sale de aquí: va al servidor, como siempre.
// · Lo que llegó en el pulso vale para esa vuelta. Si después salió o sigue en camino algo que cambia las cosas, ya no: se pregunta.
// · Vive en la página abierta, y se vacía en cuanto alguien sale o entra.

const JUNTAS: Readonly<Record<AccionDelPulso, true>> = {
  mesas: true, equipo: true, 'lista-de-espera': true, cocina: true, caja: true, 'corte-completo': true, propinas: true,
  carta: true, cuenta: true, 'para-llevar': true, 'ajustes-de-venta': true, 'ajustes-de-avisos': true, negocio: true,
  ventas: true, venta: true, reporte: true, registros: true, 'mi-aparato': true, aparatos: true, datos: true, 'portal-del-negocio': true, codigos: true,
  'carta-para-editar': true, 'ficha-de-platillo': true, receta: true, preparaciones: true,
  inventario: true, 'movimientos-de-insumo': true, 'por-atender': true, 'motivos-de-merma': true,
  'compras-y-gastos': true, 'gastos-fijos': true, 'por-pagar': true, proveedores: true, proveedor: true,
  'reservas-libro': true, 'reservas-cuenta-dias': true, 'reservas-bloqueados': true, demostracion: true,
}
/** Las que caben en una llamada. El servidor acepta 16. */
const CABEN = 14
/** Los pulsos en que va sin que nadie la pida: con más, es de una pantalla que ya se cerró. */
const SIN_PEDIR = 5
const UN_MINUTO = 60_000
/** Si entre una y otra pasó menos que esto, es de las de cada vuelta, aunque se haya perdido una (ms). */
const CADA_VUELTA = 2.2 * COMPAS
/** La que se pide de vez en cuando va en la vuelta en que le toca, no en las de antes. Las vueltas no son exactas: tanto de margen (ms). */
const YA_CASI = 0.7 * COMPAS
/** Hasta cuándo se le guarda su lugar a la que se pidió una sola vez, por si es de las que se piden cada minuto (ms). */
const UNA_VEZ = 100_000
/** Lo que llegó vale lo que dura una vuelta (ms). */
const VALE = 4000

type Lectura = Readonly<{
  pregunta: PreguntaDelPulso
  /** Cuándo la pidió alguien por última vez, y cuánto había pasado desde la anterior. Cero: sólo una vez. */
  pedida: number
  cada: number
  /** En cuántos pulsos ha ido desde que alguien la pidió. */
  fue: number
  /** Cuándo la contestó el servidor sin pasar por el pulso. */
  directa: number
  datos?: unknown
  /** El «no» que le tocó en este pulso. */
  no?: ErrorComando
  /** En cuál pulso llegó, o se confirmó que sigue igual. */
  pulso: number
}>

const ahora = () => performance.now()
let lecturas: ReadonlyMap<string, Lectura> = new Map()
let deQuien = ''
/** El pulso de esta vuelta: cuándo salió y cuándo llegó, y a qué hora del servidor. */
let pulso = { cual: 0, salio: 0, llego: -Infinity, hora: 0, ahora: '' }
let escribiendo = 0
let escribio = -Infinity

const pon = (clave: string, x: Lectura) => void (lecturas = new Map([...lecturas, [clave, x]]))

/** La huella que mandan algunas dice qué tienen ya: aquí no cuenta, porque de eso se encarga la versión. */
function sinHuella({ huella, ...cuerpo }: Readonly<Record<string, unknown>>) {
  return { huella, cuerpo }
}
const claveDe = (accion: string, cuerpo: object) => `${accion} ${JSON.stringify(cuerpo)}`
const vaJunta = (accion: string): accion is AccionDelPulso => Object.hasOwn(JUNTAS, accion)

function laPidieron(x: Lectura, cuando = ahora()): Lectura {
  const paso = cuando - x.pedida
  // Dos seguidas de la misma vuelta no dicen cada cuánto se pide.
  return { ...x, pedida: cuando, fue: 0, cada: paso > 1000 ? paso : x.cada }
}

/** Lo que cambia algo va en camino. Devuelve cómo decir que ya terminó, haya salido o no. */
export function vaUnCambio(): () => void {
  escribiendo++
  return () => {
    escribiendo--
    escribio = ahora()
  }
}

/** El servidor la contestó sola, aunque haya sido que no: desde ahora va en el pulso. El minuto se cuenta desde que salió: si tardó, no se atrasa. */
export function recordar(accion: string, cuerpo: object, salio = ahora()): void {
  if (!vaJunta(accion)) return
  const suyo = sinHuella(cuerpo as Record<string, unknown>).cuerpo
  const clave = claveDe(accion, suyo)
  const x = lecturas.get(clave)
  const nueva: Lectura = { pregunta: { accion, cuerpo: suyo }, pedida: salio, cada: 0, fue: 0, directa: ahora(), pulso: 0 }
  pon(clave, x ? { ...laPidieron(x, salio), directa: ahora() } : nueva)
}

/** ¿Lo trajo el pulso de esta vuelta, y todavía vale? */
const vale = (x: Lectura | undefined): x is Lectura =>
  !!x && x.pulso === pulso.cual && !!pulso.cual && escribiendo === 0 && ahora() - pulso.llego <= VALE && Math.max(escribio, x.directa) <= pulso.salio
/**
 * Si pedirla ahora no cuesta otra llamada, porque ya venía. Quien pregunta así la quiere en cada vuelta: si todavía no iba, o un rato lento
 * u otra pantalla la dejó para de vez en cuando, se forma para el pulso que sigue.
 */
export function vieneEnElPulso(accion: AccionDelPulso, cuerpo: Readonly<Record<string, unknown>>): boolean {
  const clave = claveDe(accion, cuerpo)
  const x = lecturas.get(clave)
  if (!x) pon(clave, { pregunta: { accion, cuerpo }, pedida: ahora(), cada: COMPAS, fue: 0, directa: -Infinity, pulso: 0 })
  else if (!x.cada || x.cada >= CADA_VUELTA) pon(clave, { ...x, cada: COMPAS })
  return vale(x)
}

export type DelEspejo = Readonly<{ datos: unknown; hora: number }> | Readonly<{ no: ErrorComando }>

/** Lo que contestó el servidor en el pulso de esta vuelta. Nada, si no venía o si ya no vale. */
export function delEspejo(accion: string, pide: object): DelEspejo | undefined {
  const { huella, cuerpo } = sinHuella(pide as Record<string, unknown>)
  const clave = claveDe(accion, cuerpo)
  const x = lecturas.get(clave)
  if (!vale(x)) return undefined
  pon(clave, laPidieron(x))
  if (x.no) return { no: x.no }
  const { hora } = pulso
  const datos = x.datos as Readonly<{ huella?: unknown; ahora?: unknown }> | null
  if (huella !== undefined && datos?.huella === huella) return { datos: { igual: true, ahora: pulso.ahora }, hora }
  const copia = structuredClone(datos)
  return { datos: typeof copia?.ahora === 'string' ? { ...copia, ahora: pulso.ahora } : copia, hora }
}

/**
 * ¿Le toca ir en el pulso que sale ahora? La que se pide cada vuelta va siempre: entre una y otra pasa más o menos, según lo que haya
 * tardado la respuesta. La que se pidió una sola vez va en el siguiente, por si es de ésas, y al minuto.
 */
const toca = (x: Lectura) => (x.cada ? x.cada < CADA_VUELTA : x.fue < 1) || ahora() - x.pedida >= (x.cada || UN_MINUTO) - YA_CASI
const sigue = (x: Lectura) => (x.cada ? x.fue < SIN_PEDIR : ahora() - x.pedida < UNA_VEZ)

/** Alguien sale o entra: lo que se tenía era de quien estaba. El pulso suyo que siga en camino tampoco vale cuando llegue. */
export function olvidarEspejo(): void {
  lecturas = new Map()
  deQuien = ''
}

/** Lo que va a pedir esta vuelta, según lo que pidieron las de antes. `de`: quién está dentro. */
export function porPreguntar(de: string): readonly PreguntaDelPulso[] {
  if (de !== deQuien) lecturas = new Map()
  deQuien = de
  lecturas = new Map([...lecturas].filter(([, x]) => sigue(x)))
  return [...lecturas.values()]
    .filter(toca)
    .sort((a, b) => b.pedida - a.pedida)
    .slice(0, CABEN)
    .map((x) => x.pregunta)
}

/** Llegó el pulso que salió a esa hora de aquí, por esa persona. `van` contesta a `pide`, en el mismo orden. */
export function llegoElPulso(pide: readonly PreguntaDelPulso[], van: readonly LecturaDelPulso[], { de, salio, hora, ahora: alla }: Readonly<{ de: string; salio: number; hora: number; ahora: string }>): void {
  if (de !== deQuien) return
  pulso = { cual: pulso.cual + 1, salio, llego: ahora(), hora, ahora: alla }
  const nuevas = new Map(lecturas)
  pide.forEach((pregunta, i) => {
    const clave = claveDe(pregunta.accion, pregunta.cuerpo)
    const x = nuevas.get(clave)
    const llego = van[i]
    if (!x || !llego) return
    const { datos, no: _, ...resto } = x
    const suya = { ...resto, fue: x.fue + 1, pulso: pulso.cual }
    const { version: __, ...sinVersion } = pregunta
    if ('error' in llego) nuevas.set(clave, { ...suya, pregunta: sinVersion, no: llego.error })
    else if ('datos' in llego) nuevas.set(clave, { ...suya, pregunta: { ...sinVersion, version: llego.version }, datos: llego.datos })
    else nuevas.set(clave, { ...suya, ...(llego.version && { pregunta: { ...sinVersion, version: llego.version } }), datos })
  })
  lecturas = nuevas
}
