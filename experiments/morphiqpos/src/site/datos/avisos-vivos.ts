import type { AvisosDelNegocio } from '@morphiqpos/contracts'
import { useEffect, useSyncExternalStore } from 'react'

import { AVISOS, LOS_AVISOS, type Aviso, type Entera } from '~/data/quien-se-entera'
import type { MomentoId } from '~/momentos'
import { esMomento, limpiarAMano } from '~/sonido/a-mano'
import { esReceta, type Receta } from '~/sonido/biblioteca'
import { FAMILIA_IDS, type Familia, type SonidosAMano } from '~/sonido/mapa'
import { avisar } from '~/ui/aviso'

import type { AvisosVivos, Hecho, Regla, Reglas, Voz } from '../avisos-del-negocio'
import { hayRed } from '../idavuelta'
import { personaActual } from '../persona'
import { alCambiarPrefs, prefs, setPersonal } from '../prefs'
import { comando } from './comandos/comando'
import { esDeGesto, NoSePudo, NoSeSabe } from './gesto'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'

// AVISOS Y SONIDO, GUARDADOS EN EL MOTOR: a quién se avisa de cada cosa, la familia, lo elegido a mano y si suena el celular del
// cliente son del negocio, y valen en todos sus aparatos. Qué tan fuerte suena, o si calla, es de cada aparato (site/prefs.ts).
//
// · La pantalla lo enseña y lo oye al instante; aquí se compara con lo último que dijo el servidor y se manda sólo lo que cambió.
//   Todo se compara por partes sueltas (de quién es un aviso, en cuánto sube, qué suena en un momento): dos personas pueden
//   cambiar cosas distintas sin pisarse, y al deshacer no se le regresa a nadie lo suyo.
// · El sonido sigue leyendo de site/prefs.ts: lo del negocio se pone ahí. Así, al abrir la página, cada aparato suena como sonaba.
// · Si en el negocio nadie ha elegido la voz, cada aparato sigue sonando con la suya. La de quien la cambie primero sube entera.

/** Lo que se toca seguido va en un solo envío (ms). */
const JUNTA = 600
/** Se eligen sesenta sonidos de corrido, y cada uno se puede deshacer. */
const CUANTOS_ATRAS = 100
/** `llama.a`, `llama.sube`, `familia`, `portal`, `suena.cobro`… Lo que no se conoce también se guarda: puede ser de una versión más nueva. */
type Partes = Readonly<Record<string, string | number | boolean>>
/** Nulo: esa parte se quita. */
type Cambio = Readonly<Record<string, string | number | boolean | null>>
const SUENA = 'suena.'
/** Con qué suena el negocio. Si suena el celular del cliente no es eso: prenderlo no le cambia los sonidos a nadie. */
const seOye = (parte: string) => parte === 'familia' || parte.startsWith(SUENA)

/** Lo último que dijo el servidor. */
let base: Partes | null = null
/** Lo que se ve y se oye: lo de arriba con lo que se está cambiando aquí. */
let veo: Partes | null = null
/** Lo que se veía al salir lo que todavía no contesta, o no se sabe si llegó. */
let iba: Partes | null = null
/** Alguien del negocio ya eligió la voz. Si no, `deAqui` es la que ya tenía este aparato. */
let elegida = false
let deAqui: Cambio | null = null
let antes: readonly Readonly<{ era: Cambio; quedo: Cambio }>[] = []
/** Lo que quien está guardó desde aquí: si en otro aparato lo cambian, se dice. */
let puse: ReadonlySet<string> = new Set()
/** No llegó al servidor habiendo red: se ve, y se ofrece «Reintentar». */
let falta = false
/** Por qué no se ven. */
let porque: string | null = null
let turno = 0
let pedidas = 0
let puestas = 0
/** Uno a la vez: lo último que se tocó no puede llegar antes que lo otro. */
let cola: Promise<unknown> = /* @__PURE__ */ Promise.resolve()

// ── Lo que se ve ──
let foto: AvisosVivos | null = null
const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
const pintar = () => {
  foto = null
  oyentes.forEach((o) => o())
}
const cambioDe = (de: Partes, a: Partes): Cambio =>
  Object.fromEntries([...new Set([...Object.keys(de), ...Object.keys(a)])].filter((k) => de[k] !== a[k]).map((k) => [k, a[k] ?? null]))
const con = (p: Partes, cambio: Cambio): Partes => Object.fromEntries(Object.entries({ ...p, ...cambio }).filter((x): x is [string, string | number | boolean] => x[1] !== null))
const hayCambio = (c: Cambio) => Object.keys(c).length > 0
const aMano = (p: Partes) => Object.fromEntries(Object.entries(p).flatMap(([k, v]) => (k.startsWith(SUENA) ? [[k.slice(SUENA.length), String(v)]] : [])))
const enPartes = ({ reglas, voz }: AvisosDelNegocio): Partes => ({
  ...Object.fromEntries(LOS_AVISOS.flatMap((k) => [[`${k}.a`, reglas[k].a], [`${k}.sube`, reglas[k].sube]])),
  familia: voz.familia,
  portal: voz.portal,
  ...Object.fromEntries(Object.entries(voz.aMano).map(([id, r]) => [SUENA + id, r])),
})
const regla = (p: Partes, cual: Aviso): Regla => ({ a: p[`${cual}.a`] as Entera, sube: Number(p[`${cual}.sube`]) })
const laVoz = (p: Partes): Voz => ({ familia: FAMILIA_IDS.find((f) => f === p.familia) ?? prefs().familia, aMano: limpiarAMano(aMano(p)) ?? {}, portal: p.portal === true })
const mismos = (a: SonidosAMano, b: SonidosAMano) => !hayCambio(cambioDe(a as Partes, b as Partes))

export const avisosVivos = (): AvisosVivos | null =>
  (foto ??= veo && {
    reglas: Object.fromEntries(LOS_AVISOS.map((k) => [k, regla(veo!, k)])) as unknown as Reglas,
    voz: laVoz(veo),
    puedeDeshacer: antes.length > 0,
    guardado: !falta,
    guardando: !falta && porGuardar(),
  })
/** Lo pide quien lo abre, sin esperar a la siguiente vuelta. */
export function useAvisosDelNegocio(): AvisosVivos | null {
  useEffect(() => void traerAvisos().catch(() => undefined), [])
  return useSyncExternalStore(suscribir, avisosVivos)
}
export const usePorQueNoLlegan = () => useSyncExternalStore(suscribir, () => porque)
/** A quién se le avisa de eso. Nulo: todavía no se sabe, y va como siempre. */
export const aQuienSeAvisa = (cual: Aviso): Entera | null => (veo ? regla(veo, cual).a : null)

function ver(p: Partes) {
  veo = p
  const { familia, aMano: suenan } = laVoz(p)
  if (prefs().familia !== familia) setPersonal('familia', familia)
  if (!mismos(prefs().aMano, suenan)) setPersonal('aMano', suenan)
  pintar()
}
/** Al restablecer este aparato, o al traer su configuración de otro, los sonidos siguen siendo los del negocio. */
export const cuidarLaVoz = () => alCambiarPrefs(() => veo && !(prefs().familia === laVoz(veo).familia && mismos(prefs().aMano, laVoz(veo).aMano)) && ver(veo))
/** Lo que se está cambiando aquí se queda encima de lo que llega: lo que cambió otra persona se ve y no se le regresa. */
function poner(datos: AvisosDelNegocio) {
  const mio = veo ? cambioDe(iba ?? base!, veo) : {}
  elegida = datos.vozElegida
  const suyo = enPartes(datos)
  siLoPisaron(suyo, mio)
  const { familia, aMano: suenan } = prefs()
  deAqui = elegida ? null : (deAqui ?? cambioDe(suyo, { ...suyo, familia, ...Object.fromEntries(Object.entries(suenan).map(([id, r]) => [SUENA + id, r])) }))
  base = con(suyo, deAqui ?? {})
  porque = null
  ver(con(base, mio))
}
/** En otro aparato cambiaron lo que aquí se había puesto, o eligieron la voz del negocio y ésta era otra: nadie se entera nada más por el sonido. */
function siLoPisaron(suyo: Partes, mio: Cambio) {
  if (!base || !veo) return
  const cambio = Object.keys(cambioDe(veo, con(suyo, mio)))
  const [mios, deAntes] = [cambio.filter((k) => puse.has(k)), elegida && !!deAqui && cambio.some((k) => k in deAqui!)]
  if (!mios.length && !deAntes) return
  puse = new Set([...puse].filter((k) => !mios.includes(k)))
  if (mios.length) avisar({ titulo: 'Lo que pusiste cambió en otro aparato', detalle: 'En Avisos y sonido queda lo último.' })
  else avisar({ titulo: 'Cambió cómo suena este aparato', detalle: 'Ahora suena como todo el negocio.' })
}
/** Se deja de cambiar: se ve lo que de verdad hay. */
function comoEstaba() {
  turno++
  falta = detenido = false
  iba = duda = null
  if (base) ver(base)
}

/** Al entrar o salir alguien: lo que otra persona dejó sin guardar no sale con esta sesión, ni se deshace desde ella. */
export function empezarAvisos() {
  antes = []
  puse = new Set()
  puestas = ++pedidas
  porque = null
  comoEstaba()
}
const porGuardar = () => !!veo && !!base && (iba !== null || hayCambio(cambioDe(base, veo)))
/** Se quedó sin salir: no había red, o el servidor tropezó. */
let detenido = false
/** Salió y se perdió la respuesta. Lo primero es repetirlo igual, con su misma clave. */
let duda: Pedido | null = null

export async function traerAvisos(cuando?: () => Promise<void>, sola = false): Promise<void> {
  const de = personaActual()?.id
  const esta = ++pedidas
  try {
    const { datos } = await pedir<AvisosDelNegocio>('ajustes-de-avisos', {}, { sola })
    await cuando?.()
    // Ya es de otra persona, llegó después de una más nueva, o de lo que se acaba de guardar.
    if (!de || personaActual()?.id !== de || esta < puestas || iba) return
    puestas = esta
    poner(datos)
  } catch (e) {
    if (!veo && personaActual()?.id === de) {
      porque = e instanceof FalloMotor && ![SIN_RESPUESTA, SERVIDOR].includes(e.codigo) ? e.message : hayRed() ? 'No contesta el servidor. Se vuelve a intentar.' : 'No hay conexión.'
      pintar()
    }
    throw e
  }
}
/** Lo que no salió, en cada vuelta del vigía. Va antes de aclarar lo demás: esto se repite solo, y no hay que decirle a nadie que lo haga otra vez. */
export const mandarAvisos = async (): Promise<void> => (detenido ? guardar(true) : undefined)

// ── Guardar ──
type Pedido = Readonly<{
  reglas?: Partial<Record<Aviso, Partial<Regla>>>
  voz?: Readonly<{ familia?: string; portal?: boolean; aMano?: Readonly<Record<string, string>>; /** Uno por uno. Nulo: vuelve a sonar como la familia. */ pon?: Readonly<Record<string, string | null>> }>
  soloSiNadieEligio?: true
}>
const fijar = /* @__PURE__ */ comando('guardarAvisos', {
  ruta: 'fijar-avisos',
  nombre: 'avisos.fijar_ajustes',
  arma: (cuerpo: Pedido) => ({ sobre: 'avisos', cuerpo, si: 'Avisos y sonido se guardó', no: 'Avisos y sonido no se guardó', contesta: contesto }),
  luego: async () => undefined,
})
/** Lo que contestó quien guardó: manda sobre lo que se haya pedido antes. */
let llego = false
function contesto(datos: unknown) {
  llego = true
  puestas = ++pedidas
  poner(datos as AvisosDelNegocio)
}
async function yaMismo() {
  const { datos } = await pedir<AvisosDelNegocio>('ajustes-de-avisos')
  contesto(datos)
}
/** Sólo lo que cambió, parte por parte: así, aunque otra persona guarde en el mismo instante, quedan las dos cosas. */
const pedidoDe = (cambio: Cambio): Pedido => {
  const reglas = LOS_AVISOS.flatMap((k) => {
    const [a, sube] = [cambio[`${k}.a`], cambio[`${k}.sube`]]
    return a === undefined && sube === undefined ? [] : [[k, { ...(a !== undefined && { a: a as Entera }), ...(sube !== undefined && { sube: Number(sube) }) }] as const]
  })
  const pon = Object.entries(cambio).flatMap(([k, r]) => (k.startsWith(SUENA) ? [[k.slice(SUENA.length), r === null ? null : String(r)] as const] : []))
  const voz = {
    ...('familia' in cambio && { familia: String(cambio.familia) }),
    ...('portal' in cambio && { portal: cambio.portal === true }),
    ...(pon.length > 0 && { pon: Object.fromEntries(pon) }),
  }
  return { ...(reglas.length > 0 && { reglas: Object.fromEntries(reglas) }), ...(Object.keys(voz).length > 0 && { voz }) }
}
/** `desde`: lo que se veía al armarlo. Lo que se cambie mientras contesta va en el que sigue. */
async function manda(p: Pedido, desde: Partes): Promise<void> {
  const mios = base ? Object.keys(cambioDe(base, desde)) : []
  llego = false
  duda = p
  iba = desde
  try {
    await fijar(p)
    duda = null
    // Se supo después que sí pasó, pero no cómo quedó.
    if (!llego) await yaMismo()
    iba = null
    puse = new Set([...puse, ...mios])
  } catch (e) {
    if (!(e instanceof NoSeSabe)) iba = duda = null
    throw e
  }
}
async function mandar(): Promise<void> {
  if (duda && iba) await manda(duda, iba)
  if (!base || !veo) return
  // Nadie había elegido: primero sube la que ya tenía este aparato. Si alguien se adelantó, vale aquélla, y encima va lo de aquí.
  if (!elegida && deAqui && hayCambio(deAqui) && Object.keys(cambioDe(base, veo)).some(seOye)) await manda({ voz: { familia: String(base.familia), aMano: aMano(base) }, soloSiNadieEligio: true }, base)
  const cambio = cambioDe(base, veo)
  if (hayCambio(cambio)) await manda(pedidoDe(cambio), veo)
}
async function guardar(ya = false): Promise<void> {
  const [mio, de] = [++turno, personaActual()?.id]
  const esDeAhora = () => mio === turno && personaActual()?.id === de
  falta = detenido = false
  pintar()
  if (!ya) await new Promise<void>((listo) => window.setTimeout(listo, JUNTA))
  if (!esDeAhora()) return
  const va = cola.then(() => (esDeAhora() ? mandar() : undefined))
  cola = va.catch(() => undefined)
  try {
    await va
  } catch (e) {
    if (personaActual()?.id !== de) return
    if (!esDeGesto(e) && !(e instanceof FalloMotor)) throw e
    if (e instanceof NoSeSabe || [SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) {
      // Se queda como se dejó. Sin red, la pantalla dice que se guarda al volver.
      detenido = true
      falta = hayRed()
    } else {
      // Dijo que no: se ve lo que de verdad hay.
      antes = []
      comoEstaba()
      avisar({ titulo: 'Avisos y sonido no se guardó', detalle: e instanceof NoSePudo ? e.detalle : e.message, tono: 'alerta' })
    }
  }
  if (mio === turno) pintar()
}

// ── Cambiarlos ──
const BIEN = { ok: true } as const
function cambiar(que: Cambio): Hecho {
  if (!veo) return { ok: false, porque: porque ?? 'Todavía no llegan.' }
  if (personaActual()?.rol !== 'duena') return { ok: false, porque: 'Lo cambia gerencia.' }
  const luego = con(veo, que)
  const era = cambioDe(luego, veo)
  if (!hayCambio(era)) return BIEN
  antes = [...antes.slice(1 - CUANTOS_ATRAS), { era, quedo: cambioDe(veo, luego) }]
  ver(luego)
  void guardar()
  return BIEN
}
export function ponerRegla(cual: Aviso, que: Partial<Regla>): Hecho {
  if (que.a && !AVISOS[cual].quienes.includes(que.a)) return { ok: false, porque: 'A ese puesto no le toca.' }
  return cambiar(Object.fromEntries(Object.entries(que).map(([k, v]) => [`${cual}.${k}`, v])))
}
export function ponerVoz({ familia, portal, aMano: suenan }: Partial<Voz>): Hecho {
  if (familia && !FAMILIA_IDS.includes(familia)) return { ok: false, porque: 'Esa voz no existe.' }
  const nadie = suenan && veo ? Object.fromEntries(Object.keys(veo).filter((k) => k.startsWith(SUENA)).map((k) => [k, null])) : {}
  const lista = Object.entries(limpiarAMano(suenan) ?? {}).map(([id, r]) => [SUENA + id, r] as const)
  return cambiar({ ...(familia && { familia: familia satisfies Familia }), ...(portal !== undefined && { portal }), ...nadie, ...Object.fromEntries(lista) })
}
/** Qué suena en un momento. Nulo: como estaba, lo de la familia. */
export function ponerSonido(id: MomentoId, r: Receta | null): Hecho {
  if (!esMomento(id) || (r !== null && !esReceta(r))) return { ok: false, porque: 'Ese sonido no existe.' }
  return cambiar({ [SUENA + id]: r })
}
/** El último cambio de quien está; otra vez, el de antes. Lo que otra persona movió después se queda. */
export function deshacerAvisos(): Hecho {
  const ultimo = antes.at(-1)
  if (!ultimo || !veo) return { ok: false, porque: 'No hay nada que deshacer.' }
  antes = antes.slice(0, -1)
  const vuelve = Object.fromEntries(Object.entries(ultimo.era).filter(([k]) => (veo![k] ?? null) === ultimo.quedo[k]))
  if (!hayCambio(vuelve)) {
    pintar()
    return { ok: false, porque: 'Otra persona ya lo cambió.' }
  }
  ver(con(veo, vuelve))
  void guardar()
  return BIEN
}
export function reintentarAvisos(): Hecho {
  void guardar(true)
  return BIEN
}
