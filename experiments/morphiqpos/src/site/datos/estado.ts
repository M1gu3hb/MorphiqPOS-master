import type { CuentaEnPantalla, TopeDeDescuento } from '@morphiqpos/contracts'
import { useMemo, useSyncExternalStore } from 'react'

import type { Billetes } from '~/data/billetes'
import { CIFRAS_EJEMPLO, porMetodo, PROPINAS_PAGADAS, SIN_CIFRAS, type Metodo } from '~/data/caja'
import { COCINA, SIN_NADIE } from '~/data/cierre'
import type { Cliente } from '~/data/clientes'
import { minutoDe, type Devolucion, type RenglonDeVenta } from '~/data/tickets'
import { faseDeComanda, hechasDe, idDeRonda, pendiente, porHacerDe, type Comanda } from '~/data/cocina'
import { conIva, type Iva } from '~/data/iva'
import { bolsaDe, esDeLlevar } from '~/data/llevar'
import { conCuenta, estaAbierta, leerMapa, libre, MAPA_DE_SIEMPRE, mismoMapa, puesta, zonasDe, type Mapa } from '~/data/mapa'
import { totalDe, type Linea } from '~/data/menu'
import { siguienteNumero } from '~/data/papel'
import type { Rol } from '~/data/personal'
import { enServicio } from '~/data/restaurante'
import { subyacente, ZONAS, type CocinaDeMesa, type Mesa, type Zonas } from '~/data/salon'
import { pasaDelTope } from '~/data/ventas'

import type { Toma } from '../cobro'
import type { Fase, Vuelta } from '../idavuelta'
import { ajustesPapel } from '../papel-negocio'
import type { ModoDividir } from '../prefs'
import type { Cobro, FalloTerminal } from '../terminal'
import { ivaDelNegocio } from '../venta-guardada'
import { EJEMPLO } from './ejemplo'
import { MOTOR } from './encendido'

// Lo que pasa en el turno mientras la página está abierta: el estado de las mesas, la mesa que se
// atiende, la comanda de cada una, lo que hay en cocina y lo cobrado, y lo que se calcula de ahí. Es lo que une el mapa
// de mesas con tomar orden, cocina, cobrar y el corte. Las pantallas lo leen de aquí (site/sesion.ts) venga de donde
// venga: de la memoria (el ejemplo, que vuelve al recargar) o del motor.

/**
 * Un pago: una cuenta completa o una de sus partes (todas llevan el folio del ticket). `total` es el consumo ya con
 * descuento; la propina va aparte. `ejemplo`: es de antes de abrir la página y su venta ya va en las cifras del día.
 */
export type Pago = { folio: string; hora: string; mesa: number; /** Cómo se llamaba la mesa al cobrarla, si tenía nombre propio. */ lugar?: string; metodo: Metodo; total: number; propina: number; cliente?: string; cancelado?: { motivo: string; autorizo: string; /** La cuenta ya estaba cerrada: ese dinero se devolvió y nadie lo vuelve a deber. */ cerrada?: true }; ejemplo?: boolean; /** El folio del turno en que se cobró. */ turno?: string; /** Lo que se cobró, para encontrarlo y corregirlo en Ventas. */ cuenta?: CuentaCobrada; /** Cómo se había anotado, si se corrigió. */ era?: { metodo: Metodo; propina: number }; /** Con qué billetes pagaron y qué se dio de cambio, si se anotó. */ billetes?: Billetes }
export type CuentaCobrada = { /** Lo que puso su anticipo, en pesos. */ anticipo?: number; renglones: readonly RenglonDeVenta[]; descuento?: { nombre: string; monto: number }; /** El IVA con que se cobró. */ iva?: Iva; mesero?: string; cobro?: string }

/**
 * El turno de caja abierto: quién lo abrió, a qué hora y con cuánto. `dia`: sólo si se abrió otro día («2026-12-21»);
 * no cobra hasta hacer su corte. `ejemplo`: de qué día son las cifras que ya traía al abrir la página.
 */
export type Turno = { abrio: string; quien: string; fondo: number; /** Sólo con el motor: a quien mira no le toca saber con cuánto abrió. */ sinFondo?: true; folio: string; dia?: string; ejemplo?: 'hoy' | 'ayer'; /** Las propinas del equipo que ya estaban en el cajón al abrirlo, aparte del fondo. */ deAntes?: number; /** Ya cerrado: las que su corte dejó en el cajón. */ alEquipo?: number; /** Su corte se corrigió: por qué, y quién lo autorizó. */ reabierto?: Readonly<{ motivo: string; autorizo: string }> }
/** Un corte ya hecho, como lo suma el del día. */
export type CorteHecho = { id: string | null; caja: string; folio: string; quien: string; fecha: string; hora: string; venta: number; propina: number; tickets: number; diferencia: number; motivo?: string; /** A quién se le sigue debiendo propina. */ porDar: readonly { nombre: string; monto: number }[] }
/** Efectivo que entra o sale del cajón sin ser una venta. */
export type Movimiento = { id: string; hora: string; concepto: string; monto: number; /** A quién se le dio, si fue propina. */ para?: string; /** Si fue propina, el último ticket que ya estaba cobrado. */ tras?: string; quien?: string; /** Quién dio su PIN, si lo pedía. */ autorizo?: string; /** El que deshace: suman cero. */ deshace?: string }
/** Un descuento a toda la cuenta, con su porqué y, si pasó del tope, quién lo autorizó. */
export type Descuento = { tipo: 'pct' | 'monto'; valor: number; motivo: string; autorizo?: string; /** El puesto de quien lo dio. */ rol?: Rol; /** Hasta dónde no le hacía falta gerencia cuando lo dio: con ése se revisa si luego baja la cuenta. */ tope?: TopeDeDescuento; /** Su renglón en el reporte (`rebajas`): al quitarlo se va ése, y no los de cuentas ya cobradas en la mesa. */ registro?: string }
/** La propina: un porcentaje de la cuenta o un monto fijo. */
export type Propina = { modo: 'pct' | 'monto'; valor: number }
/**
 * Una cuenta con alguna parte ya cobrada: su folio, y la propina y la división con que se cobró. Cuánto se ha pagado no se
 * anota aquí: son los pagos de ese folio.
 */
export type CobroAbierto = { folio: string; propina: Propina; partes: number; modo: ModoDividir; /** De quién es cada pieza. */ reparto: Readonly<Record<string, number>>; /** Qué partes ya pagaron (desde 0), en el orden de sus pagos. */ pagaron: readonly number[] }
/** Un cobro con tarjeta que ya salió a la terminal: lo que se tomó de la cuenta, y en qué va. `duda`: un intento se quedó sin respuesta, así que pudo cobrarse. */
export type EnTerminal = Readonly<{ toma: Toma; vuelta: Vuelta<Cobro, FalloTerminal>; duda?: boolean; /** Sólo con el motor: por qué no entró a la cuenta algo que ya pasó. */ porque?: string }>
/**
 * Sólo con el motor: la cuenta como la contestó el servidor. `alDia`: aquí no hay nada tocado que le falte, así que su total vale.
 * `ids`: cada línea de la pantalla, cómo la llama el servidor.
 */
export type CuentaViva = Readonly<{ de: CuentaEnPantalla; alDia: boolean; ids: Readonly<Record<string, string>> }>
/** Un cobro con tarjeta que el banco aprobó cuando su cuenta ya no estaba: no es de ninguna venta, y alguien tiene que ver de quién era. */
export type PorAclarar = Readonly<{ mesa: number; lugar?: string; monto: number; hora: string; /** El turno en cuyo corte sale; sin él, en el del siguiente. */ turno?: string; /** Alguien había dicho que no pasó, y el banco contestó después. */ dijo?: Readonly<{ quien: string; hora: string }> }>
/** La terminal no contestó y una persona dijo que ese cobro no pasó. `id`: el del cobro, por si el banco contesta tarde que sí. */
export type NoPaso = Readonly<{ id: string; mesa: number; lugar?: string; monto: number; quien: string; hora: string; turno?: string }>
/** Lo que ya se pagó en línea al reservar, puesto en la cuenta de su mesa. `folio`: el de la reserva. `monto`: en centavos enteros. No es dinero de ninguna caja. */
export type Anticipo = Readonly<{ folio: string; monto: number; cliente?: string; hora: string }>
/** El anticipo de una cuenta que ya se cerró: cuánto pagó de ella, en centavos. Lo que sobra (`monto - usado`) no se regresa solo: lo resuelve gerencia. */
export type AnticipoCerrado = Anticipo & Readonly<{ mesa: number; lugar?: string; usado: number; /** El folio del ticket que cerró la cuenta. */ ticket?: string; /** Es la parte que se le devolvió de esa venta. */ devolucion?: string; /** Se fueron sin pedir nada y nadie más se ha ido de esa mesa: «Deshacer» lo regresa. */ suelto?: boolean; /** El turno en que se cerró. */ turno?: string }>
/** El anticipo de quien reservó y no llegó, o canceló cuando ya no se devolvía. No entró a ninguna caja. `monto`: en centavos enteros. */
export type SeQueda = Readonly<{ folio: string; quien: string; monto: number; porque: 'no-llego' | 'cancelada'; /** El turno en cuyo corte salió. Sin él todavía no sale: va en el primero que se cierre. */ turno?: string }>
/** Lo que se canceló después de mandado o de cobrado: es lo que la dueña revisa. */
export type Cancelacion = { id: string; hora: string; clase: 'platillo' | 'ticket'; mesa: number; detalle: string; monto: number; motivo: string; quien: string; autorizo: string }
/** Una cortesía o un descuento ya aplicado, para el reporte. */
export type Rebaja = { id: string; hora: string; clase: 'descuento' | 'cortesia'; mesa: number; detalle: string; monto: number; motivo: string; quien: string; autorizo?: string }

/** Lo que guarda una caja, esté en el aparato que esté. */
export type EnCaja = {
  /** `null` es cerrada: no se cobra hasta abrirla. */
  turno: Turno | null
  /** El turno que se acaba de cerrar, por si se reabre. */
  turnoPrevio: Turno | null
  /** Lo que el último corte dejó en el cajón: con eso se espera que abra el siguiente turno. `null`: no se ha usado. */
  fondoDejado: number | null
  /** Entradas y salidas de efectivo de este turno (el fondo va en el turno). */
  movimientos: readonly Movimiento[]
  /** Sólo con el motor: las propinas del equipo que se quedaron en ese cajón cerrado. En la demostración van en `turnoPrevio`. */
  delEquipo?: number
}
/** `donde`: el otro aparato en que está abierta. Sin él, está en éste. */
export type OtraCaja = EnCaja & { donde?: string }

export type Sesion = EnCaja & {
  mesas: readonly Mesa[]
  /** La mesa que se está atendiendo. */
  mesa: number
  comandas: Readonly<Record<number, readonly Linea[]>>
  /** Lo que cada mesa ya consumió sin detalle de platillos (las que no son la del ejemplo). */
  previo: Readonly<Record<number, number>>
  /** Las comandas de cocina: las que van en camino, las que se cocinan, las del pase y las ya servidas. Nunca se borran. */
  cocina: readonly Comanda[]
  /** Con el motor: si ya llegaron las comandas y, si no se pueden ver, por qué. */
  comandasDelMotor?: Readonly<{ llegaron: boolean; porque?: string }>
  /** Los pagos del día que se pueden ver: los últimos del ejemplo y lo cobrado desde que se abrió la página. */
  pagos: readonly Pago[]
  /** Cuál caja usa este aparato: `turno`, `movimientos` y lo demás son de ella. `null`: todas están en otros aparatos. */
  aqui: string | null
  /** Las demás cajas del negocio, con lo suyo. */
  otras: Readonly<Record<string, OtraCaja>>
  /** De los turnos que su caja ya no recuerda: la propina del ejemplo menos la que se entregó. */
  propinaDeAntes?: number
  descuentos: Readonly<Record<number, Descuento>>
  /** El último descuento que se quitó solo, porque la cuenta bajó y ya no cabía. */
  quitado?: Readonly<{ mesa: number; descuento: Descuento; porque: 'todo' | 'tope' }>
  /** El IVA con que se abrió cada cuenta: si el negocio lo cambia, las abiertas terminan con el suyo. */
  ivas?: Readonly<Record<number, Iva>>
  /** Sólo con el motor: las que se están viendo, por su mesa (datos/ordenes-vivas.ts). */
  cuentas?: Readonly<Record<number, CuentaViva>>
  /** Las cuentas a medio cobrar, por su mesa. */
  cobros?: Readonly<Record<number, CobroAbierto>>
  /** La cuenta que se está cobrando en esta pantalla, desde que se toca «Cobrar» hasta que se deja el recibo. Va con su mesa si la mudan o le cambian el número. `desde`: cuál era al empezar. */
  cobrando?: Readonly<{ mesa: number; desde: number; /** Con el motor, cuál: si la mesa se muda, se sigue a la cuenta. */ cuenta?: string }>
  /** El cobro con tarjeta de cada mesa, desde que sale a la terminal hasta que se anota. Va con su mesa, y sigue aunque se salgan de Cobrar (site/en-terminal.ts). */
  enTerminal?: Readonly<Record<number, EnTerminal>>
  porAclarar?: readonly PorAclarar[]
  /** La lista de espera, por orden de llegada. */
  espera?: readonly EnEspera[]
  noPasaron?: readonly NoPaso[]
  /** El anticipo de cada cuenta abierta, por su mesa: va con ella si la mudan. */
  anticipos?: Readonly<Record<number, Anticipo>>
  anticiposCerrados?: readonly AnticipoCerrado[]
  cancelaciones: readonly Cancelacion[]
  /** Los cortes que ya se hicieron, para el del día y para lo que se le sigue debiendo a cada quien. */
  cortes?: readonly CorteHecho[]
  /** Lo que se regresó de ventas ya cobradas (Ventas). */
  devoluciones?: readonly Devolucion[]
  rebajas: readonly Rebaja[]
  clientes: readonly Cliente[]
  /** El cliente de cada mesa (su id), si se le puso nombre a la cuenta. */
  clienteDe: Readonly<Record<number, string>>
  /** Lo que se queda de las reservas en línea que no llegaron (site/libro-en-linea.ts). */
  seQuedan?: readonly SeQueda[]
  /** Sólo con el motor: por qué no hay mesas que enseñar (se están trayendo, no hay, o no se puede). */
  sinMesas?: string
  /** Sólo con el motor: por qué no hay cajas que enseñar. */
  sinCajas?: string
  /** El mapa de mesas: pisos, secciones y lugares (site/mapa.ts lo cambia). Con el motor todavía no hay. */
  mapa?: Mapa
  /** Cómo estaban las mesas que ahora no se ven (su sección está cerrada, o se quitaron): al volver, vuelven así. Por su id. */
  aparte?: Readonly<Record<string, Mesa>>
}

// ─── Lo que cada mesa tiene en cocina ───────────────────────────────────────
// Se deriva de las comandas cada vez que algo cambia, y se guarda en la mesa: así el mapa, el selector de mesas y lo
// que dice el lector de pantalla lo traen sin preguntar por la cocina.

/** Qué ronda le importa primero al mesero: la que no llegó, la que ya puede llevar, la que va en camino, y luego las demás. */
const PRIMERO: Record<Fase, number> = { fallo: 0, listo: 1, enviando: 2, encurso: 3, recibido: 4 }

/** Con el motor, la de una cuenta que ya se cobró sigue en el fuego: no es de quien se sentó después en esa mesa. */
const esDeLaMesa = (c: Comanda, m: Pick<Mesa, 'n' | 'cuenta'> | undefined) => c.mesa === m?.n && (!c.cuenta || !m.cuenta || c.cuenta === m.cuenta)

function resumenDeCocina(cocina: readonly Comanda[], mesa: Mesa): { cocina?: CocinaDeMesa; desde?: number } {
  let mejor: Comanda | undefined
  let desde: number | undefined
  for (const c of cocina) {
    if (!esDeLaMesa(c, mesa) || !pendiente(c)) continue
    if (desde === undefined || c.entro < desde) desde = c.entro
    if (!mejor || PRIMERO[faseDeComanda(c)] < PRIMERO[faseDeComanda(mejor)]) mejor = c
  }
  if (!mejor) return {}
  const fase = faseDeComanda(mejor)
  return { desde, cocina: { ronda: mejor.id, fase, hechas: hechasDe(mejor), total: porHacerDe(mejor), desde: fase === 'listo' ? mejor.salio! : mejor.entro } }
}

const mismaCocina = (a?: CocinaDeMesa, b?: CocinaDeMesa) => a === b || (!!a && !!b && a.ronda === b.ronda && a.fase === b.fase && a.hechas === b.hechas && a.total === b.total && a.desde === b.desde)

/** Pone en cada mesa lo que tiene en cocina y, si espera su comida, los minutos que lleva desde que salió la comanda. */
function conCocina(s: Sesion): Sesion {
  let cambio = false
  const ahora = Date.now()
  const mesas = s.mesas.map((m) => {
    const r = resumenDeCocina(s.cocina, m)
    const espera = subyacente(m) === 'esperando' && r.desde !== undefined ? Math.max(0, Math.floor((ahora - r.desde) / 60_000)) : m.espera
    if (mismaCocina(m.cocina, r.cocina) && espera === m.espera) return m
    cambio = true
    return { ...m, cocina: r.cocina, espera }
  })
  return cambio ? { ...s, mesas } : s
}

// ─── El mapa de mesas ───────────────────────────────────────────────────────

/** Donde este aparato guarda el mapa que se editó. Sin nada, es el de siempre. */
export const CLAVE_DEL_MAPA = 'morphiqpos-mapa'
export function mapaGuardado(): Mapa {
  try {
    return leerMapa(JSON.parse(localStorage.getItem(CLAVE_DEL_MAPA) ?? 'null')) ?? MAPA_DE_SIEMPRE
  } catch {
    return MAPA_DE_SIEMPRE
  }
}

/** El mismo número en todo lo que se guarda por mesa. `null`: esa mesa ya no se ve. */
type NumeroNuevo = (n: number) => number | null
const rellavar = <T,>(por: Readonly<Record<number, T>>, a: NumeroNuevo) =>
  Object.fromEntries(Object.entries(por).flatMap(([k, v]) => (a(Number(k)) === null ? [] : [[a(Number(k)), v]]))) as Record<number, T>

/**
 * Pasa la sesión de un mapa a otro. Las mesas toman su lugar, su tamaño, su nombre y su número; su estado, su cuenta, su
 * comanda y lo que tienen en cocina van con ellas. Quien las atiende sólo cambia si el mapa lo cambió y nadie más las tomó
 * entretanto. Lo ya cobrado o cancelado conserva el número que salió en su papel.
 */
export function conMapa(s: Sesion, antes: Mapa, mapa: Mapa): Sesion {
  const vivas = new Map(s.mesas.map((m) => [m.n, m]))
  const eran = new Map(antes.mesas.map((m) => [m.id, m]))
  const era = (id: string) => vivas.get(eran.get(id)?.n ?? NaN)
  const visibles = mapa.mesas.filter((m) => estaAbierta(mapa, m.zona)).sort((x, y) => x.n - y.n)
  const numeros = new Map(visibles.flatMap((m) => (eran.has(m.id) ? [[eran.get(m.id)!.n, m.n] as const] : [])))
  // Una bolsa para llevar no está en el mapa: cambie lo que cambie, se queda como está.
  const bolsas = s.mesas.filter((m) => esDeLlevar(m.n))
  const a: NumeroNuevo = (n) => (esDeLlevar(n) ? n : (numeros.get(n) ?? (vivas.has(n) ? null : n)))
  const pasan = new Map<number, number>()
  const mesas = visibles.map((m): Mesa => {
    const viva = era(m.id) ?? s.aparte?.[m.id] ?? libre(m)
    const previa = eran.get(m.id)
    const conQuien = previa && previa.mesero !== m.mesero && viva.mesero === previa.mesero ? { ...viva, mesero: m.mesero } : viva
    if (conQuien !== viva) pasan.set(m.n, m.mesero)
    const grupo = viva.grupo?.flatMap((x) => a(x) ?? [])
    // La que lleva la cuenta de un grupo sigue unida mientras le quede alguna de las otras.
    const otra = viva.grupo?.[0] === viva.n ? grupo?.find((x) => x !== m.n) : undefined
    const pareja = viva.unidaCon === undefined ? undefined : (a(viva.unidaCon) ?? otra ?? null)
    // Se quedó sin su pareja: vuelve a lo que era.
    if (pareja === null) return viva.antes === 'libre' ? libre(m) : puesta({ ...conQuien, estado: viva.antes ?? 'comiendo', antes: undefined, unidaCon: undefined, grupo: undefined }, m)
    return puesta(pareja === viva.unidaCon && !grupo ? conQuien : { ...conQuien, unidaCon: pareja, ...(grupo && { grupo }) }, m)
  })
  const seVen = new Set(visibles.map((m) => m.id))
  const guardadas = antes.mesas.flatMap((m) => {
    const viva = seVen.has(m.id) ? undefined : era(m.id)
    return viva ? [[m.id, conCuenta(viva) ? libre(m) : viva] as const] : []
  })
  const cocina = s.cocina.flatMap((c) => {
    const n = a(c.mesa)
    // Lo ya servido se queda en la historia de cocina; lo pendiente de una mesa que no está no tiene a dónde ir.
    if (n === null) return pendiente(c) ? [] : [c]
    const mesero = pendiente(c) ? (pasan.get(n) ?? c.mesero) : c.mesero
    return [n === c.mesa && mesero === c.mesero ? c : { ...c, mesa: n, mesero }]
  })
  return {
    ...s,
    mapa,
    mesas: bolsas.length ? [...mesas, ...bolsas] : mesas,
    aparte: Object.fromEntries([...Object.entries(s.aparte ?? {}).filter(([id]) => !seVen.has(id)), ...guardadas]),
    mesa: a(s.mesa) ?? (mesas.find((m) => enServicio(m.estado)) ?? mesas[0])?.n ?? s.mesa,
    comandas: rellavar(s.comandas, a),
    previo: rellavar(s.previo, a),
    descuentos: rellavar(s.descuentos, a),
    ...(s.ivas && { ivas: rellavar(s.ivas, a) }),
    ...(s.cobros && { cobros: rellavar(s.cobros, a) }),
    ...(s.enTerminal && { enTerminal: rellavar(s.enTerminal, a) }),
    ...(s.anticipos && { anticipos: rellavar(s.anticipos, a) }),
    ...(s.cobrando && { cobrando: { ...s.cobrando, mesa: a(s.cobrando.mesa) ?? s.cobrando.mesa } }),
    clienteDe: rellavar(s.clienteDe, a),
    cocina,
    rebajas: s.rebajas.map((r) => (a(r.mesa) ?? r.mesa) === r.mesa ? r : { ...r, mesa: a(r.mesa)!, id: r.id.replace(`c-${r.mesa}-`, `c-${a(r.mesa)}-`) }),
  }
}

/** El ejemplo con el mapa y el IVA de este aparato. Sin nada guardado, tal cual. */
function alAbrir(sinIva: Sesion): Sesion {
  const mapa = mapaGuardado()
  const iva = ivaDelNegocio()
  const conSuIva = { ...sinIva, ivas: Object.fromEntries(sinIva.mesas.filter(conCuenta).map((m) => [m.n, iva])) }
  const ejemplo = iva.incluido ? conSuIva : { ...conSuIva, mesas: sinIva.mesas.map((m) => (conCuenta(m) ? { ...m, consumo: conIva(m.consumo, iva) } : m)) }
  return mismoMapa(mapa, MAPA_DE_SIEMPRE) ? { ...ejemplo, mapa: MAPA_DE_SIEMPRE } : conMapa(ejemplo, MAPA_DE_SIEMPRE, mapa)
}

/** Ya contestó el servidor, y de verdad no hay ninguna mesa puesta. */
export const NINGUNA_MESA = 'Este lugar todavía no tiene mesas dadas de alta.'
/** Con el motor encendido no hay ejemplo: todo empieza vacío y lo llena lo que conteste el servidor. */
export const VACIA: Sesion = { mesas: [], mesa: 0, comandas: {}, previo: {}, cocina: [], pagos: [], turno: null, turnoPrevio: null, fondoDejado: null, movimientos: [], aqui: null, otras: {}, descuentos: {}, cancelaciones: [], rebajas: [], clientes: [], clienteDe: {}, sinMesas: 'Trayendo las mesas…' }

/** El turno, ahora. Se lee; quien lo cambia (memoria.ts o lo que contesta el motor) lo hace con `poner`. */
export let estado: Sesion = conCocina(MOTOR ? VACIA : alAbrir(EJEMPLO))
const oyentes = new Set<() => void>()
export function poner(siguiente: Sesion) {
  estado = conCocina(siguiente)
  oyentes.forEach((o) => o())
}
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
/** Para lo que vive fuera de React (la cocina simulada): avisa cada vez que cambia el turno. */
export const alCambiarSesion = suscribir

export const sesion = () => estado
export const useSesion = () => useSyncExternalStore(suscribir, sesion)
/** Sólo las mesas del salón: una bolsa que se está atendiendo vive entre ellas, pero no es una mesa. */
export const delSalon = (s: Sesion): Sesion => (s.mesas.some((m) => esDeLlevar(m.n)) ? { ...s, mesas: s.mesas.filter((m) => !esDeLlevar(m.n)) } : s)
/** La sesión para las pantallas que cuentan o dibujan mesas. */
export function useSalon(): Sesion {
  const s = useSesion()
  return useMemo(() => delSalon(s), [s])
}

let leidas: { de: Mapa; mesas: readonly Mesa[]; zonas: Zonas } | undefined
/** Las secciones que hay ahora, para nombrarlas y filtrar. Se lee al dibujar: cambian con el mapa. */
export function zonas(): Zonas {
  const { mapa, mesas } = estado
  if (!mapa) return ZONAS
  if (leidas?.de !== mapa || (leidas.mesas !== mesas && mapa.secciones.some((x) => x.apagada))) leidas = { de: mapa, mesas, zonas: zonasDe(mapa, mesas) }
  return leidas.zonas
}

export const centavos = (x: number) => Math.round(x * 100) / 100
/** El tanto por ciento de un monto, desde sus centavos: el medio centavo sube, como en el servidor. */
export const porcentajeDe = (monto: number, pct: number) => Math.round((Math.round(monto * 100) * pct) / 100) / 100

/** «Mesa 12», «Privado» o «Bolsa 3», con sólo su número: para papeles, cocina y avisos. */
export const nombreDeMesa = (n: number): string => (esDeLlevar(n) ? `Bolsa ${bolsaDe(n)}` : estado.mapa?.mesas.find((m) => m.n === n)?.nombre ?? `Mesa ${n}`)

export const lineasDe = (s: Sesion, n: number) => s.comandas[n] ?? []
/** Lo consumido antes de descuentos: lo previo sin detalle más su comanda (las cortesías suman cero). */
export const brutoDe = (s: Sesion, n: number) => (s.previo[n] ?? 0) + totalDe(lineasDe(s, n))
/** Cuánto baja un descuento una cuenta de `bruto`. */
export const montoDescuento = (d: Descuento | undefined, bruto: number) => (!d ? 0 : centavos(Math.min(bruto, d.tipo === 'pct' ? porcentajeDe(bruto, d.valor) : d.valor)))
/** Qué parte de la cuenta es: un descuento en monto también se dice en porcentaje (el tope de gerencia va en %). */
export const pctDescuento = (d: Descuento | undefined, bruto: number) => (!d || bruto <= 0 ? 0 : d.tipo === 'pct' ? d.valor : (Math.min(bruto, d.valor) / bruto) * 100)
/**
 * Por qué un descuento ya no vale con lo que suma la cuenta ahora, o `null`: el de monto se llevaría la cuenta entera (`todo`,
 * aunque lo hayan autorizado), o pasa del tope y nadie lo autorizó.
 */
export function porQueSeQuita(d: Descuento, bruto: number, tope: TopeDeDescuento): 'todo' | 'tope' | null {
  if (d.tipo === 'monto' && centavos(d.valor) >= centavos(bruto)) return 'todo'
  return !d.autorizo && pasaDelTope(tope, pctDescuento(d, bruto), montoDescuento(d, bruto)) ? 'tope' : null
}
export const descuentoDe = (s: Sesion, n: number) => montoDescuento(s.descuentos[n], brutoDe(s, n))
/** El IVA de una cuenta. La mesa que no lo trae todavía no tiene cuenta: sería el de ahora. */
export const ivaDe = (s: Sesion, n: number) => s.ivas?.[n] ?? ivaDelNegocio()
/** La cuenta completa: su consumo menos el descuento, con su IVA si va aparte, aunque ya se haya pagado una parte. */
export const cuentaDe = (s: Sesion, n: number) => {
  const viva = s.cuentas?.[n]
  // El total lo pone el servidor. Con algo tocado que todavía no tiene, se calcula aquí con su misma regla.
  return viva?.alDia ? viva.de.totalCentavos / 100 : conIva(centavos(brutoDe(s, n) - descuentoDe(s, n)), ivaDe(s, n))
}
/** Si ya se cobró una parte de su cuenta, cómo va. */
export const cobroAbierto = (s: Sesion, n: number) => s.cobros?.[n]
/** Todavía no se sabe si cobró: va en camino, ya la aprobaron y falta anotarla, o un intento se quedó sin respuesta. */
export const porSaberse = ({ vuelta, duda }: EnTerminal) => vuelta.fase !== 'fallo' || vuelta.fallo === 'sinRespuesta' || !!duda
/** El cobro con tarjeta de esa mesa del que todavía no se sabe. Mientras, ni la mesa se libera ni su caja se cierra. */
export function cobroPorSaberse(s: Sesion, n: number): EnTerminal | undefined {
  const suyo = s.enTerminal?.[n]
  return suyo && porSaberse(suyo) ? suyo : undefined
}
/** Su cuenta sigue abierta: pidió algo (aunque un descuento la deje en cero), ya pagó una parte o dejó anticipo, o tiene una tarjeta en la terminal. */
export const cuentaAbierta = (s: Sesion, n: number) => brutoDe(s, n) > 0 || lineasDe(s, n).length > 0 || !!cobroAbierto(s, n) || !!cobroPorSaberse(s, n) || !!s.anticipos?.[n]
/** Ya hay dinero de por medio: pagaron una parte, tienen una tarjeta en la terminal o se les está cobrando ahora mismo. */
export const hayDinero = (s: Sesion, n: number) => !!cobroAbierto(s, n) || !!cobroPorSaberse(s, n) || s.cobrando?.mesa === n
/** Las mesas con un cobro así, hecho en el turno que esta caja tiene abierto. */
export const mesasPorSaberse = (s: Sesion): number[] => Object.keys(s.enTerminal ?? {}).map(Number).filter((n) => s.turno && cobroPorSaberse(s, n)?.toma.s.turno?.folio === s.turno.folio)
/** La mesa que se está cobrando en partes con ese folio. */
export function mesaConFolio(s: Sesion, folio: string): number | undefined {
  const una = Object.entries(s.cobros ?? {}).find(([, c]) => c.folio === folio)
  return una && Number(una[0])
}
/** Lo que las cajas ya cobraron de esa cuenta y no se ha regresado. El anticipo va aparte. */
export const loPagadoEn = ({ de }: CuentaViva) => de.pagos.filter((p) => !p.devuelto && p.metodo !== 'anticipo')
export function partesPagadas(s: Sesion, n: number): readonly Pago[] {
  const viva = s.cuentas?.[n]
  if (viva) return loPagadoEn(viva).map((p) => ({ folio: viva.de.folio, hora: '', mesa: n, metodo: p.metodo as Metodo, total: p.montoCentavos / 100, propina: p.propinaCentavos / 100 }))
  const folio = cobroAbierto(s, n)?.folio
  return folio === undefined ? [] : s.pagos.filter((p) => p.folio === folio && !p.cancelado)
}
/** De la cuenta, lo que las cajas no han cobrado. */
const sinPagar = (s: Sesion, n: number) => Math.max(0, centavos(cuentaDe(s, n) - partesPagadas(s, n).reduce((t, p) => t + p.total, 0)))
/** Cuánto de la cuenta paga su anticipo: lo que no cobraron las cajas, hasta donde alcance. La propina no: ésa la cobra la caja, porque es del equipo. */
export const anticipoUsado = (s: Sesion, n: number) => Math.min((s.anticipos?.[n]?.monto ?? 0) / 100, sinPagar(s, n))
/** Lo que la mesa todavía debe: su cuenta menos lo que ya se pagó de ella y su anticipo. La propina va aparte. */
export const consumoDe = (s: Sesion, n: number) => centavos(sinPagar(s, n) - anticipoUsado(s, n))

/** El id que llevará la siguiente ronda de una mesa: lo por enviar ya es esa pieza en pantalla, antes de mandarla. */
export function rondaAbierta(s: Sesion, n: number) {
  let k = s.cocina.filter((c) => c.mesa === n).length + 1
  // Ese id puede traerlo una comanda que se fue a otra mesa, que era de otra con ese número, o que cocina ya soltó.
  while (s.cocina.some((c) => c.id === idDeRonda(n, k)) || lineasDe(s, n).some((l) => l.ronda === idDeRonda(n, k))) k++
  return idDeRonda(n, k)
}
/** Las rondas de una mesa que el mesero todavía sigue (de la más vieja a la más nueva). */
export const rondasDe = (s: Sesion, n: number) => {
  const mesa = s.mesas.find((m) => m.n === n) ?? { n }
  return s.cocina.filter((c) => esDeLaMesa(c, mesa) && pendiente(c))
}
/** Piezas que cocina ya tiene (o van en camino) y no han llegado a la mesa. Lo cancelado ya no se cuenta en su pieza. */
export const faltanPorServir = (s: Sesion, n: number) => rondasDe(s, n).reduce((t, c) => t + c.piezas.reduce((k, p) => k + p.cantidad, 0), 0)

/**
 * Lo que sale en el siguiente envío: lo nuevo que no «va después». Si sólo queda lo que va después, eso es lo que
 * sale (el mesero ya está avisando que es su momento).
 */
export function porSalir(lineas: readonly Linea[]) {
  const nuevas = lineas.filter((l) => !l.enviada)
  const ya = nuevas.filter((l) => !l.despues)
  return ya.length ? ya : nuevas
}

/** El folio del siguiente ticket: sigue al último del día. */
export const numeroDeFolio = (s: Sesion) => siguienteNumero(s.pagos.map((p) => p.folio), 4176, ajustesPapel().folioDesde)
export const folioNuevo = (s: Sesion) => `MP-${numeroDeFolio(s)}`

/**
 * Los tickets de unos pagos, del más nuevo al más viejo: cada uno con los suyos (uno, o las partes en que se dividió). Lo
 * que se canceló va aparte de lo que sigue cobrado con ese mismo folio.
 */
export function ticketsDe(suyos: readonly Pago[]) {
  const porTicket = new Map<string, Pago[]>()
  for (const p of suyos) {
    const id = p.cancelado ? `${p.folio} cancelado` : p.folio
    porTicket.set(id, [...(porTicket.get(id) ?? []), p])
  }
  return [...porTicket.entries()]
    .map(([id, pagos]) => ({
      id,
      folio: pagos[0].folio,
      pagos,
      hora: pagos[pagos.length - 1].hora,
      // La de la última parte: es la que lleva el papel, aunque se hayan mudado a medio cobro.
      mesa: pagos[pagos.length - 1].mesa,
      lugar: pagos[pagos.length - 1].lugar,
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
export const pagosDelTurno = (s: Sesion) => {
  const folio = (s.turno ?? s.turnoPrevio)?.folio
  return folio === undefined ? [] : s.pagos.filter((p) => p.turno === folio)
}
/** Los anticipos de las cuentas que se cerraron en ese turno, en pesos: cuánto pagaron y a quién le sobra. No entraron a la caja. */
export function anticiposDelTurno(s: Sesion) {
  const folio = (s.turno ?? s.turnoPrevio)?.folio
  const suyos = (s.anticiposCerrados ?? []).filter((a) => a.turno === undefined || a.turno === folio)
  const sobran = suyos.filter((a) => a.monto > a.usado).map((a) => ({ quien: a.cliente ?? a.lugar ?? `Mesa ${a.mesa}`, monto: (a.monto - a.usado) / 100 }))
  const seQuedan = (s.seQuedan ?? []).filter((x) => (x.turno === undefined ? s.turno : x.turno === folio)).map(({ quien, monto, porque }) => ({ quien, monto: monto / 100, porque }))
  return { usado: suyos.reduce((t, a) => t + a.usado, 0) / 100, sobran, ...(seQuedan.length > 0 && { seQuedan }) }
}
/** Lo que el banco aprobó en ese turno y no se pudo anotar. No va en la venta. */
export const porAclararDelTurno = (s: Sesion) => (s.porAclarar ?? []).filter((x) => x.turno === undefined || x.turno === (s.turno ?? s.turnoPrevio)?.folio)
/** Los cobros con tarjeta de ese turno que la terminal dejó sin contestar y alguien dijo que no pasaron. */
export const noPasaronDelTurno = (s: Sesion) => (s.noPasaron ?? []).filter((x) => x.turno === (s.turno ?? s.turnoPrevio)?.folio)

/**
 * Lo cobrado en el turno con un método, sobre las cifras del día de ejemplo: lo cobrado aquí suma; un ticket del
 * ejemplo cancelado resta (su venta ya iba dentro); uno cobrado y cancelado aquí no cuenta.
 */
export const cobradoCon = (s: Sesion, m: Metodo) => centavos(pagosDelTurno(s).reduce((t, p) => t + loQueCuenta(p, p.total, p.total, m), 0))
/** Las propinas, con la misma regla: las de un método o todas. */
export const propinasCobradas = (s: Sesion, m?: Metodo) => centavos(pagosDelTurno(s).reduce((t, p) => t + loQueCuenta(p, p.propina, p.era?.propina ?? p.propina, m), 0))
/** Uno del ejemplo ya iba dentro como se anotó: se quita de ahí y, si sigue cobrado, se pone como quedó. */
function loQueCuenta(p: Pago, monto: number, era: number, m?: Metodo) {
  const va = p.cancelado || (m !== undefined && p.metodo !== m) ? 0 : monto
  return p.ejemplo ? va - (m === undefined || (p.era?.metodo ?? p.metodo) === m ? era : 0) : va
}

/**
 * El turno hasta ahora: la venta y las propinas por método, y lo que debe haber en el cajón. De aquí sale en todas partes
 * (Corte, Inicio, un retiro, el papel), con la regla del servidor (packages/domain/src/caja/corte.ts): el fondo, las propinas
 * que ya estaban, las ventas y las propinas en efectivo, y lo que entró o salió. Al centavo: aquí no se redondea a la moneda más chica.
 */
export function cifrasDelTurno(s: Sesion) {
  const turno = s.turno ?? s.turnoPrevio
  const antes = turno?.ejemplo ? CIFRAS_EJEMPLO[turno.ejemplo] : SIN_CIFRAS
  const venta = porMetodo((m) => centavos(antes.venta[m] + cobradoCon(s, m)))
  const propinas = porMetodo((m) => centavos(antes.propinas[m] + propinasCobradas(s, m)))
  const movimientos = s.movimientos.reduce((t, m) => t + m.monto, 0)
  return { venta, propinas, debeHaber: centavos((turno?.fondo ?? 0) + (turno?.deAntes ?? 0) + movimientos + venta.efectivo + propinas.efectivo) }
}

/**
 * El número que tendrá el próximo turno, en la caja que sea. Los que están abiertos ya tienen el suyo, y uno con pagos no
 * se repite aunque su caja ya no lo recuerde: contaría como suyo lo que cobró el otro.
 */
export const numeroDeCorte = (s: Sesion) => siguienteNumero([...[s, ...Object.values(s.otras)].map((c) => (c.turno ?? c.turnoPrevio)?.folio ?? ''), ...s.pagos.map((p) => p.turno ?? '')], 214, ajustesPapel().corteDesde)

// ─── Las cajas ──────────────────────────────────────────────────────────────

const SIN_USAR: OtraCaja = { turno: null, turnoPrevio: null, fondoDejado: null, movimientos: [] }
export const cajaDe = (s: Sesion, id: string): OtraCaja => (id === s.aqui ? { turno: s.turno, turnoPrevio: s.turnoPrevio, fondoDejado: s.fondoDejado, movimientos: s.movimientos, ...(s.delEquipo !== undefined && { delEquipo: s.delEquipo }) } : (s.otras[id] ?? SIN_USAR))

/** El último corte de una caja, sin contar el del turno `sin`. */
export const ultimoCorte = (s: Sesion, id: string | null, sin?: string) => s.cortes?.filter((c) => c.id === id && c.folio !== sin).at(-1)

/** El cajón del turno, renglón por renglón: es lo que va en el papel del corte, y suma lo que debe haber. */
export function cajonDelTurno(s: Sesion) {
  const { venta, propinas, debeHaber } = cifrasDelTurno(s)
  const { fondo = 0, deAntes = 0 } = s.turno ?? s.turnoPrevio ?? {}
  return { fondo, deAntes, ventas: venta.efectivo, propinas: propinas.efectivo, movimientos: s.movimientos.map(({ concepto, monto }) => ({ concepto, monto })), debeHaber }
}

const suma = (montos: readonly number[]) => centavos(montos.reduce((t, n) => t + n, 0))
/** Los movimientos que cuentan: ni los que se deshicieron ni los que deshacen. */
const vigentes = (movimientos: readonly Movimiento[]) => movimientos.filter((m) => !m.deshace && !movimientos.some((x) => x.deshace === m.id))
/** Lo que esta caja lleva sacado en el turno sin que nadie lo autorizara, de los conceptos que `cuenta`. */
export const sacadoSinPin = (s: Sesion, cuenta: (concepto: string) => boolean) => Math.abs(suma(vigentes(s.movimientos).flatMap((m) => (cuenta(m.concepto) && !m.autorizo ? [m.monto] : []))))
/**
 * Las mesas que esta caja no puede dejar sin cobrar: es la última abierta. Si hay otra, ésa las cobra; y la que se quedó abierta
 * de otro día ya no cobra, así que sí cierra.
 */
export function porCobrar(s: Sesion): number[] {
  if (!s.turno || s.turno.dia || Object.values(s.otras).some((c) => c.turno && !c.turno.dia)) return []
  const abiertas = s.mesas.filter((m) => !bolsaPagada(s, m.n) && ((s.previo[m.n] ?? 0) > 0 || lineasDe(s, m.n).length > 0)).map((m) => m.n)
  return [...abiertas, ...bolsasSinAbrir(s)]
}
/** Las bolsas que deben y nadie ha abierto todavía: aún no están entre las cuentas de la sesión. Las cuenta site/llevar.ts. */
let bolsasSinAbrir: (s: Sesion) => readonly number[] = () => []
export const contarBolsas = (cuenta: typeof bolsasSinAbrir) => void (bolsasSinAbrir = cuenta)
/** Una bolsa ya pagada conserva lo que lleva hasta que se entrega. Esa cuenta ya está cerrada: no debe nada ni se le mueve nada. */
export const bolsaPagada = (s: Sesion, n: number) => esDeLlevar(n) && s.mesas.some((m) => m.n === n && m.estado === 'limpiar')
/** Lo que salió de este cajón para el equipo, con signo de salida. */
const propinasPagadas = (movimientos: readonly Movimiento[]) => vigentes(movimientos).flatMap((m) => (m.concepto === PROPINAS_PAGADAS ? [m.monto] : []))
/** La propina de un turno que no está en los pagos: la que ya traía el ejemplo, menos la que se entregó de su cajón. */
export function propinaDelTurno({ turno, turnoPrevio, movimientos }: EnCaja) {
  const ejemplo = (turno ?? turnoPrevio)?.ejemplo
  return suma([...(ejemplo ? Object.values(CIFRAS_EJEMPLO[ejemplo].propinas) : []), ...propinasPagadas(movimientos)])
}
/** Lo que se le debe al equipo: la propina cobrada, de cualquier forma, día y caja, menos la entregada y la que se devolvió sin haberla entregado. */
export const propinaPorEntregar = (s: Sesion) => Math.max(0, suma([s.propinaDeAntes ?? 0, ...[s, ...Object.values(s.otras)].map(propinaDelTurno), ...s.pagos.map((p) => loQueCuenta(p, p.propina, p.era?.propina ?? p.propina)), ...(s.devoluciones ?? []).map((d) => (d.propinaDada ? 0 : -d.propina))]))
/** De lo que se devolvió de este cajón, lo que era propina: ya no es del equipo. La que ya se le había entregado la puso el negocio. */
const propinaDevuelta = (s: Sesion) => (s.devoluciones ?? []).filter((d) => !d.propinaDada).flatMap((d) => s.movimientos.flatMap((m) => (m.id === d.id ? [Math.max(-d.propina, m.monto)] : [])))
/** Las propinas en efectivo que siguen en este cajón: las que ya estaban y las del turno, menos las entregadas. Nunca más de lo que se debe. */
export const propinaEnElCajon = (s: Sesion) => Math.max(0, Math.min(suma([(s.turno ?? s.turnoPrevio)?.deAntes ?? 0, cifrasDelTurno(s).propinas.efectivo, ...propinasPagadas(s.movimientos), ...propinaDevuelta(s)]), propinaPorEntregar(s)))

/** De qué venta se habla. Una de la muestra no está en los pagos: dice su día, a qué hora se cobró y quién la atendió. */
export type DeVenta = Readonly<{ folio: string; turno?: string; dia?: 'hoy' | 'ayer'; hora?: string; mesero?: string }>
const pagoVivo = (s: Sesion, folio: string) => s.pagos.find((p) => p.folio === folio && !p.cancelado)
/** La caja donde sigue abierto el turno en que se cobró. `undefined`: ya hizo su corte. */
export function cajaDeVenta(s: Sesion, v: DeVenta): EnCaja | undefined {
  const folio = v.turno ?? pagoVivo(s, v.folio)?.turno
  return [s, ...Object.values(s.otras)].find(({ turno }) => turno && (folio === undefined ? v.dia !== undefined && turno.ejemplo === v.dia : turno.folio === folio))
}
/**
 * Con qué movimientos, de cualquier caja, se le entregó al equipo la propina de una venta: las entregas de después de cobrarla a quien
 * la atendió, a cocina o sin nombre. Si sólo se dio una parte, cuenta como dada: ante la duda no se le descuenta a nadie.
 */
export function entregasDe(s: Sesion, v: DeVenta): readonly string[] | undefined {
  const pago = pagoVivo(s, v.folio)
  const orden = (folio: string) => s.pagos.findIndex((p) => p.folio === folio)
  // Las de la muestra ya estaban cobradas antes de cualquier entrega de aquí; de ésas sólo se sabe la hora.
  const ya = (m: Movimiento) => (pago && !pago.ejemplo && m.tras !== undefined ? orden(v.folio) <= orden(m.tras) : minutoDe(m.hora) >= minutoDe(pago?.hora ?? v.hora ?? ''))
  const suyos = [undefined, COCINA, v.mesero ?? pago?.cuenta?.mesero ?? SIN_NADIE]
  const dadas = [s, ...Object.values(s.otras)].flatMap((caja) => vigentes(caja.movimientos)).filter((m) => m.concepto === PROPINAS_PAGADAS && suyos.includes(m.para) && ya(m))
  return dadas.length ? dadas.map((m) => m.id) : undefined
}
/** Con qué se entregó ya, o «antes» si su turno ya cerró. `undefined`: todavía se debe. */
export const propinaDada = (s: Sesion, v: DeVenta) => (cajaDeVenta(s, v) ? entregasDe(s, v) : ['antes'])

/** Lo que se propone entregarle al equipo: lo suyo en efectivo, y nunca del fondo con el que abrió. */
export const propinaPorProponer = (s: Sesion) => Math.max(0, Math.min(propinaEnElCajon(s), centavos(cifrasDelTurno(s).debeHaber - (s.turno?.fondo ?? 0))))

/** Con lo que se hace un corte: lo que debe haber en el cajón y, de eso, lo que es del equipo. */
export type LoDelCajon = Readonly<{ debeHaber: number; delEquipo: number }>
export const loDelCajon = (s: Sesion): LoDelCajon => ({ debeHaber: cifrasDelTurno(s).debeHaber, delEquipo: propinaEnElCajon(s) })
export const cambioElCajon = (antes: LoDelCajon, ahora: LoDelCajon) => antes.debeHaber !== ahora.debeHaber || antes.delEquipo !== ahora.delEquipo

/** Por qué algo no se puede deshacer: lo que hay en esa caja y lo que tendría que salir de ella. */
export type NoAlcanza = Readonly<{ caja: string; hay: number; sale: number }>
/** Del cajón no puede salir más de lo que debe haber: nunca queda en negativo. */
function noAlcanza(s: Sesion, caja: string, sale: number): NoAlcanza | null {
  const hay = cifrasDelTurno({ ...s, ...cajaDe(s, caja) }).debeHaber
  return sale > 0 && centavos(sale) > hay ? { caja, hay, sale: centavos(sale) } : null
}
/** Lo que ya se regresó de un ticket desde Ventas: ése ya no se cancela entero, se termina de devolver allá. */
export const devueltoDelTicket = (s: Sesion, folio: string) => suma((s.devoluciones ?? []).flatMap((d) => (d.folio === folio ? [d.consumo, d.propina] : [])))
/** Lo que el turno abierto cobró de un ticket, sin lo ya cancelado. */
export const porCancelar = (s: Sesion, folio: string) => s.pagos.filter((p) => s.turno && p.turno === s.turno.folio && p.folio === folio && !p.cancelado)
/**
 * Una cuenta ya cerrada, cobrada en dos turnos y cancelada sólo en uno: lo que falta por devolver y en qué caja (`null`: su
 * turno ya cerró, así que entró en un corte). `undefined`: no quedó a medias. Mientras la cuenta sigue abierta no aplica: lo
 * cancelado se vuelve a deber.
 */
export function faltaDevolver(s: Sesion, folio: string): readonly { caja: string | null; monto: number }[] | undefined {
  const suyos = s.pagos.filter((p) => p.folio === folio)
  const quedan = suyos.filter((p) => !p.cancelado)
  if (!quedan.length || !suyos.some((p) => p.cancelado?.cerrada)) return undefined
  const cajas = [...(s.aqui === null ? [] : [s.aqui]), ...Object.keys(s.otras)]
  const cajaDelPago = (p: Pago) => cajas.find((c) => p.turno !== undefined && cajaDe(s, c).turno?.folio === p.turno) ?? null
  return [...new Set(quedan.map(cajaDelPago))].map((caja) => ({ caja, monto: centavos(quedan.reduce((t, p) => t + (cajaDelPago(p) === caja ? p.total + p.propina : 0), 0)) }))
}
/** Cancelarlo devuelve su efectivo. */
export const noAlcanzaParaCancelar = (s: Sesion, folio: string) => (s.aqui === null ? null : noAlcanza(s, s.aqui, suma(porCancelar(s, folio).flatMap((p) => (p.metodo === 'efectivo' ? [p.total, p.propina] : [])))))
/** Un movimiento que se puede deshacer, y su caja: su turno sigue abierto, no se ha deshecho y no deshace a otro. */
export function porDeshacer(s: Sesion, id: string): Readonly<{ caja: string; m: Movimiento }> | null {
  for (const caja of [...(s.aqui === null ? [] : [s.aqui]), ...Object.keys(s.otras)]) {
    const { turno, movimientos } = cajaDe(s, caja)
    const m = turno && vigentes(movimientos).find((x) => x.id === id)
    if (m) return { caja, m }
  }
  return null
}
/** Deshacer una entrada saca ese dinero, de la caja donde se anotó. */
export function noAlcanzaParaDeshacer(s: Sesion, id: string): NoAlcanza | null {
  const suyo = porDeshacer(s, id)
  return suyo && noAlcanza(s, suyo.caja, suyo.m.monto)
}

/** En cuál cobra este aparato: la que tiene abierta hoy. La que se quedó abierta de otro día no cobra. */
export function cajaQueCobra(s: Sesion): string | null {
  if (s.aqui !== null && s.turno && !s.turno.dia) return s.aqui
  return Object.entries(s.otras).find(([, c]) => c.turno && !c.turno.dia && !c.donde)?.[0] ?? null
}

/** Se puede recibir una cuenta: una mesa libre (o recién desocupada por otra mudanza). */
export const recibeCuenta = (m: Mesa) => m.estado === 'libre' || (m.estado === 'limpiar' && m.cobrado === undefined && !m.parcial)

export type Reserva = NonNullable<Mesa['reserva']>
/** Un grupo sin mesa todavía. `llego`: a qué hora se anotó (ms). */
export type EnEspera = { id: string; nombre: string; personas: number; llego: number }

// ─── Lo que sólo es de esta pantalla ────────────────────────────────────────
// No cambia nada del negocio: igual con el motor encendido o apagado.

export function elegirMesa(n: number) {
  if (n !== estado.mesa) poner({ ...estado, mesa: n })
}
/** Se tocó «Cobrar» en esa mesa. */
export function empezarCobro(n: number) {
  const cuenta = estado.cuentas?.[n]?.de.id
  poner({ ...estado, cobrando: { mesa: n, desde: n, ...(cuenta && { cuenta }) } })
}
/** Ya no se está cobrando: se dejó el recibo, no pasó, o la cuenta sigue con otra parte. */
export function soltarCobro() {
  if (estado.cobrando) poner({ ...estado, cobrando: undefined })
}
export const useCobrando = () => useSyncExternalStore(suscribir, () => estado.cobrando !== undefined)
/** Vuelve a contar los minutos de espera de las mesas (los relojes de cocina avanzan solos; los del mapa, con esto). */
export const latir = () => poner({ ...estado })
