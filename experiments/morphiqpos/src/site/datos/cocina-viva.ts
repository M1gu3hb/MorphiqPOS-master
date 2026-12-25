import type { CocinaIgual, CocinaPorEstacion, ComandaDeEstacion, EstadoDelPlatillo, PlatillosDeVarias } from '@morphiqpos/contracts'

import type { Comanda } from '~/data/cocina'
import type { Persona } from '~/data/personal'
import { MESEROS } from '~/data/restaurante'
import { avisar } from '~/ui/aviso'

import { deQuien } from '../comanda-dice'
import { ponerDelNegocio } from '../estaciones'
import { personaActual } from '../persona'
import { anotarToque, misToques, soltarToque } from './cocina-cola'
import { comandasDe, conEstados, conToque, negocioDe, seAdelantaron, type Conocida, type Hacia, type Toque } from './cocina-traducir'
import { estado, poner, type Sesion } from './estado'
import { terminoLaSesion } from './intentos'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'

// LAS COMANDAS QUE MANDA EL MOTOR y lo que se toca en ellas. Cuándo se piden lo decide datos/vigia.ts.
//
// Aquí se arma `estado.cocina`, y en ningún otro lado: las del servidor, más las que Orden tiene y cocina todavía no (`conOrden`). La
// que se mandó desde este aparato conserva su id cuando llega la del servidor: es la misma en pantalla, y no suena dos veces.
//
// Un toque se ve al instante y se guarda en la cola del aparato (datos/cocina-cola.ts) antes de mandarse. Hasta que el servidor
// contesta, se pinta encima de lo que él dice. Sin red no se pierde nada: al volver van en orden, cada uno con la hora en que
// pasó y con su misma clave, así que se hacen una sola vez. Lo que no se pudo se dice mesa por mesa y se ve como estaba.

const CLAVE = 'morphiqpos-comandas'
/** Lo recién terminado se queda a la vista un poco más que la gracia para regresarlo (routes/piezas/estacion-estado.ts). */
const SE_RETIENE = 6500
/** Veces que el servidor puede tropezar con el mismo toque antes de darlo por perdido. */
const TROPIEZOS = 20

/** Lo que Orden sabe de las comandas (datos/ordenes-vivas.ts). */
type LoDeOrden = Readonly<{
  /** Lo que ya sabía de ese pedido. `null`: es de una comanda que va en camino, y cuál es se sabe en cuanto conteste su cuenta. */
  conocida: (c: ComandaDeEstacion) => Conocida | null | undefined
  /** Las suyas que cocina no trajo. `trajo` nulo: a su puesto o a su plan no le tocan, y las suyas salen de su cuenta. */
  faltan: (trajo: ReadonlySet<string> | null) => readonly Comanda[]
}>
let orden: LoDeOrden = { conocida: () => undefined, faltan: () => [] }
export const conOrden = (o: LoDeOrden) => void (orden = o)

type Llegado = Readonly<{ de: string; datos: CocinaPorEstacion; desfase: number }>

let yo: Persona | null = null
let llegado: Llegado | null = null
/** Las que ya estaban la primera vez que contestó: no «acaban de entrar». */
let primeras: ReadonlySet<string> | null = null
/** Contestó que a esta persona no le tocan. */
let negada = false
/** Cambia cada vez que el servidor hace algo de lo tocado: una lectura que salió antes ya no vale. */
let hechos = 0
/** Cuál se pidió al último, y cuál es la última que se puso: una que contesta tarde ya es de antes. */
let pedida = 0
let ultima = 0
/** Las estaciones y los minutos vienen con las comandas. Si se están cambiando aquí, Configuración decide (datos/cocina-ajustes.ts). */
let alLlegarElNegocio: (n: ReturnType<typeof negocioDe>) => void = ponerDelNegocio
export const conAjustes = (f: typeof alLlegarElNegocio) => void (alLlegarElNegocio = f)
const retenidas = new Map<string, number>()
const tropiezos = new Map<string, number>()

/** Alguien empieza (entró, recargó o relevó a quien estaba). Va después de `empezarSalon`, que vacía la pantalla. */
export function empezarCocina(persona: Persona) {
  yo = persona
  llegado = null
  primeras = null
  negada = false
  cambioLoDeOrden()
  retenidas.forEach((reloj) => window.clearTimeout(reloj))
  retenidas.clear()
  try {
    const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Llegado | null
    if (v?.de !== persona.id) return
    llegado = v
    pintar()
  } catch {
    llegado = null
  }
}
/** Alguien sale: lo que esta pestaña recordaba de sus comandas se va con él. Lo que tocó y no se ha mandado, no. */
export function olvidarCocina() {
  yo = null
  llegado = null
  cambioLoDeOrden()
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {}
}

/** Pide lo que haya cambiado y, en cuanto `cuando` lo permita, lo pone. */
export async function traerCocina(cuando?: () => Promise<void>, sola = false): Promise<void> {
  const de = yo
  const van = hechos
  const esta = ++pedida
  const huella = llegado?.datos.huella
  const { datos } = await pedir<CocinaPorEstacion | CocinaIgual>('cocina', huella ? { huella } : {}, { sola })
  await cuando?.()
  if (!de || yo !== de) return
  // Mientras contestaba, el servidor hizo algo de lo que se tocó aquí: esto es de antes.
  if (hechos !== van) return traerCocina(cuando, sola)
  if (esta < ultima) return
  ultima = esta
  const volvio = negada
  negada = false
  if ('igual' in datos) return volvio ? pintar() : undefined
  primeras ??= new Set(datos.comandas.map((c) => c.pedidoId))
  llegado = { de: de.id, datos, desfase: Date.parse(datos.ahora) - Date.now() }
  recordar()
  pintar()
}

/** Se mandó, se canceló o volvió algo: no espera a la siguiente vuelta. Si no se pudo, la trae el vigía. */
export const cocinaYa = () => (yo && !negada ? traerCocina().catch(() => undefined) : Promise.resolve())

/** No se pueden ver (su puesto, su plan): lo dice el servidor. Las que ya estaban se quedan. */
export function noHayComandas(porque: string) {
  negada = true
  cambioLoDeOrden()
  poner({ ...estado, cocina: cocinaDeAhora(estado.mesas), comandasDelMotor: { llegaron: !!llegado, porque } })
}

/**
 * De quién es una bolsa no se queda en el aparato: al recargar se ve su número, y el nombre llega con la respuesta. Por eso va sin
 * huella: con ella, el servidor sólo diría que nada cambió. Las alergias y las notas sí se quedan: sin red se sigue cocinando.
 */
const sinNombres = (k: string, v: unknown) => (k === 'huella' ? '' : k === 'paraLlevar' && v && typeof v === 'object' ? { ...v, nombre: null } : v)
function recordar() {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(llegado, sinNombres))
  } catch {
    // Sin almacenamiento: al recargar se espera la respuesta.
  }
}

function pintar() {
  if (!llegado) return
  alLlegarElNegocio(negocioDe(llegado.datos))
  cambioLoDeOrden()
  poner({ ...estado, cocina: cocinaDeAhora(estado.mesas), comandasDelMotor: { llegaron: true } })
}

let porArmar = true
/** Orden mandó algo, leyó una cuenta o supo cómo se llama una: la próxima vez se arman otra vez. */
export const cambioLoDeOrden = () => void (porArmar = true)
let conMesas: Sesion['mesas'] | undefined
let armadas: readonly Comanda[] = []
let textos = new Map<string, Readonly<{ texto: string; comanda: Comanda }>>()

/** Todas, como se ven ahora. Si nada cambió, son las mismas: la pantalla ni se entera. */
export function cocinaDeAhora(mesas: Sesion['mesas']): readonly Comanda[] {
  if (!porArmar && mesas === conMesas) return armadas
  porArmar = false
  conMesas = mesas
  const suyas = delServidor(mesas)
  const faltan = orden.faltan(llegado && !negada ? new Set(llegado.datos.comandas.map((c) => c.pedidoId)) : null)
  const ids = new Set(faltan.map((c) => c.id))
  const todas = [...suyas.filter((c) => !ids.has(c.id)), ...faltan].sort((a, b) => a.entro - b.entro)
  const antes = textos
  textos = new Map(
    todas.map((comanda) => {
      const texto = JSON.stringify(comanda)
      const ya = antes.get(comanda.id)
      return [comanda.id, ya?.texto === texto ? ya : { texto, comanda }]
    }),
  )
  const son = [...textos.values()].map((x) => x.comanda)
  if (son.length !== armadas.length || son.some((c, i) => c !== armadas[i])) armadas = son
  return armadas
}

function delServidor(mesas: Sesion['mesas']): readonly Comanda[] {
  if (!llegado) return []
  const { datos, desfase } = llegado
  const mesaDe = new Map(mesas.flatMap((m) => (m.cuenta ? [[m.cuenta, m.n] as const] : [])))
  const conocidas = new Map<string, Conocida>()
  const son = misToques().reduce(conToque, datos.comandas).filter((c) => {
    const ya = orden.conocida(c)
    // Si se cambió de mesa, el mapa lo sabe antes que su comanda.
    if (ya !== null) conocidas.set(c.pedidoId, { mesa: mesaDe.get(c.cuentaId), ...(ya ?? { id: c.pedidoId }) })
    return ya !== null
  })
  return comandasDe(son, {
    desfase,
    general: datos.estaciones.find((e) => e.general)?.id ?? '',
    meseros: MESEROS,
    deAntes: (id) => primeras?.has(id) ?? true,
    retenida: (id) => retenidas.has(id),
    conocida: (id) => conocidas.get(id),
  })
}

// ─── Lo que se toca ─────────────────────────────────────────────────────────

/** Se acaba de terminar algo aquí: aunque el pedido quede completo, se queda un momento para poder regresarlo. */
export function retener(pedido: string) {
  window.clearTimeout(retenidas.get(pedido))
  retenidas.set(pedido, window.setTimeout(() => dejarIr(pedido), SE_RETIENE))
}
/** Sale ya. */
export function dejarIr(pedido: string) {
  window.clearTimeout(retenidas.get(pedido))
  if (retenidas.delete(pedido)) pintar()
}

/** El toque que se está armando: lo que se toca de un jalón en varias mesas va en un solo envío. */
let abierto: Toque | null = null
const juntos = (a: Toque['platillos'], b: Toque['platillos']): Toque['platillos'] => {
  const de = new Map(a.map((x) => [x.cuentaId, x.ids]))
  for (const { cuentaId, ids } of b) de.set(cuentaId, [...new Set([...(de.get(cuentaId) ?? []), ...ids])])
  return [...de].map(([cuentaId, ids]) => ({ cuentaId, ids }))
}

/** Se ve ya, queda guardado en el aparato y se manda. */
export function tocar(hacia: Hacia, cuentaId: string | undefined, ids: readonly string[]) {
  if (!yo || !llegado || !cuentaId || !ids.length) return
  const suyos = [{ cuentaId, ids }]
  // Regresar va cuenta por cuenta: así es su comando.
  const cabe = abierto?.hacia === hacia && (hacia !== 'regresa' || abierto.platillos[0]!.cuentaId === cuentaId)
  if (!abierto) queueMicrotask(mandarYa)
  const ahora = Date.now()
  abierto = cabe ? { ...abierto!, platillos: juntos(abierto!.platillos, suyos) } : { clave: crypto.randomUUID(), de: yo.id, hacia, platillos: suyos, hechoEn: new Date(ahora + llegado.desfase).toISOString(), cuando: ahora }
  anotarToque(abierto)
  pintar()
}
function mandarYa() {
  abierto = null
  const de = yo
  // Lo que se toque justo cuando la fila se está cerrando va en otra vuelta.
  const faltan = () => (misToques().length ? mandarToques() : undefined)
  mandarToques().then(faltan).catch((e: unknown) => {
    // Sin red o sin respuesta: se queda en la cola y lo repite el vigía.
    if (e instanceof FalloMotor && e.codigo === 'NO_AUTENTICADO' && de && yo === de) terminoLaSesion()
  })
}

const envioDe = ({ hacia, platillos, hechoEn }: Toque) => {
  if (hacia === 'enterado') return ['cancelacion-vista', { platillos: platillos.flatMap((x) => x.ids) }] as const
  if (hacia === 'regresa') return ['regresar-platillos', { cuentaId: platillos[0]!.cuentaId, platillos: platillos[0]!.ids }] as const
  return ['mover-platillos', { platillos, hacia, hechoEn }] as const
}

let mandando: Promise<void> | null = null
/** Manda lo que falte, uno por uno y en orden. Lanza si no hubo respuesta: lo que falta se queda guardado. */
export const mandarToques = (): Promise<void> => (mandando ??= vaciar().finally(() => (mandando = null)))
async function vaciar() {
  for (let t = misToques()[0]; t; t = misToques()[0]) {
    const [ruta, cuerpo] = envioDe(t)
    try {
      const { datos } = await pedir<PlatillosDeVarias | { vistos: readonly string[] }>(ruta, cuerpo, { clave: t.clave })
      paso(t, datos)
    } catch (e) {
      if (!(e instanceof FalloMotor) || !esRechazo(e, t)) throw e
      noPaso(t, e.message || 'El servidor no lo pudo guardar.')
    }
  }
}
/** Contestó que no y no va a cambiar. Lo demás (sin red, otra vez el mismo en camino, se venció la sesión) se repite. */
function esRechazo({ codigo }: FalloMotor, { clave }: Toque) {
  if (codigo === SERVIDOR) {
    tropiezos.set(clave, (tropiezos.get(clave) ?? 0) + 1)
    return tropiezos.get(clave)! >= TROPIEZOS
  }
  return ![SIN_RESPUESTA, 'COMANDO_EN_CURSO', 'NO_AUTENTICADO'].includes(codigo)
}

function paso(t: Toque, r: PlatillosDeVarias | { vistos: readonly string[] }) {
  soltarToque(t.clave)
  // Contestó cuando ya había entrado alguien más: quedó hecho, y no es asunto suyo.
  if (!llegado || personaActual()?.id !== t.de) return
  hechos++
  const antes = llegado.datos.comandas
  const movidos = 'vistos' in r ? r.vistos.map((id) => ({ id, estado: 'visto' as const })) : r.movidos
  const quedan = new Map<string, EstadoDelPlatillo | 'visto'>(movidos.map((m) => [m.id, m.estado]))
  // Sin huella: la próxima vez se piden completas, y manda lo que diga el servidor.
  llegado = { ...llegado, datos: { ...llegado.datos, comandas: conEstados(antes, quedan, t.hechoEn), huella: '' } }
  recordar()
  pintar()
  if ('vistos' in r) return
  for (const [mesa, porque] of porMesa(r.noSePudo.map((x) => [x.id, x.porque]))) decirQueNo(mesa, porque)
  const otros = seAdelantaron(antes, t, r.movidos)
  for (const [mesa, estado] of porMesa(otros.map((x) => [x.id, x.estado]))) avisar({ titulo: `${mesa} ya iba más adelante`, detalle: estado === 'entregado' ? 'Alguien ya lo había servido.' : 'Alguien ya lo había terminado.' })
}

function noPaso(t: Toque, porque: string) {
  soltarToque(t.clave)
  tropiezos.delete(t.clave)
  if (personaActual()?.id !== t.de) return
  hechos++
  // Que se vea cómo está de verdad, no como se tocó.
  if (llegado) llegado = { ...llegado, datos: { ...llegado.datos, huella: '' } }
  const ids = t.platillos.flatMap((x) => x.ids)
  const mesas = porMesa(ids.map((id) => [id, porque]))
  pintar()
  if (mesas.size) mesas.forEach((dice, mesa) => decirQueNo(mesa, dice))
  else decirQueNo('Una comanda', porque)
}
const decirQueNo = (mesa: string, porque: string) => avisar({ titulo: `${mesa}: no se pudo`, detalle: porque, tono: 'alerta' })
/** Un aviso por mesa, no uno por platillo. */
const porMesa = <T,>(son: readonly (readonly [string, T])[]) =>
  new Map(son.flatMap(([id, dice]) => estado.cocina.filter((c) => c.piezas.some((p) => p.id === id)).map((c) => [deQuien(c), dice] as const)))
