import { useSyncExternalStore } from 'react'

import { MOVIMIENTOS_CAJA, TICKETS_EJEMPLO, TURNO, type Metodo } from '~/data/caja'
import { CLIENTES_EJEMPLO, type Cliente } from '~/data/clientes'
import { comandasIniciales, faseDeComanda, hechasDe, idDeRonda, pendiente, piezasDeLineas, RONDA_EJEMPLO, type Comanda, type FalloEnvio } from '~/data/cocina'
import { COMANDA_EJEMPLO, MESA_EJEMPLO, platillo, totalDe, valorDe, type Linea, type Opciones } from '~/data/menu'
import { siguienteNumero } from '~/data/papel'
import { horaDelTurno, type EstadoMesa } from '~/data/restaurante'
import { SALON_INICIAL, subyacente, type CocinaDeMesa, type Mesa } from '~/data/salon'

import type { Fase } from './idavuelta'
import { ajustesPapel } from './papel-negocio'
import { prefs } from './prefs'

// Lo que pasa en el turno mientras la página está abierta: el estado de las mesas, la mesa que se
// atiende, la comanda de cada una, lo que hay en cocina y lo cobrado. Vive en memoria (al recargar
// vuelve al ejemplo): es lo que une el mapa de mesas con tomar orden, cocina, cobrar y el corte.

/**
 * Un pago: una cuenta completa o una de sus partes (todas llevan el folio del ticket). `total` es el consumo ya con
 * descuento; la propina va aparte. `ejemplo`: es de antes de abrir la página y su venta ya va en las cifras del día.
 */
export type Pago = { folio: string; hora: string; mesa: number; metodo: Metodo; total: number; propina: number; cliente?: string; cancelado?: { motivo: string; autorizo: string }; ejemplo?: boolean }

/** El turno de caja abierto: quién lo abrió, a qué hora y con cuánto. `desde`: el primer pago que le toca. */
export type Turno = { abrio: string; quien: string; fondo: number; folio: string; desde: number; ejemplo?: boolean }
/** Efectivo que entra o sale del cajón sin ser una venta. */
export type Movimiento = { id: string; hora: string; concepto: string; monto: number; quien?: string }
/** Un descuento a toda la cuenta, con su porqué y, si pasó del tope, quién lo autorizó. */
export type Descuento = { tipo: 'pct' | 'monto'; valor: number; motivo: string; autorizo?: string }
/** Lo que se canceló después de mandado o de cobrado: es lo que la dueña revisa. */
export type Cancelacion = { id: string; hora: string; clase: 'platillo' | 'ticket'; mesa: number; detalle: string; monto: number; motivo: string; quien: string; autorizo: string }
/** Una cortesía o un descuento ya aplicado, para el reporte. */
export type Rebaja = { id: string; hora: string; clase: 'descuento' | 'cortesia'; mesa: number; detalle: string; monto: number; motivo: string; quien: string; autorizo?: string }

export type Sesion = {
  mesas: readonly Mesa[]
  /** La mesa que se está atendiendo. */
  mesa: number
  comandas: Readonly<Record<number, readonly Linea[]>>
  /** Lo que cada mesa ya consumió sin detalle de platillos (las que no son la del ejemplo). */
  previo: Readonly<Record<number, number>>
  /** Las comandas de cocina: las que van en camino, las que se cocinan, las del pase y las ya servidas. Nunca se borran. */
  cocina: readonly Comanda[]
  /** Los pagos del día que se pueden ver: los últimos del ejemplo y lo cobrado desde que se abrió la página. */
  pagos: readonly Pago[]
  /** La caja: `null` es cerrada (no se cobra hasta abrirla). */
  turno: Turno | null
  /** El turno que se acaba de cerrar, por si se reabre. */
  turnoPrevio: Turno | null
  /** Lo que el último corte dejó en el cajón: con eso se espera que abra el siguiente turno. */
  fondoDejado: number
  /** Entradas y salidas de efectivo de este turno (el fondo va en el turno). */
  movimientos: readonly Movimiento[]
  descuentos: Readonly<Record<number, Descuento>>
  cancelaciones: readonly Cancelacion[]
  rebajas: readonly Rebaja[]
  clientes: readonly Cliente[]
  /** El cliente de cada mesa (su id), si se le puso nombre a la cuenta. */
  clienteDe: Readonly<Record<number, string>>
}

// ─── Lo que cada mesa tiene en cocina ───────────────────────────────────────
// Se deriva de las comandas cada vez que algo cambia, y se guarda en la mesa: así el mapa, el selector de mesas y lo
// que dice el lector de pantalla lo traen sin preguntar por la cocina.

/** Qué ronda le importa primero al mesero: la que no llegó, la que ya puede llevar, la que va en camino, y luego las demás. */
const PRIMERO: Record<Fase, number> = { fallo: 0, listo: 1, enviando: 2, encurso: 3, recibido: 4 }

function resumenDeCocina(cocina: readonly Comanda[], n: number): { cocina?: CocinaDeMesa; desde?: number } {
  let mejor: Comanda | undefined
  let desde: number | undefined
  for (const c of cocina) {
    if (c.mesa !== n || !pendiente(c)) continue
    if (desde === undefined || c.entro < desde) desde = c.entro
    if (!mejor || PRIMERO[faseDeComanda(c)] < PRIMERO[faseDeComanda(mejor)]) mejor = c
  }
  if (!mejor) return {}
  const fase = faseDeComanda(mejor)
  return { desde, cocina: { ronda: mejor.id, fase, hechas: hechasDe(mejor), total: mejor.piezas.length, desde: fase === 'listo' ? mejor.salio! : mejor.entro } }
}

const mismaCocina = (a?: CocinaDeMesa, b?: CocinaDeMesa) => a === b || (!!a && !!b && a.ronda === b.ronda && a.fase === b.fase && a.hechas === b.hechas && a.total === b.total && a.desde === b.desde)

/** Pone en cada mesa lo que tiene en cocina y, si espera su comida, los minutos que lleva desde que salió la comanda. */
function conCocina(s: Sesion): Sesion {
  let cambio = false
  const ahora = Date.now()
  const mesas = s.mesas.map((m) => {
    const r = resumenDeCocina(s.cocina, m.n)
    const espera = subyacente(m) === 'esperando' && r.desde !== undefined ? Math.max(0, Math.floor((ahora - r.desde) / 60_000)) : m.espera
    if (mismaCocina(m.cocina, r.cocina) && espera === m.espera) return m
    cambio = true
    return { ...m, cocina: r.cocina, espera }
  })
  return cambio ? { ...s, mesas } : s
}

/** El turno con el que abre el ejemplo: lo abrió caja a la una, con el fondo de siempre. */
const FONDO_EJEMPLO = MOVIMIENTOS_CAJA[0].monto
const TURNO_EJEMPLO: Turno = { abrio: TURNO.abrio, quien: TURNO.cajera, fondo: FONDO_EJEMPLO, folio: TURNO.folio, desde: 0, ejemplo: true }
const MOVIMIENTOS_EJEMPLO: readonly Movimiento[] = MOVIMIENTOS_CAJA.slice(1).map((m, i) => ({ ...m, id: `e${i}` }))

let estado: Sesion = conCocina({
  mesas: SALON_INICIAL,
  mesa: MESA_EJEMPLO,
  comandas: { [MESA_EJEMPLO]: COMANDA_EJEMPLO.map((l) => ({ ...l, ronda: RONDA_EJEMPLO })) },
  previo: Object.fromEntries(SALON_INICIAL.filter((m) => m.n !== MESA_EJEMPLO).map((m) => [m.n, m.consumo])),
  cocina: comandasIniciales(),
  pagos: TICKETS_EJEMPLO.map((t) => ({ ...t, ejemplo: true })),
  turno: prefs().cajaAlEmpezar === 'cerrada' ? null : TURNO_EJEMPLO,
  turnoPrevio: null,
  fondoDejado: FONDO_EJEMPLO,
  movimientos: MOVIMIENTOS_EJEMPLO,
  descuentos: {},
  cancelaciones: [],
  rebajas: [],
  clientes: CLIENTES_EJEMPLO,
  clienteDe: {},
})
const oyentes = new Set<() => void>()
function poner(siguiente: Sesion) {
  estado = conCocina(siguiente)
  oyentes.forEach((o) => o())
}
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
/** Para lo que vive fuera de React (la cocina simulada): avisa cada vez que cambia el turno. */
export const alCambiarSesion = suscribir
/** Vuelve a contar los minutos de espera de las mesas (los relojes de cocina avanzan solos; los del mapa, con esto). */
export const latir = () => poner({ ...estado })

export const sesion = () => estado
export const useSesion = () => useSyncExternalStore(suscribir, sesion)

const conMesa = (n: number, cambio: Partial<Mesa>) => estado.mesas.map((m) => (m.n === n ? { ...m, ...cambio } : m))

const centavos = (x: number) => Math.round(x * 100) / 100

export const lineasDe = (s: Sesion, n: number) => s.comandas[n] ?? []
/** Lo consumido antes de descuentos: lo previo sin detalle más su comanda (las cortesías suman cero). */
export const brutoDe = (s: Sesion, n: number) => (s.previo[n] ?? 0) + totalDe(lineasDe(s, n))
/** Cuánto baja un descuento una cuenta de `bruto`. */
export const montoDescuento = (d: Descuento | undefined, bruto: number) => (!d ? 0 : centavos(Math.min(bruto, d.tipo === 'pct' ? (bruto * d.valor) / 100 : d.valor)))
/** Qué parte de la cuenta es: un descuento en monto también se dice en porcentaje (el tope de gerencia va en %). */
export const pctDescuento = (d: Descuento | undefined, bruto: number) => (!d || bruto <= 0 ? 0 : d.tipo === 'pct' ? d.valor : (Math.min(bruto, d.valor) / bruto) * 100)
export const descuentoDe = (s: Sesion, n: number) => montoDescuento(s.descuentos[n], brutoDe(s, n))
/** Lo que la mesa debe: su consumo menos el descuento de la cuenta. */
export const consumoDe = (s: Sesion, n: number) => centavos(brutoDe(s, n) - descuentoDe(s, n))

export function elegirMesa(n: number) {
  if (n !== estado.mesa) poner({ ...estado, mesa: n })
}

/** Lo que una mesa deja atrás al cambiar de estado: nada de lo anterior se arrastra. */
const LIMPIA: Partial<Mesa> = { comensales: 0, minutos: 0, consumo: 0, cuentaHace: undefined, espera: undefined, antes: undefined, llamada: undefined, unidaCon: undefined, motivo: undefined, cobrado: undefined, pagoHace: undefined }

const sin = <T,>(mapa: Readonly<Record<number, T>>, ns: readonly number[]) => Object.fromEntries(Object.entries(mapa).filter(([k]) => !ns.includes(Number(k)))) as Record<number, T>
const sinComanda = (...ns: number[]) => ({
  comandas: { ...estado.comandas, ...Object.fromEntries(ns.map((n) => [n, []])) },
  previo: { ...estado.previo, ...Object.fromEntries(ns.map((n) => [n, 0])) },
  descuentos: sin(estado.descuentos, ns),
  clienteDe: sin(estado.clienteDe, ns),
})

/**
 * Pasa una mesa a otro estado. Si está llamando o unida, el cambio se anota debajo (en `antes`): sigue
 * llamando o unida, y al atender o separar vuelve ya con su nuevo estado.
 */
function avanzar(m: Mesa, a: EstadoMesa, extra: Partial<Mesa> = {}): Mesa {
  return m.estado === 'llamando' || m.estado === 'unida' ? { ...m, antes: a, ...extra } : { ...m, estado: a, ...extra }
}
const cambiarA = (n: number, a: EstadoMesa, extra?: Partial<Mesa>) => estado.mesas.map((m) => (m.n === n ? avanzar(m, a, extra) : m))

/** Sienta gente en una mesa libre o reservada: queda «sentada», todavía sin pedir. */
export function abrirMesa(n: number, comensales: number, mesero: number) {
  poner({ ...estado, mesa: n, mesas: conMesa(n, { ...LIMPIA, estado: 'sentada', comensales, mesero, reserva: undefined }), ...sinComanda(n) })
}

export function liberarMesa(n: number) {
  poner({ ...estado, mesas: conMesa(n, { ...LIMPIA, estado: 'libre', reserva: undefined }), ...sinComanda(n) })
}

/** Deshace «Liberar reserva»: la mesa vuelve a como estaba, si nadie la ocupó entretanto. */
export function restaurarReserva(antes: Mesa) {
  const ahora = estado.mesas.find((m) => m.n === antes.n)
  if (ahora?.estado !== 'libre') return false
  poner({ ...estado, mesas: conMesa(antes.n, antes) })
  return true
}

/**
 * Deshace lo último que se le hizo a una mesa (abrirla, pedir su cuenta, sacarla de servicio): vuelve a como estaba,
 * si sigue en el estado al que se le llevó. Si entretanto pasó algo más, no la toca y lo dice.
 */
export function restaurarMesa(antes: Mesa, si: EstadoMesa) {
  const ahora = estado.mesas.find((m) => m.n === antes.n)
  if (!ahora || ahora.estado !== si || (si === 'sentada' && lineasDe(estado, antes.n).length > 0)) return false
  poner({ ...estado, mesas: conMesa(antes.n, antes) })
  return true
}

/** Sirve lo que una mesa tenía en cocina: sus comandas quedan servidas y, si esperaba su comida, pasa a «comiendo». */
export function servirMesa(n: number) {
  const ahora = Date.now()
  const cocina = estado.cocina.map((c) => (c.mesa === n && pendiente(c) && !c.envio ? cerrada(c, ahora) : c))
  const m = estado.mesas.find((x) => x.n === n)
  poner({ ...estado, cocina, mesas: m && subyacente(m) === 'esperando' ? cambiarA(n, 'comiendo', { espera: undefined }) : estado.mesas })
}

export function pedirCuenta(n: number) {
  poner({ ...estado, mesas: cambiarA(n, 'cuenta', { cuentaHace: 0, espera: undefined }) })
}

/** La cuenta llega a la mesa: de «pidieron la cuenta» a «por cobrar». */
export function llevarCuenta(n: number) {
  poner({ ...estado, mesas: cambiarA(n, 'cobrar') })
}

/** Cobrada: la mesa (y su pareja, si estaba unida) pasa a «por limpiar» y suelta su comanda. */
export function cobrarMesa(n: number) {
  const m = estado.mesas.find((x) => x.n === n)
  const grupo = m?.unidaCon && estado.mesas.find((x) => x.n === m.unidaCon)?.unidaCon === n ? [n, m.unidaCon] : [n]
  const cobrado = consumoDe(estado, n)
  // Lo que quedara en cocina de una mesa que ya pagó se da por servido: no se queda esperando a nadie.
  const ahora = Date.now()
  const cocina = estado.cocina.map((c) => (grupo.includes(c.mesa) && pendiente(c) ? cerrada(c, ahora) : c))
  // Si la cuenta tenía cliente, esta visita ya cuenta: cuántas lleva, cuánto dejó y qué pidió.
  const quien = estado.clienteDe[n]
  const pedido = lineasDe(estado, n)
    .slice()
    .sort((a, b) => valorDe(b) - valorDe(a))
    .slice(0, 3)
    .map((l) => platillo(l.platillo).nombre)
    .join(', ')
  const clientes = quien ? estado.clientes.map((c) => (c.id === quien ? { ...c, visitas: c.visitas + 1, gasto: centavos(c.gasto + cobrado), ultima: 'hoy', ultimoPedido: pedido || c.ultimoPedido } : c)) : estado.clientes
  poner({ ...estado, cocina, clientes, mesas: estado.mesas.map((x) => (grupo.includes(x.n) ? { ...x, ...LIMPIA, estado: 'limpiar', cobrado: x.n === n ? cobrado : undefined, pagoHace: 0 } : x)), ...sinComanda(...grupo) })
}

/** Ya la limpiaron: vuelve a estar libre. */
export function limpiarMesa(n: number) {
  poner({ ...estado, mesas: conMesa(n, { ...LIMPIA, estado: 'libre' }) })
}

/** Piden al mesero (o se pasó el tiempo): la mesa guarda lo que era para volver a eso. */
export function llamar(n: number, motivo: 'mesero' | 'tiempo' = 'mesero') {
  const m = estado.mesas.find((x) => x.n === n)
  if (!m || m.estado === 'llamando' || m.estado === 'libre' || m.estado === 'reservada' || m.estado === 'limpiar' || m.estado === 'fuera') return
  poner({ ...estado, mesas: conMesa(n, { estado: 'llamando', antes: m.estado === 'unida' ? 'unida' : m.estado, llamada: { motivo, hace: 0 } }) })
}

/** El mesero atiende la llamada: la mesa vuelve a donde estaba. */
export function atender(n: number) {
  const m = estado.mesas.find((x) => x.n === n)
  if (m?.estado !== 'llamando') return
  poner({ ...estado, mesas: conMesa(n, { estado: m.antes ?? 'comiendo', antes: undefined, llamada: undefined }) })
}

/** Une una mesa con gente a una libre: las dos quedan «unidas» y comparten la cuenta de la primera. */
export function unirMesas(n: number, con: number) {
  const a = estado.mesas.find((x) => x.n === n)
  const b = estado.mesas.find((x) => x.n === con)
  if (!a || !b || b.estado !== 'libre' || a.estado === 'unida') return
  poner({
    ...estado,
    mesas: estado.mesas.map((x) =>
      x.n === n ? { ...x, antes: subyacente(x), estado: 'unida', unidaCon: con, llamada: undefined } : x.n === con ? { ...x, ...LIMPIA, estado: 'unida', antes: 'libre', unidaCon: n, mesero: a.mesero, comensales: Math.min(b.sillas, 2), minutos: a.minutos } : x,
    ),
  })
}

/** Separa un grupo: cada mesa vuelve a lo que era. La pareja que no tenía cuenta propia queda libre. */
export function separarMesas(n: number) {
  const m = estado.mesas.find((x) => x.n === n)
  if (m?.estado !== 'unida') return
  const grupo = [n, m.unidaCon]
  poner({
    ...estado,
    mesas: estado.mesas.map((x) => {
      if (!grupo.includes(x.n)) return x
      const vuelve = x.antes ?? 'comiendo'
      return vuelve === 'libre' ? { ...x, ...LIMPIA, estado: 'libre' } : { ...x, estado: vuelve, antes: undefined, unidaCon: undefined }
    }),
  })
}

/** Una mesa libre o por limpiar sale de servicio, con su motivo. */
export function ponerFuera(n: number, motivo: string) {
  poner({ ...estado, mesas: conMesa(n, { ...LIMPIA, estado: 'fuera', motivo }) })
}

export function quitarFuera(n: number) {
  poner({ ...estado, mesas: conMesa(n, { ...LIMPIA, estado: 'libre' }) })
}

let serie = 0
const mismas = (a: Opciones, b: Opciones) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())

/** Agrega a la comanda. Si ya hay una línea igual sin enviar, le suma; si no, abre una nueva. */
export function agregar(n: number, platillo: string, opciones: Opciones, cantidad = 1, nota?: string) {
  const lineas = lineasDe(estado, n)
  const igual = lineas.find((l) => !l.enviada && l.platillo === platillo && (l.nota ?? '') === (nota ?? '') && mismas(l.opciones, opciones))
  const siguientes = igual ? lineas.map((l) => (l === igual ? { ...l, cantidad: l.cantidad + cantidad } : l)) : [...lineas, { id: `n${++serie}`, platillo, cantidad, opciones, nota, enviada: false }]
  poner({ ...estado, comandas: { ...estado.comandas, [n]: siguientes } })
}

/** Cambia la cantidad de una línea sin enviar; en cero, la quita. */
export function cambiarCantidad(n: number, id: string, cantidad: number) {
  const siguientes = lineasDe(estado, n).flatMap((l) => (l.id !== id ? [l] : cantidad <= 0 ? [] : [{ ...l, cantidad }]))
  poner({ ...estado, comandas: { ...estado.comandas, [n]: siguientes } })
}

/** Cambia cómo va una línea que todavía no sale: sus opciones y su nota. */
export function editarLinea(n: number, id: string, opciones: Opciones, nota?: string) {
  poner({ ...estado, comandas: { ...estado.comandas, [n]: lineasDe(estado, n).map((l) => (l.id === id && !l.enviada ? { ...l, opciones, nota } : l)) } })
}

/** «Va después»: la línea se queda aquí cuando sale lo demás. */
export function marcarDespues(n: number, id: string, despues: boolean) {
  poner({ ...estado, comandas: { ...estado.comandas, [n]: lineasDe(estado, n).map((l) => (l.id === id && !l.enviada ? { ...l, despues: despues || undefined } : l)) } })
}

// ─── La comanda va a cocina y vuelve ────────────────────────────────────────
// Mandar no es «ya quedó»: la comanda sale con `envio` en camino y aquí espera a que cocina conteste. Quién contesta
// (la cocina simulada, site/cocina-simulada.ts) llama a `llegoComanda` o a `falloEnvio`; lo que se toca en la
// pantalla de Cocina (tomarla, tachar, sacarla) mueve el mismo estado, y el mesero lo ve en su comanda y en su mesa.

/** El id que llevará la siguiente ronda de una mesa: lo por enviar ya es esa pieza en pantalla, antes de mandarla. */
export const rondaAbierta = (s: Sesion, n: number) => idDeRonda(n, s.cocina.filter((c) => c.mesa === n).length + 1)
/** Las rondas de una mesa que el mesero todavía sigue (de la más vieja a la más nueva). */
export const rondasDe = (s: Sesion, n: number) => s.cocina.filter((c) => c.mesa === n && pendiente(c))

/** Con comida pedida, la mesa que no pedía pasa a «esperando». La que ya come sigue comiendo: su ronda se ve en su marca. */
const alPedir = (m: Mesa, consumo = m.consumo): Mesa => (subyacente(m) === 'sentada' ? avanzar({ ...m, consumo }, 'esperando', { espera: 0 }) : { ...m, consumo })

/**
 * Lo que sale en el siguiente envío: lo nuevo que no «va después». Si sólo queda lo que va después, eso es lo que
 * sale (el mesero ya está avisando que es su momento).
 */
export function porSalir(lineas: readonly Linea[]) {
  const nuevas = lineas.filter((l) => !l.enviada)
  const ya = nuevas.filter((l) => !l.despues)
  return ya.length ? ya : nuevas
}

/** Manda a cocina lo nuevo, como una ronda. Devuelve la ronda que salió (todavía en camino), o `null` si no había nada. */
export function enviarACocina(n: number): { id: string; piezas: number } | null {
  const lineas = lineasDe(estado, n)
  const nuevas = porSalir(lineas)
  const piezas = nuevas.reduce((s, l) => s + l.cantidad, 0)
  if (!piezas) return null
  const id = rondaAbierta(estado, n)
  const comandas = { ...estado.comandas, [n]: lineas.map((l) => (nuevas.includes(l) ? { ...l, enviada: true, despues: undefined, ronda: id } : l)) }
  const comanda: Comanda = {
    id,
    mesa: n,
    mesero: estado.mesas.find((m) => m.n === n)?.mesero ?? 0,
    entro: Date.now(),
    piezas: piezasDeLineas(id, nuevas),
    envio: { fase: 'enviando', intento: 1 },
    propia: true,
  }
  const siguiente = { ...estado, comandas, cocina: [...estado.cocina, comanda] }
  poner({ ...siguiente, mesas: siguiente.mesas.map((m) => (m.n === n ? alPedir(m, consumoDe(siguiente, n)) : m)) })
  return { id, piezas }
}

const conComanda = (id: string, cambio: (c: Comanda) => Comanda) => estado.cocina.map((c) => (c.id === id ? cambio(c) : c))
const cambiarComanda = (id: string, cambio: (c: Comanda) => Comanda) => poner({ ...estado, cocina: conComanda(id, cambio) })

/** Cocina contestó que la tiene. Si ya la tenía de un intento anterior (su respuesta se perdió), no se duplica. */
export function llegoComanda(id: string) {
  cambiarComanda(id, (c) => {
    if (!c.envio) return c
    const ahora = Date.now()
    return { ...c, envio: undefined, yaEstaba: c.llego !== undefined || undefined, llego: c.llego ?? ahora, supo: ahora }
  })
}

/** Llegó a cocina, pero la respuesta no volvió: cocina la tiene y quien la mandó todavía no lo sabe. */
export function llegoSinAvisar(id: string) {
  cambiarComanda(id, (c) => (c.llego === undefined ? { ...c, llego: Date.now() } : c))
}

/** No se supo que llegara: se queda en quien la mandó, con su porqué, lista para reintentar. */
export function falloEnvio(id: string, fallo: FalloEnvio) {
  cambiarComanda(id, (c) => (c.envio?.fase === 'enviando' ? { ...c, envio: { ...c.envio, fase: 'fallo', fallo } } : c))
}

/** Manda otra vez LA MISMA comanda (mismo id): cocina la reconoce y no la hace dos veces. */
export function reintentarEnvio(id: string) {
  cambiarComanda(id, (c) => (c.envio?.fase === 'fallo' ? { ...c, envio: { fase: 'enviando', intento: c.envio.intento + 1 } } : c))
}

// ─── Cocina ─────────────────────────────────────────────────────────────────

/** Tocar una comanda es tomarla: desde ahí «la vieron». */
const tomada = (c: Comanda, ahora = Date.now()): Comanda => (c.vista ? c : { ...c, vista: ahora })
/** Servida: salió, con todo hecho, y ya está en la mesa. */
const cerrada = (c: Comanda, ahora: number): Comanda => ({ ...c, envio: undefined, llego: c.llego ?? ahora, vista: c.vista ?? ahora, salio: c.salio ?? ahora, servida: ahora, piezas: c.piezas.map((p) => (p.hecha ? p : { ...p, hecha: true })) })

/** Entra a cocina la comanda de otro mesero (las llegadas de ejemplo): su mesa, si aún no pedía, queda esperando. */
export function entraComanda(c: Comanda) {
  poner({ ...estado, cocina: [...estado.cocina, c], mesas: estado.mesas.map((m) => (m.n === c.mesa ? alPedir(m) : m)) })
}

/** Alguien en cocina toma la comanda («Empezar»). */
export function tomarComanda(id: string) {
  cambiarComanda(id, (c) => tomada(c))
}

/** Marca o desmarca una pieza como hecha. */
export function alternarPieza(comanda: string, pieza: string) {
  cambiarComanda(comanda, (c) => ({ ...tomada(c), piezas: c.piezas.map((p) => (p.id === pieza ? { ...p, hecha: !p.hecha } : p)) }))
}

/** Una estación termina sus piezas de una comanda. */
export function terminarPiezas(comanda: string, piezas: readonly string[]) {
  cambiarComanda(comanda, (c) => ({ ...tomada(c), piezas: c.piezas.map((p) => (piezas.includes(p.id) ? { ...p, hecha: true } : p)) }))
}

/** La comanda sale de cocina: queda en el pase, lista para servir. */
export function sacarComanda(id: string) {
  const ahora = Date.now()
  cambiarComanda(id, (c) => ({ ...tomada(c, ahora), salio: ahora, piezas: c.piezas.map((p) => ({ ...p, hecha: true })) }))
}

/** Se regresa a la cola una que salió por error. */
export function regresarComanda(id: string) {
  cambiarComanda(id, (c) => ({ ...c, salio: undefined, servida: undefined }))
}

/** El mesero llevó esta ronda a su mesa. Si era lo que esperaban para empezar a comer, la mesa pasa a «comiendo». */
export function servirComanda(id: string) {
  const c = estado.cocina.find((x) => x.id === id)
  if (!c || c.servida) return
  const ahora = Date.now()
  const cocina = conComanda(id, (x) => cerrada(x, ahora))
  const m = estado.mesas.find((x) => x.n === c.mesa)
  const quedan = cocina.some((x) => x.mesa === c.mesa && pendiente(x))
  poner({ ...estado, cocina, mesas: m && subyacente(m) === 'esperando' && !quedan ? cambiarA(c.mesa, 'comiendo', { espera: undefined }) : estado.mesas })
}

// ─── Cobro ──────────────────────────────────────────────────────────────────

/** El folio del siguiente ticket: sigue al último del día. */
export const numeroDeFolio = (s: Sesion) => siguienteNumero(s.pagos.map((p) => p.folio), 4176, ajustesPapel().folioDesde)
export const folioNuevo = (s: Sesion) => `MP-${numeroDeFolio(s)}`

/** Registra un pago (una cuenta completa o una parte: las partes comparten folio). */
export function registrarPago(pago: Omit<Pago, 'hora'>) {
  poner({ ...estado, pagos: [...estado.pagos, { ...pago, hora: horaDelTurno() }] })
}

/** Los tickets del día, del más nuevo al más viejo: cada uno con sus pagos (uno, o las partes en que se dividió). */
export function ticketsDe(s: Sesion, desde = 0) {
  const porFolio = new Map<string, Pago[]>()
  for (const p of s.pagos.slice(desde)) porFolio.set(p.folio, [...(porFolio.get(p.folio) ?? []), p])
  return [...porFolio.entries()]
    .map(([folio, pagos]) => ({
      folio,
      pagos,
      hora: pagos[pagos.length - 1].hora,
      mesa: pagos[0].mesa,
      total: centavos(pagos.reduce((t, p) => t + p.total, 0)),
      propina: centavos(pagos.reduce((t, p) => t + p.propina, 0)),
      metodos: [...new Set(pagos.map((p) => p.metodo))],
      cancelado: pagos[0].cancelado,
      cliente: pagos[0].cliente,
    }))
    .reverse()
}
export type Ticket = ReturnType<typeof ticketsDe>[number]

/** Los pagos que le tocan al turno abierto (o al que se acaba de cerrar). */
export const pagosDelTurno = (s: Sesion) => s.pagos.slice((s.turno ?? s.turnoPrevio)?.desde ?? 0)

/**
 * Lo cobrado en el turno con un método, sobre las cifras del día de ejemplo: lo cobrado aquí suma; un ticket del
 * ejemplo cancelado resta (su venta ya iba dentro); uno cobrado y cancelado aquí no cuenta.
 */
export const cobradoCon = (s: Sesion, m: Metodo) => centavos(pagosDelTurno(s).reduce((t, p) => t + (p.metodo !== m ? 0 : p.ejemplo ? (p.cancelado ? -p.total : 0) : p.cancelado ? 0 : p.total), 0))
export const propinasCobradas = (s: Sesion) => centavos(pagosDelTurno(s).reduce((t, p) => t + (p.ejemplo ? (p.cancelado ? -p.propina : 0) : p.cancelado ? 0 : p.propina), 0))

// ─── La caja ────────────────────────────────────────────────────────────────

/** El número que tendrá el próximo turno. El que está abierto ya tiene el suyo. */
export const numeroDeCorte = (s: Sesion) => siguienteNumero([(s.turno ?? s.turnoPrevio)?.folio ?? ''], 214, ajustesPapel().corteDesde)

/** Abre la caja: desde aquí se puede cobrar. El turno empieza limpio, con el fondo que se contó. */
export function abrirTurno(fondo: number, quien: string) {
  const k = numeroDeCorte(estado)
  poner({ ...estado, turno: { abrio: horaDelTurno(), quien, fondo, folio: `MP-C-${String(k).padStart(4, '0')}`, desde: estado.pagos.length }, turnoPrevio: null, movimientos: [] })
}

/** El corte cerró el turno: la caja queda cerrada con el fondo que se dejó para mañana. */
export function cerrarTurno(fondoDejado: number) {
  if (!estado.turno) return
  poner({ ...estado, turno: null, turnoPrevio: estado.turno, fondoDejado })
}

/** Reabre el turno que se acababa de cerrar (para corregir el corte). */
export function reabrirTurno() {
  if (estado.turno || !estado.turnoPrevio) return
  poner({ ...estado, turno: estado.turnoPrevio, turnoPrevio: null })
}

/** Para el panel: la caja como al abrir la página, abierta con el turno de ejemplo o cerrada. Devuelve cómo deshacerlo. */
export function ponerCajaDeEjemplo(abierta: boolean) {
  const { turno, turnoPrevio, fondoDejado, movimientos } = estado
  poner({ ...estado, turno: abierta ? TURNO_EJEMPLO : null, turnoPrevio: null, fondoDejado: FONDO_EJEMPLO, movimientos: abierta ? MOVIMIENTOS_EJEMPLO : [] })
  return () => poner({ ...estado, turno, turnoPrevio, fondoDejado, movimientos })
}

let folioMov = 0
/** Efectivo que entra (monto positivo) o sale (negativo) del cajón. Devuelve su id, para deshacerlo. */
export function registrarMovimiento(concepto: string, monto: number, quien?: string) {
  const id = `m${++folioMov}`
  poner({ ...estado, movimientos: [...estado.movimientos, { id, hora: horaDelTurno(), concepto, monto, quien }] })
  return id
}
export function quitarMovimiento(id: string) {
  poner({ ...estado, movimientos: estado.movimientos.filter((m) => m.id !== id) })
}

// ─── Descuentos, cortesías y cancelaciones ──────────────────────────────────
// Todo lo que baja una cuenta o deshace algo ya mandado lleva su porqué y, cuando toca, quién lo autorizó (el PIN de
// gerencia, ui/autorizar.tsx). Queda anotado para los reportes de la dueña.

let folioNota = 0
const nota = () => ({ id: `x${++folioNota}`, hora: horaDelTurno() })
/** La cuenta cambió: lo que la mesa trae a la vista también. */
const conConsumo = (s: Sesion, n: number): Sesion => ({ ...s, mesas: s.mesas.map((m) => (m.n === n ? { ...m, consumo: consumoDe(s, n) } : m)) })

/** Pone (o quita, con `null`) el descuento de una cuenta. */
export function ponerDescuento(n: number, d: Descuento | null, quien = '') {
  const descuentos = d ? { ...estado.descuentos, [n]: d } : sin(estado.descuentos, [n])
  const sig = { ...estado, descuentos }
  const monto = montoDescuento(d ?? undefined, brutoDe(estado, n))
  // En el reporte queda sólo el último descuento de la mesa: cambiarlo no deja dos.
  const rebajas = estado.rebajas.filter((r) => !(r.clase === 'descuento' && r.mesa === n))
  if (d) rebajas.push({ ...nota(), clase: 'descuento', mesa: n, detalle: d.tipo === 'pct' ? `${d.valor}\u00a0% de la cuenta` : 'Monto fijo', monto, motivo: d.motivo, quien, autorizo: d.autorizo })
  poner(conConsumo({ ...sig, rebajas }, n))
}

/** Marca una línea como cortesía (o deja de serlo, con `null`). */
export function ponerCortesia(n: number, id: string, c: { motivo: string; autorizo: string } | null, quien = '') {
  const l = lineasDe(estado, n).find((x) => x.id === id)
  if (!l) return
  const comandas = { ...estado.comandas, [n]: lineasDe(estado, n).map((x) => (x.id === id ? { ...x, cortesia: c ?? undefined } : x)) }
  const rebajas = estado.rebajas.filter((r) => r.id !== `c-${n}-${id}`)
  if (c) rebajas.push({ ...nota(), id: `c-${n}-${id}`, clase: 'cortesia', mesa: n, detalle: `${l.cantidad} × ${platillo(l.platillo).nombre}`, monto: valorDe(l), motivo: c.motivo, quien, autorizo: c.autorizo })
  poner(conConsumo({ ...estado, comandas, rebajas }, n))
}

/**
 * Cancela `cantidad` de una línea que ya salió a cocina. La cuenta baja, cocina lo ve tachado en su comanda (si no
 * lo había sacado) y queda anotado con su porqué y quién lo autorizó.
 */
export function cancelarLinea(n: number, id: string, cantidad: number, datos: { motivo: string; quien: string; autorizo: string }) {
  const l = lineasDe(estado, n).find((x) => x.id === id)
  if (!l) return
  const k = Math.min(cantidad, l.cantidad)
  const comandas = { ...estado.comandas, [n]: lineasDe(estado, n).flatMap((x) => (x.id !== id ? [x] : x.cantidad - k <= 0 ? [] : [{ ...x, cantidad: x.cantidad - k }])) }
  const cocina = estado.cocina.map((c) =>
    c.id !== l.ronda || c.servida
      ? c
      : {
          ...c,
          piezas: c.piezas.map((pz) => {
            if (pz.id !== `${c.id}-${l.id}`) return pz
            const queda = pz.cantidad - k
            return { ...pz, cantidad: Math.max(0, queda), canceladas: (pz.canceladas ?? 0) + k, hecha: queda <= 0 ? true : pz.hecha }
          }),
        },
  )
  const una: Cancelacion = { ...nota(), clase: 'platillo', mesa: n, detalle: `${k} × ${platillo(l.platillo).nombre}`, monto: centavos((valorDe(l) / l.cantidad) * k), ...datos }
  poner(conConsumo({ ...estado, comandas, cocina, cancelaciones: [...estado.cancelaciones, una] }, n))
}

/** Cancela un ticket ya cobrado: deja de contar en la venta y en el cajón, y queda anotado. */
export function cancelarTicket(folio: string, datos: { motivo: string; quien: string; autorizo: string }) {
  const suyos = estado.pagos.filter((p) => p.folio === folio)
  if (!suyos.length || suyos[0].cancelado) return
  const total = centavos(suyos.reduce((t, p) => t + p.total + p.propina, 0))
  const una: Cancelacion = { ...nota(), clase: 'ticket', mesa: suyos[0].mesa, detalle: `Ticket ${folio}`, monto: total, ...datos }
  poner({ ...estado, pagos: estado.pagos.map((p) => (p.folio === folio ? { ...p, cancelado: { motivo: datos.motivo, autorizo: datos.autorizo } } : p)), cancelaciones: [...estado.cancelaciones, una] })
}

// ─── Mover y pasar ──────────────────────────────────────────────────────────

/** Se puede recibir una cuenta: una mesa libre (o recién desocupada por otra mudanza). */
export const recibeCuenta = (m: Mesa) => m.estado === 'libre' || (m.estado === 'limpiar' && m.cobrado === undefined)

/**
 * Muda a la gente con su cuenta a otra mesa: se lleva su comanda, lo que tiene en cocina, su descuento y su cliente.
 * La que dejan queda por limpiar. Devuelve `false` si no se pudo (la de destino ya no está libre, o van unidas).
 */
export function moverCuenta(de: number, a: number) {
  const origen = estado.mesas.find((m) => m.n === de)
  const destino = estado.mesas.find((m) => m.n === a)
  if (!origen || !destino || de === a || !recibeCuenta(destino) || origen.estado === 'unida' || origen.antes === 'unida') return false
  const { estado: e, mesero, comensales, minutos, consumo, cuentaHace, espera, antes, llamada } = origen
  const lleva = <T,>(mapa: Readonly<Record<number, T>>) => {
    const { [de]: suyo, ...resto } = mapa
    return suyo === undefined ? resto : { ...resto, [a]: suyo }
  }
  poner({
    ...estado,
    mesa: estado.mesa === de ? a : estado.mesa,
    mesas: estado.mesas.map((m) => (m.n === a ? { ...m, ...LIMPIA, estado: e, mesero, comensales, minutos, consumo, cuentaHace, espera, antes, llamada, reserva: undefined } : m.n === de ? { ...m, ...LIMPIA, estado: 'limpiar', pagoHace: 0 } : m)),
    comandas: { ...lleva(estado.comandas), [de]: [] },
    previo: { ...lleva(estado.previo), [de]: 0 },
    descuentos: lleva(estado.descuentos),
    clienteDe: lleva(estado.clienteDe),
    cocina: estado.cocina.map((c) => (c.mesa === de && pendiente(c) ? { ...c, mesa: a } : c)),
  })
  return true
}

/** La mesa (y su pareja, si va unida) pasa a otro mesero: lo que tenga en cocina le avisa a quien la recibe. */
export function pasarMesa(n: number, mesero: number) {
  const m = estado.mesas.find((x) => x.n === n)
  if (!m || m.mesero === mesero) return
  const grupo = m.unidaCon ? [n, m.unidaCon] : [n]
  poner({ ...estado, mesas: estado.mesas.map((x) => (grupo.includes(x.n) ? { ...x, mesero } : x)), cocina: estado.cocina.map((c) => (grupo.includes(c.mesa) && pendiente(c) ? { ...c, mesero } : c)) })
}

// ─── Reservas ───────────────────────────────────────────────────────────────

export type Reserva = NonNullable<Mesa['reserva']>

/** Guarda una mesa libre para alguien, a su hora. */
export function reservarMesa(n: number, r: Reserva) {
  const m = estado.mesas.find((x) => x.n === n)
  if (m?.estado !== 'libre') return false
  poner({ ...estado, mesas: conMesa(n, { ...LIMPIA, estado: 'reservada', reserva: r }) })
  return true
}

/** La reserva cambia de mesa (llegaron más, o la suya no se desocupó). */
export function moverReserva(de: number, a: number) {
  const origen = estado.mesas.find((x) => x.n === de)
  const destino = estado.mesas.find((x) => x.n === a)
  if (origen?.estado !== 'reservada' || !origen.reserva || destino?.estado !== 'libre') return false
  poner({ ...estado, mesas: estado.mesas.map((x) => (x.n === de ? { ...x, ...LIMPIA, estado: 'libre', reserva: undefined } : x.n === a ? { ...x, ...LIMPIA, estado: 'reservada', reserva: origen.reserva } : x)) })
  return true
}

// ─── Clientes ───────────────────────────────────────────────────────────────

/** Le pone nombre a la cuenta (o se lo quita, con `null`). */
export function ponerCliente(n: number, id: string | null) {
  poner({ ...estado, clienteDe: id ? { ...estado.clienteDe, [n]: id } : sin(estado.clienteDe, [n]) })
}

let folioCliente = 0
/** Un cliente nuevo: hoy es su primera visita. Devuelve su id. */
export function altaCliente(c: { nombre: string; telefono: string }) {
  const id = `nuevo-${++folioCliente}`
  poner({ ...estado, clientes: [{ id, ...c, visitas: 0, gasto: 0, ultima: 'primera vez', ultimoPedido: '' }, ...estado.clientes] })
  return id
}

// ─── Deshacer ───────────────────────────────────────────────────────────────

/** Deshacer: regresa en su lugar una línea sin enviar que se quitó, si la mesa sigue con gente y no volvió ya. */
export function regresarLinea(n: number, linea: Linea, en: number) {
  const m = estado.mesas.find((x) => x.n === n)
  const lineas = lineasDe(estado, n)
  if (!m || ['libre', 'reservada', 'limpiar', 'fuera'].includes(m.estado) || lineas.some((l) => l.id === linea.id)) return false
  poner({ ...estado, comandas: { ...estado.comandas, [n]: [...lineas.slice(0, en), linea, ...lineas.slice(en)] } })
  return true
}

/** Deshacer «Sale»: la comanda vuelve a cocina tal como estaba, si sigue en el pase sin servir. */
export function restaurarComanda(antes: Comanda) {
  const ahora = estado.cocina.find((c) => c.id === antes.id)
  if (!ahora?.salio || ahora.servida) return false
  cambiarComanda(antes.id, () => antes)
  return true
}
