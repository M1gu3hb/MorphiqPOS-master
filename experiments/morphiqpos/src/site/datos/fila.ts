import { avisar } from '~/ui/aviso'

import { personaActual } from '../persona'
import { esDeGesto, NoSePudo, NoSeSabe } from './gesto'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'
import { igual } from './traducir-carta'

// LA FILA DE LO QUE SE EDITA. La carta y el almacén cambian lo suyo al instante y lo mandan de uno en uno y en orden: cada cambio
// sale cuando ya se sabe en qué paró el de antes. Si mientras tanto entró otra persona, lo que faltaba no sale con su sesión. Lo que
// otra persona cambió y quien edita no ha visto no se pisa, y lo que falta por guardarse no se pierde callado.

let turno = 0
let cola: Promise<unknown> = Promise.resolve()
type DeQuien = string | undefined
/** Lo que ya se ve y todavía no se sabe si se guardó, y de quién. */
let enCamino: readonly Readonly<{ de: DeQuien; que: string }>[] = []
/** Algo va en camino. Devuelve cómo decir que ya se supo. Una imagen va por fuera de la fila, y también se cuida. */
export function vaEnCamino(que: string): () => void {
  const este = { de: personaActual()?.id, que }
  enCamino = [...enCamino, este]
  return () => void (enCamino = enCamino.filter((x) => x !== este))
}
/** Lo que iba en camino cuando esa persona salió: se le dice a ella, al volver. */
let quedo: ReadonlyMap<DeQuien, readonly string[]> = new Map()

// ─── Lo que ha visto quien edita ────────────────────────────────────────────

/** Por cada cosa con algo en camino, todo lo que quien edita ha tenido a la vista. Lo que llega debajo mientras tanto no lo ha visto. */
const vistos = new Map<string, Readonly<{ van: number; todo: readonly unknown[] }>>()
export function aLaVista<T>(id: string, ahora: T): readonly T[] {
  const { van, todo } = vistos.get(id) ?? { van: 0, todo: [] }
  vistos.set(id, { van: van + 1, todo: [...todo, ahora] })
  return vistos.get(id)!.todo as readonly T[]
}
function yaNoVa(id: string) {
  const { van, todo } = vistos.get(id)!
  if (van > 1) vistos.set(id, { van: van - 1, todo })
  else vistos.delete(id)
}
const OTRA = 'Alguien más lo cambió mientras tanto. Ya se ve cómo quedó.'
export const yaNoEsLoQueVeia = () => new NoSePudo('No se guardó', OTRA, 'CONFLICTO_ESTADO')
/** ¿Falta guardarlo? No, si ya está así. Y si lo que hay no es nada de lo que vio quien lo cambia (`valen`), no se guarda encima. */
export function falta<T extends object>(cambio: Partial<T>, valen: readonly (Partial<T> | undefined)[], hay: Partial<T>): boolean {
  const claves = Object.keys(cambio) as (keyof T)[]
  if (claves.every((k) => igual(hay[k], cambio[k]))) return false
  if (claves.some((k) => !valen.some((v) => igual(v?.[k], hay[k])))) throw yaNoEsLoQueVeia()
  return true
}

// ─── Formarse ───────────────────────────────────────────────────────────────

/** Recibe la respuesta de ese envío y de ningún otro. No se llama si se perdió: que pasó se supo preguntando. */
export type Contesta = (datos: unknown) => void
/** Pregunta algo antes de guardar. Si mientras tanto ya entró otra persona, no sigue. */
export type Lee = <T>(...x: Parameters<typeof pedir>) => Promise<T>
export type AlSaberse = Readonly<{
  /** En vez de «No se guardó: …». */
  titulo?: string
  si?: () => void
  /** No se guardó, o no se supo: se quita de la vista y se vuelve a pedir cómo está. `true`: ya se dijo por qué. */
  no?: (e: NoSePudo | NoSeSabe | FalloMotor) => boolean | void
  /** Quién dice por qué no se guardó, si no es un aviso. */
  dice?: Dice
}>
export type Dice = (porque: Readonly<{ titulo: string; detalle: string; tono: 'alerta' }>) => void
export type Paro = 'si' | 'no' | 'nose'
const nada = () => null

/** Lo manda cuando le toca. Si no se guardó, ya se dijo por qué. `que`: cómo se le llama. `deQuienes`: lo que se apuntó con `aLaVista`. */
export async function formar(que: string, { titulo, si, no, dice }: AlSaberse, hacer: (lee: Lee) => Promise<unknown>, deQuienes: Iterable<string> = []): Promise<Paro> {
  const de = personaActual()?.id
  const mio = turno
  const sigue = () => mio === turno && personaActual()?.id === de
  const lee: Lee = async (...x) => {
    const { datos } = await pedir(...x)
    if (!sigue()) throw new NoSePudo('No se guardó', 'Ya entró otra persona.', 'NO_AUTENTICADO')
    return datos as never
  }
  const termino = vaEnCamino(que)
  const va = cola.then(async () => {
    // Lo formó alguien que ya no está: no se hace a nombre de otra persona.
    if (!sigue()) return false
    await hacer(lee)
    return true
  })
  cola = va.catch(nada)
  try {
    if (!(await va) || !sigue()) return 'no'
    si?.()
    return 'si'
  } catch (e) {
    if (!esDeGesto(e) && !(e instanceof FalloMotor)) throw e
    if (!sigue()) return 'no'
    if (!no?.(e)) decir(titulo ?? `No se guardó: ${que}`, e, dice)
    return e instanceof NoSeSabe ? 'nose' : 'no'
  } finally {
    termino()
    if (mio === turno) for (const id of deQuienes) yaNoVa(id)
  }
}
export const enFila = (...x: Parameters<typeof formar>): Promise<boolean> => formar(...x).then((paro) => paro === 'si')

function decir(titulo: string, e: NoSePudo | NoSeSabe | FalloMotor, suya?: Dice) {
  // Eso ya lo dijo quien lo supo (datos/intentos.ts).
  if (!suya && 'codigo' in e && e.codigo === 'YA_HABIA_PASADO') return
  const dice = suya ?? avisar
  if (e instanceof NoSeSabe) return dice({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta' })
  dice({ titulo, detalle: e instanceof NoSePudo ? e.detalle : porQueNoSeLeyo(e), tono: 'alerta' })
}
const porQueNoSeLeyo = (e: FalloMotor) => (e.codigo === SIN_RESPUESTA ? 'No hay conexión.' : e.message || 'Falló el servidor.')
/** Por qué todavía no se ve lo que se pidió. */
export const porQueNoLlega = (e: FalloMotor) => (e.codigo === SIN_RESPUESTA ? 'No hay conexión. Llega sola en cuanto vuelva.' : e.message || 'Falló el servidor. Se vuelve a pedir solo.')
/** Lo mismo, donde se vuelve a pedir con el dedo: no promete que llega sola. */
export function porQueNoLlego({ codigo, message }: FalloMotor) {
  if (codigo === SIN_RESPUESTA) return 'No hay conexión.'
  return codigo === SERVIDOR || !message ? 'El servidor no lo dio.' : message
}

// ─── Salir, cerrar y volver ─────────────────────────────────────────────────

const alSoltarse: (() => void)[] = []
/** Qué más se olvida cuando entra o sale alguien. */
export const alSoltarFila = (hacer: () => void) => void alSoltarse.push(hacer)
/** Entró o salió alguien: lo que quedaba formado no era suyo. */
export function soltarFila() {
  turno++
  cola = Promise.resolve()
  for (const { de, que } of enCamino) quedo = new Map([...quedo, [de, [...new Set([...(quedo.get(de) ?? []), que])]]])
  enCamino = []
  vistos.clear()
  alSoltarse.forEach((hacer) => hacer())
}
/** Al volver a mirar: lo que iba en camino cuando salió, y nadie le dijo en qué paró. */
export function decirLoQueQuedo() {
  const de = personaActual()?.id
  const suyo = quedo.get(de)
  if (!suyo) return
  quedo = new Map([...quedo].filter(([x]) => x !== de))
  avisar({ titulo: `Revisa: ${suyo.join(', ')}`, detalle: 'Saliste antes de saber si se guardó.', tono: 'alerta' })
}
/** Una vez, al abrir la página. Si se cierra o se recarga antes de guardarse lo que ya se ve, que no se pierda callado. */
export const cuidarLoQueVa = () =>
  window.addEventListener('beforeunload', (e) => {
    if (enCamino.length) e.preventDefault()
  })

/** Cómo deshacerlo, si se guardó. Lo que no se supo pudo guardarse: se intenta, y ahí se ve. */
export function conVuelta(como: Promise<Paro>, deshacer: () => void): (() => void) & { readonly listo: Promise<boolean> } {
  let paro: Paro | null = null
  const listo = como.then((x) => {
    paro = x
    return x === 'si'
  })
  return Object.assign(() => (paro === 'no' ? avisar({ titulo: 'No hay nada que deshacer', detalle: 'Ese cambio no se había guardado.' }) : deshacer()), { listo })
}

export const sinRepetir = (nombre: string, hay: ReadonlySet<string>) => {
  let n = 1
  while (hay.has(n === 1 ? nombre : `${nombre} ${n}`)) n++
  return n === 1 ? nombre : `${nombre} ${n}`
}
