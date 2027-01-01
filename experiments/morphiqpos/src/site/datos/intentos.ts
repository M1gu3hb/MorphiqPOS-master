import { avisar } from '~/ui/aviso'

import { hayRed, idDeTrabajo } from '../idavuelta'
import { personaActual, volverALaEntrada } from '../persona'
import { luego } from './al-pasar'
import { gestoDe, idDeGesto, NoSePudo, NoSeSabe, ponerGesto } from './gesto'
import { huella } from './huella'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA, type Accion } from './motor'

// LA CLAVE DE INTENTO. Cada gesto lleva una, y es del gesto, no del envío: el segundo toque, el reintento y lo que se manda
// después de recargar van con la misma, y el servidor lo hace una sola vez (packages/app/src/comando.ts). Se guarda en este
// aparato ANTES de mandar, y se suelta sólo cuando se sabe que pasó.
//
// También si cambia lo que se pide: «no pasó» es «todavía no», el envío de antes puede venir en camino. Con la misma clave sólo
// entra uno de los dos: si el de antes gana, el servidor contesta IDEMPOTENCIA_CONFLICTO y se dice.
//
// Si se pierde la respuesta no se adivina. Se pregunta por esa clave (`intento`): si ya pasó, sólo se pone al día la
// pantalla; si no pasó, entonces sí se ofrece repetir. En el aparato no queda lo que se mandó (en una reserva sería un nombre y un
// teléfono), sólo su huella para reconocerlo; por eso `sobre`, `si` y `no` tampoco llevan datos de nadie. El PIN nunca se guarda.

const CLAVE = 'morphiqpos-intentos'
/** Lo que se dejó sin repetir se olvida después de esto. Una duda no se olvida por tiempo: el reloj del aparato puede brincar. */
const VIEJO = 24 * 60 * 60_000
/** Una duda así de nueva que no salió de esta página puede ser de otra pestaña que sigue esperando su respuesta (ms). */
const RECIEN = 15_000
/** Uno que «todavía no» puede llegar tarde: se sigue preguntando este rato (ms). Si llegó, su clave se suelta; si no, la próxima vez que se hiciera lo mismo se daría por hecho sin hacerse. */
const PUEDE_LLEGAR = 3 * 60_000

export type Envio = Readonly<{
  /** La acción de la pantalla (`abrirTurno`) y sobre qué: juntas son el gesto. */
  accion: string
  sobre: string
  /** La ruta del motor y el nombre de su comando (packages/app → `definirComando`). */
  ruta: Accion
  nombre: string
  cuerpo: object
  /** Viaja junto a lo demás y aquí no queda ni en la huella: un PIN escogido son cuatro números, y de ella se sacaría probándolos. */
  aparte?: object
  /** «Barra se abrió» y «Barra no se abrió»: lo que se dice si se sabe tarde. */
  si: string
  no: string
  /** Sólo si quien lo pide ya la escogió: la de un cobro con tarjeta es la misma aunque lo anote otra persona. */
  clave?: string
  /** Lo que contestó el servidor. Sólo si llegó a tiempo: lo que se supo tarde, o después de recargar, se vuelve a leer. */
  contesta?: (datos: unknown) => void
}>
type Intento = Omit<Envio, 'cuerpo' | 'aparte' | 'contesta'> & Readonly<{ clave: string; /** De lo que se pidió. */ huella: string; /** De quién. */ de: string; cuando: number; /** Ya se mandó y no se sabe en qué paró. */ duda: boolean; /** Se preguntó y todavía no: puede venir en camino. */ quiza?: boolean }>

// ─── Lo guardado ────────────────────────────────────────────────────────────

let enMemoria: readonly Intento[] = []
/** Lo último no cupo en el aparato: vale lo de la memoria, no lo que quedó guardado de antes. */
let noCupo = false
function leer(): readonly Intento[] {
  if (noCupo) return enMemoria
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? '[]')
    enMemoria = Array.isArray(v) ? (v as Intento[]).filter((i) => typeof i?.clave === 'string' && (i.duda || Date.now() - i.cuando < VIEJO)) : []
  } catch {
    // Sin almacenamiento, los recuerda la página mientras viva.
  }
  return enMemoria
}
function guardar(son: readonly Intento[]) {
  enMemoria = son
  try {
    if (son.length) localStorage.setItem(CLAVE, JSON.stringify(son))
    else localStorage.removeItem(CLAVE)
    noCupo = false
  } catch {
    noCupo = true
  }
}
const elMismo = (a: Pick<Intento, 'accion' | 'sobre' | 'de'>) => (b: Intento) => a.accion === b.accion && a.sobre === b.sobre && a.de === b.de
/** Se busca por su clave: otra pestaña del mismo aparato puede tener la suya sobre lo mismo. */
const sin = (i: Intento) => leer().filter((x) => x.clave !== i.clave)
const anotar = (i: Intento) => guardar([...sin(i), i])
const soltar = (i: Intento) => guardar(sin(i))
const mismoCuerpo = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b)
const huellaDe = (clave: string, cuerpo: object) => huella(`${clave} ${JSON.stringify(cuerpo)}`)

const mios = () => {
  const de = personaActual()?.id
  return leer().filter((i) => i.de === de)
}
/** Algo suyo se quedó sin respuesta. */
export const hayDudas = () => mios().some((i) => i.duda)
const puedeLlegar = (i: Intento) => !i.duda && !!i.quiza && Math.abs(Date.now() - i.cuando) < PUEDE_LLEGAR
/** Hay algo que preguntar: lo que está en duda, o lo que puede llegar tarde. */
export const hayQuePreguntar = () => mios().some((i) => i.duda || puedeLlegar(i))

// ─── Lo que sigue cuando pasó ───────────────────────────────────────────────

/** Pase lo que pase con ponerse al día, lo hecho ya está hecho: el vigía vuelve a traerlo. */
async function ponerAlDia(accion: string) {
  try {
    await luego.get(accion)?.()
  } catch {}
}

// ─── Mandar ─────────────────────────────────────────────────────────────────

/** Los que ya se supo que pasaron, por su clave y por su gesto. */
const pasaron = new Set<string>()
const enCamino = new Map<string, Readonly<{ de: string; cuerpo: object | null; esta: Promise<void> }>>()
const nada = () => {}
/**
 * Uno a la vez por gesto. El segundo toque en lo MISMO espera la misma respuesta. Si cambió lo que se pide, o quién lo pide, es
 * otro: espera a que el de antes termine y entonces se manda. `cuerpo` nulo: sólo se está preguntando.
 */
function unaVez(id: string, de: string, cuerpo: object | null, hacer: () => Promise<void>): Promise<void> {
  const va = enCamino.get(id)
  if (va?.cuerpo && cuerpo && va.de === de && mismoCuerpo(va.cuerpo, cuerpo)) return va.esta
  const esta = (va ? va.esta.then(nada, nada).then(hacer) : hacer()).finally(() => {
    if (enCamino.get(id)?.esta === esta) enCamino.delete(id)
  })
  enCamino.set(id, { de, cuerpo, esta })
  return esta
}
const quien = () => personaActual()?.id
/** Entró alguien más: ni se le enseña, ni se manda ni se pregunta con su sesión. */
const hayOtra = ({ de }: Pick<Intento, 'de'>) => (quien() ?? de) !== de

/** La clave con que va a salir ese gesto, para quien la necesita desde antes: la que ya traía, o una nueva. */
export const claveDe = (accion: string, sobre: string) => leer().find(elMismo({ accion, sobre, de: quien() ?? '' }))?.clave ?? claveNueva()

/** Manda un gesto. Termina cuando pasó; si no, lanza `NoSePudo` o `NoSeSabe`. `unica`: datos/comandos/comando.ts. */
export function mandar(e: Envio, pin?: string, unica = false): Promise<void> {
  const { cuerpo, aparte, clave: suya, contesta, ...gesto } = e
  const todo = aparte ? { ...cuerpo, ...aparte } : cuerpo
  const yo = { ...gesto, de: quien() ?? '' }
  const id = idDeGesto(e.accion, e.sobre)
  // Se tocó mientras se preguntaba por el de antes: si resulta que sí pasó, éste era para repetirlo.
  const preguntando = enCamino.get(id)?.cuerpo === null ? leer().find(elMismo(yo)) : undefined
  return unaVez(id, yo.de, todo, async () => {
    if (unica && pasaron.has(id)) return
    if (preguntando && pasaron.has(preguntando.clave)) {
      if (preguntando.huella === huellaDe(preguntando.clave, cuerpo)) return
      throw pasoLoDeAntes(yo)
    }
    const antes = leer().find(elMismo(yo))
    decir(yo, 'enviando', '')
    // Con la clave ya escogida y lo mismo adentro no hace falta preguntar: repetirlo no lo hace dos veces, y si pasó lo contesta.
    const repite = suya !== undefined && antes?.clave === suya && antes.huella === huellaDe(suya, cuerpo)
    // Uno que se quedó sin respuesta: primero se pregunta. Si ya había pasado, no se hace otra vez.
    if (antes?.duda && !repite && (await aclarar(antes))) {
      if (antes.huella === huellaDe(antes.clave, cuerpo)) return
      throw pasoLoDeAntes(yo)
    }
    const clave = suya ?? antes?.clave ?? claveNueva()
    await enviar({ ...yo, clave, huella: huellaDe(clave, cuerpo), cuando: Date.now(), duda: true, quiza: antes?.quiza }, todo, { pin, contesta, dudaba: repite && antes?.duda })
  })
}

/** Pasó lo de antes, no esto. Ni se da por hecho ni se suma solo: quien lo cambió creía que no había pasado. */
function pasoLoDeAntes(i: Pick<Intento, 'accion' | 'sobre' | 'de'>) {
  const [titulo, detalle] = ['El cambio no se mandó', 'Lo de antes sí se había guardado: revisa cómo quedó.']
  decir(i, null)
  // Se dice aquí: la pantalla ya enseña lo de antes, y ahí no se nota que falta el cambio.
  if (!hayOtra(i)) avisar({ titulo, detalle, tono: 'alerta' })
  return new NoSePudo(titulo, detalle, 'YA_HABIA_PASADO')
}

/** Sin https el navegador no da `randomUUID`: entonces, la de los trabajos, que tampoco se repite entre recargas. */
export const claveNueva = () => crypto.randomUUID?.() ?? idDeTrabajo('intento')

/** Las claves que mandó esta página. */
const deAqui = new Set<string>()
/** `dudaba`: es lo mismo que ya se había mandado y no se supo si pasó. */
async function enviar(i: Intento, cuerpo: object, { pin, contesta, dudaba }: { pin?: string; contesta?: Envio['contesta']; dudaba?: boolean }) {
  // Esperaba su turno y quien lo pidió ya no está: no se hace a nombre de otra persona.
  if ((quien() ?? '') !== i.de) {
    decir(i, null)
    throw new NoSePudo(i.no, 'Cambió la persona antes de mandarse.', 'NO_AUTENTICADO')
  }
  deAqui.add(i.clave)
  anotar(i)
  try {
    const { datos } = await pedir(i.ruta, { ...cuerpo, ...(pin && { pinDeGerencia: pin }) }, { clave: i.clave })
    contesta?.(datos)
  } catch (error) {
    if (!(error instanceof FalloMotor)) throw error
    if (error.codigo === 'IDEMPOTENCIA_CONFLICTO') {
      await paso(i)
      throw pasoLoDeAntes(i)
    }
    // Ahora ni salió, o ya no hay sesión: de la primera sigue sin saberse.
    if (dudaba && (!error.salio || error.codigo === 'NO_AUTENTICADO')) return noSeSupo(i, error)
    if (!seDuda(error)) return rechazado(i, error)
    // Si hay con quién hablar, se sabe de una vez.
    if (await aclarar(i, error)) return
    return rechazado(i, error)
  }
  await paso(i)
}

/** ¿Pudo haber pasado? Lo que ni salió, o lo que el motor rechazó con su razón, no pasó. */
const seDuda = ({ codigo, salio }: FalloMotor) => (codigo === SIN_RESPUESTA && salio) || codigo === SERVIDOR || codigo === 'COMANDO_EN_CURSO'

async function paso(i: Intento) {
  soltar(i)
  pasaron.add(i.clave).add(idDeGesto(i.accion, i.sobre))
  await ponerAlDia(i.accion)
  decir(i, null)
}

function rechazado(i: Intento, e: FalloMotor): never {
  const { codigo, regla } = e
  // La clave se queda: repetir es el mismo gesto, aunque se corrija algo. Al servidor no le quedó nada con ella.
  anotar({ ...i, duda: false, quiza: i.quiza || seDuda(e) })
  const porque = porQueNo(e)
  decir(i, 'no', porque)
  if (codigo === 'NO_AUTENTICADO') {
    if (!hayOtra(i)) terminoLaSesion()
  }
  // Alguien pudo ganarle: que se vea cómo está ahora.
  else if (codigo !== SIN_RESPUESTA) void ponerAlDia(i.accion)
  throw new NoSePudo(i.no, porque, codigo, regla, e.mas.fueraDeHorario, e.mas.quedoAnotado, e.mas.dato)
}

const SE_PERDIO = 'Se perdió la conexión antes de guardarse.'
function porQueNo({ codigo, message, salio, esperaSegundos: espera }: FalloMotor) {
  if (codigo === SIN_RESPUESTA) return salio ? SE_PERDIO : 'No hay conexión.'
  if (codigo === SERVIDOR) return 'Falló el servidor y no se guardó nada.'
  // Si el servidor dice qué hacer mientras tanto, van sus palabras.
  if (codigo === 'DEMASIADOS_INTENTOS' && espera && /^Demasiados intentos/.test(message)) return `Demasiados intentos. Espera ${espera < 60 ? `${Math.max(1, Math.ceil(espera))} s` : `${Math.ceil(espera / 60)} min`}.`
  return message || 'El servidor dijo que no.'
}

// ─── Preguntar ──────────────────────────────────────────────────────────────

/**
 * Pregunta si pasó. `true`: sí, y ya se puso al día la pantalla. `false`: no, se puede repetir. Si no hay quien conteste,
 * o el servidor todavía lo está haciendo, lanza `NoSeSabe` y la duda sigue anotada.
 */
async function aclarar(i: Intento, primero?: FalloMotor): Promise<boolean> {
  let si: boolean
  try {
    if (primero && !hayRed()) throw primero
    if ((quien() ?? '') !== i.de) throw new FalloMotor(SIN_RESPUESTA)
    si = (await pedir<{ paso: boolean }>('intento', { comando: i.nombre, clave: i.clave })).datos.paso
  } catch (error) {
    if (!(error instanceof FalloMotor)) throw error
    return noSeSupo(i, error)
  }
  if (si) await paso(i)
  else anotar({ ...i, duda: false, quiza: true })
  return si
}
function noSeSupo(i: Intento, { codigo }: FalloMotor): never {
  const porque = 'Se perdió la conexión a la mitad. Al volver lo revisamos solos.'
  decir(i, 'nose', porque)
  if (codigo === 'NO_AUTENTICADO' && !hayOtra(i)) terminoLaSesion()
  throw new NoSeSabe(`No sabemos si ${i.si.charAt(0).toLowerCase()}${i.si.slice(1)}`, porque, codigo)
}

/**
 * Lo que se quedó sin respuesta, uno por uno: al recargar, al volver la conexión y al volver a entrar. Lo llama
 * datos/vigia.ts, y también quien toca «Revisar». Lo que se supo se dice: pudo haber cambiado de pantalla. Una que no se pudo
 * saber no detiene a las demás, salvo que no haya con quién hablar.
 */
export async function revisar(): Promise<void> {
  let primera: unknown
  for (const i of mios().filter((x) => x.duda)) {
    const id = idDeGesto(i.accion, i.sobre)
    // Ésta sigue esperando su respuesta, aquí o en otra pestaña: no se quedó sin ella.
    if (enCamino.has(id) || (!deAqui.has(i.clave) && Math.abs(Date.now() - i.cuando) < RECIEN)) continue
    try {
      await unaVez(id, i.de, null, async () => {
        decir(i, 'enviando', '')
        if (await aclarar(i)) return void avisar({ titulo: i.si, detalle: 'La respuesta se había perdido.', tono: 'bien' })
        decir(i, 'no', SE_PERDIO)
        avisar({ titulo: i.no, detalle: 'Se perdió la conexión. Hazlo otra vez.', tono: 'alerta' })
      })
    } catch (e) {
      if (!(e instanceof NoSeSabe) || [SIN_RESPUESTA, 'NO_AUTENTICADO'].includes(e.codigo)) throw e
      primera ??= e
    }
  }
  if (primera) throw primera
  // Ya se dijo que no se hizo. Callado, por si llega tarde: entonces sí se dice.
  for (const i of mios().filter(puedeLlegar)) {
    const id = idDeGesto(i.accion, i.sobre)
    if (enCamino.has(id)) continue
    await unaVez(id, i.de, null, async () => {
      if (!(await pedir<{ paso: boolean }>('intento', { comando: i.nombre, clave: i.clave }, { sola: true })).datos.paso) return
      await paso(i)
      if (!hayOtra(i)) avisar({ titulo: i.si, detalle: 'Llegó tarde, pero sí se hizo.', tono: 'bien' })
    })
  }
}

/** Al abrir la página: lo que sigue en duda se enseña así desde el primer cuadro, antes de preguntar. */
export function recordarDudas() {
  for (const i of mios()) if (i.duda && !gestoDe(i.accion, i.sobre)) decir(i, 'nose', 'Se recargó antes de saberlo. Lo estamos revisando.')
}

function decir(e: Pick<Intento, 'accion' | 'sobre' | 'de'>, fase: 'enviando' | 'no' | 'nose' | null, porque = '') {
  if (hayOtra(e)) return
  ponerGesto(idDeGesto(e.accion, e.sobre), fase && { fase, porque })
}

/** Cambió lo que se va a pedir, o se escogió otra cosa: el «no» de antes ya no viene al caso. */
export function olvidarElNo(accion: string, sobre: string) {
  if (gestoDe(accion, sobre)?.fase === 'no') ponerGesto(idDeGesto(accion, sobre), null)
}

/** La sesión venció: una hoja abierta vive encima de todo, se cierra para que se vea volver la entrada. */
export function terminoLaSesion() {
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close())
  volverALaEntrada()
}
