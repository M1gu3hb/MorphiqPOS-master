import { noPuedeSalir, paraManana, PROPINAS_PAGADAS, type Metodo } from '~/data/caja'
import { pendiente, piezasDeLineas, type Comanda, type FalloEnvio } from '~/data/cocina'
import { esDeLlevar } from '~/data/llevar'
import { conCuenta, mismoMapa, salonDe, seOcultaria, type Mapa, type No } from '~/data/mapa'
import { extrasDe, importeDe, nombreDe, platillo, resumenDe, soloDeCocina, unitarioDe, valorDe, type Como, type Linea, type Opciones } from '~/data/menu'
import { deCorto } from '~/data/personal'
import { enServicio, horaDelTurno, MESEROS, type EstadoMesa } from '~/data/restaurante'
import { topeDe } from '~/data/ventas'
import { subyacente, type Mesa } from '~/data/salon'
import type { Devolucion } from '~/data/tickets'
import { grupoDe, unidas, unionDe, type Union } from '~/data/grupos'

import type { CajaAlEmpezar } from '../prefs'
import { ivaDelNegocio, ventaGuardada } from '../venta-guardada'
import { cajasGuardadas, CLAVE_DE_CAJAS, seGuardaron, tomarCajas } from '../cajas'
import { cajasDeEjemplo } from './ejemplo'
import { MOTOR } from './encendido'
import { alCambiarSesion, anticipoUsado, bolsaPagada, brutoDe, cajaDe, cajaDeVenta, cajaQueCobra, cambioElCajon, centavos, cifrasDelTurno, CLAVE_DEL_MAPA, cobroAbierto, cobroPorSaberse, conMapa, consumoDe, cuentaAbierta, cuentaDe, entregasDe, estado, ivaDe, lineasDe, loDelCajon, mapaGuardado, mesaConFolio, mesasPorSaberse, montoDescuento, noAlcanzaParaCancelar, noAlcanzaParaDeshacer, nombreDeMesa, numeroDeCorte, partesPagadas, poner as ponerSesion, porCancelar, porCobrar, porDeshacer, porQueSeQuita, porSalir, propinaDada, propinaDelTurno, propinaEnElCajon, propinaPorEntregar, recibeCuenta, rondaAbierta, type Cancelacion, type CobroAbierto, type CorteHecho, type CuentaCobrada, type Descuento, type DeVenta, type EnEspera, type LoDelCajon, type Movimiento, type Pago, type Reserva, type Sesion, type Turno } from './estado'

// LA SALIDA DE MEMORIA: lo que cada acción de las pantallas le hace al turno cuando no hay motor. Es la demostración de
// siempre: al recargar vuelve al ejemplo. La otra salida, con los mismos nombres, es servidor.ts.

const conMesa = (n: number, cambio: Partial<Mesa>) => estado.mesas.map((m) => (m.n === n ? { ...m, ...cambio } : m))
/** Ya no hay nadie: libre, o apartada si su reserva sigue en pie. */
const desocupada = (n: number): Partial<Mesa> => ({ ...LIMPIA, estado: estado.mesas.find((m) => m.n === n)?.reserva ? 'reservada' : 'libre' })

/** Lo que una mesa deja atrás al cambiar de estado: nada de lo anterior se arrastra. */
const LIMPIA: Partial<Mesa> = { comensales: 0, minutos: 0, consumo: 0, cuentaHace: undefined, espera: undefined, antes: undefined, llamada: undefined, unidaCon: undefined, grupo: undefined, motivo: undefined, cobrado: undefined, pagoHace: undefined }

/** Lo que pasaba en una mesa, sin su lugar ni su nombre: al deshacer, el mapa se queda como esté ahora. */
function loQuePasaba({ n: _, id: _id, nombre: _nombre, zona: _zona, forma: _forma, sillas: _sillas, x: _x, y: _y, w: _w, h: _h, lados: _lados, ...suyo }: Mesa): Partial<Mesa> {
  return suyo
}

/**
 * Cambia el turno y, si con eso bajó una cuenta, revisa su descuento: el que ya no cabe se quita, como en el servidor
 * (packages/app/src/venta/recalcular.ts). Lo dice ui/cuenta/descuento-avisa.ts.
 */
function poner(siguiente: Sesion) {
  let s = siguiente
  for (const [clave, d] of Object.entries(siguiente.descuentos)) {
    const n = Number(clave)
    if (estado.descuentos[n] !== d || brutoDe(siguiente, n) >= brutoDe(estado, n)) continue
    const porque = porQueSeQuita(d, brutoDe(siguiente, n), d.tope ?? topeDe(ventaGuardada(), d.rol))
    if (porque) s = conConsumo({ ...s, descuentos: sin(s.descuentos, [n]), rebajas: sinSuDescuento(s.rebajas, d), quitado: { mesa: n, descuento: d, porque } }, n)
  }
  ponerSesion(s)
}

const sin = <T,>(mapa: Readonly<Record<number, T>>, ns: readonly number[]) => Object.fromEntries(Object.entries(mapa).filter(([k]) => !ns.includes(Number(k)))) as Record<number, T>
const sinComanda = (...ns: number[]) => ({
  comandas: { ...estado.comandas, ...Object.fromEntries(ns.map((n) => [n, []])) },
  previo: { ...estado.previo, ...Object.fromEntries(ns.map((n) => [n, 0])) },
  descuentos: sin(estado.descuentos, ns),
  ...(estado.ivas && { ivas: sin(estado.ivas, ns) }),
  clienteDe: sin(estado.clienteDe, ns),
  ...(estado.cobros && { cobros: sin(estado.cobros, ns) }),
  ...(estado.enTerminal && { enTerminal: sin(estado.enTerminal, ns) }),
  ...(estado.anticipos && { anticipos: sin(estado.anticipos, ns) }),
})
/** Tiene dinero de por medio: ya se le cobró una parte, o un cobro con tarjeta del que no se sabe. */
const conDinero = (n: number) => !!cobroAbierto(estado, n) || !!cobroPorSaberse(estado, n)

/** Los anticipos de unas cuentas que se cierran: cuánto puso cada uno, y en qué ticket quedó. Lo que sobra queda dicho. */
function anticiposCerrados(ns: readonly number[], usado: (n: number) => number): Pick<Sesion, 'anticiposCerrados'> {
  const suyos = ns.flatMap((n) => {
    const a = estado.anticipos?.[n]
    return a ? [{ ...a, mesa: n, ...(nombreDeMesa(n) !== `Mesa ${n}` && { lugar: nombreDeMesa(n) }), usado: Math.round(usado(n) * 100), ticket: cobroAbierto(estado, n)?.folio, turno: estado.turno?.folio }] : []
  })
  return suyos.length ? { anticiposCerrados: [...(estado.anticiposCerrados ?? []), ...suyos] } : {}
}

/** Un folio, como se compara: «R-7», «r 7» y «R7» son el mismo. */
const folioLlano = (x: string) => x.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase()
/**
 * Pone en la cuenta de una mesa lo que ya se pagó en línea al reservar. `monto`: en centavos enteros. `folio`: el de la reserva,
 * que sólo cuenta una vez. Desde ahí va con la cuenta. `false`: ya se había puesto, la mesa no tiene gente o ya trae otro, o el
 * folio o el monto no son válidos.
 */
export function ponerAnticipo(n: number, { monto, folio: escrito, cliente }: { monto: number; folio: string; cliente?: string }): boolean {
  const folio = escrito.trim()
  const suyo = folioLlano(folio)
  const m = estado.mesas.find((x) => x.n === n)
  const yaSePuso = [...Object.values(estado.anticipos ?? {}), ...(estado.anticiposCerrados ?? [])].some((a) => folioLlano(a.folio) === suyo)
  if (!m || !enServicio(m.estado) || estado.anticipos?.[n] || !suyo || yaSePuso || !Number.isSafeInteger(monto) || monto <= 0) return false
  poner(conConsumo({ ...estado, anticipos: { ...estado.anticipos, [n]: { folio, monto, cliente, hora: horaDelTurno() } } }, n))
  return true
}

/**
 * Pasa una mesa a otro estado. Si está llamando o unida, el cambio se anota debajo (en `antes`): sigue
 * llamando o unida, y al atender o separar vuelve ya con su nuevo estado.
 */
function avanzar(m: Mesa, a: EstadoMesa, extra: Partial<Mesa> = {}): Mesa {
  return m.estado === 'llamando' || m.estado === 'unida' ? { ...m, antes: a, ...extra } : { ...m, estado: a, ...extra }
}
const cambiarA = (n: number, a: EstadoMesa, extra?: Partial<Mesa>) => estado.mesas.map((m) => (m.n === n ? avanzar(m, a, extra) : m))

/** Sienta gente en una mesa libre o reservada: queda «sentada», todavía sin pedir. */
/** `reserva`: la que sigue en pie, porque se sentaron otros. Al desocuparse, la mesa vuelve a estar apartada. */
export function abrirMesa(n: number, comensales: number, mesero: number, reserva?: Mesa['reserva']) {
  // De unas unidas, la que ya pagó abre otra cuenta: sale de su grupo y las demás siguen como iban.
  poner({ ...estado, mesa: n, mesas: sinEnGrupo(n).map((x) => (x.n === n ? { ...x, ...LIMPIA, estado: 'sentada', comensales, mesero, reserva } : x)), ...sinComanda(n), ivas: { ...estado.ivas, [n]: ivaDelNegocio() } })
}

// ─── La lista de espera ──────────────────────────────────────────────────────

const porLlegada = (lista: readonly EnEspera[]) => [...lista].sort((a, b) => a.llego - b.llego)

let serieEspera = 1
export function anotarEspera(nombre: string, personas: number) {
  const lista = estado.espera ?? []
  const { id, k } = idNuevo('e', serieEspera, lista)
  serieEspera = k
  poner({ ...estado, espera: [...lista, { id, nombre, personas, llego: Date.now() }] })
}
export function quitarEspera(id: string) {
  poner({ ...estado, espera: (estado.espera ?? []).filter((e) => e.id !== id) })
}
/** Deshace quitarlo o sentarlo: vuelve a su lugar en la fila, no al final. */
export function regresarEspera(e: EnEspera) {
  if (estado.espera?.some((x) => x.id === e.id)) return
  poner({ ...estado, espera: porLlegada([...(estado.espera ?? []), e]) })
}
/** Deshace haberlos sentado: su mesa vuelve a como estaba y ellos a su lugar en la fila. `false`: ya pasó algo más en ella. */
export function regresarALaEspera(antes: Mesa, grupo: EnEspera) {
  if (!restaurarMesa(antes, 'sentada')) return false
  regresarEspera(grupo)
  return true
}
/** Se sientan: la mesa se abre con ellos y salen de la lista. `false` si la mesa ya no está libre o ellos ya no esperan. */
export function sentarEspera(id: string, n: number) {
  const e = estado.espera?.find((x) => x.id === id)
  const m = estado.mesas.find((x) => x.n === n)
  if (!e || m?.estado !== 'libre') return false
  abrirMesa(n, e.personas, m.mesero)
  quitarEspera(id)
  return true
}

/** Devuelve `false` si no se puede: con una parte ya cobrada, la cuenta se cierra cobrándola o cancelando ese ticket. Con una tarjeta en la terminal, primero se sabe si pasó. Con anticipo y algo pedido, se cobra; sin pedir nada, el anticipo queda por resolver. */
export function liberarMesa(n: number) {
  if (conDinero(n) || (estado.anticipos?.[n] && brutoDe(estado, n) > 0)) return false
  const m = estado.mesas.find((x) => x.n === n)
  poner({ ...estado, mesas: conMesa(n, m && subyacente(m) !== 'reservada' ? desocupada(n) : { ...LIMPIA, estado: 'libre', reserva: undefined }), ...sueltaAnticipo(n), ...sinComanda(n) })
  return true
}

/** Se fueron sin pedir nada: su anticipo queda por resolver. «Deshacer» sólo regresa el de esta vez; uno anterior de la misma mesa era de otra gente. */
function sueltaAnticipo(n: number): Pick<Sesion, 'anticiposCerrados'> {
  const suyo = estado.anticipos?.[n]?.folio
  const { anticiposCerrados: todos = estado.anticiposCerrados } = anticiposCerrados([n], () => 0)
  return todos ? { anticiposCerrados: todos.map((a) => (a.mesa === n ? { ...a, suelto: a.folio === suyo && !a.ticket } : a)) } : {}
}

/** Deshace «Liberar reserva»: la mesa vuelve a como estaba, si nadie la ocupó entretanto. */
export function restaurarReserva(antes: Mesa) {
  const ahora = estado.mesas.find((m) => m.n === antes.n)
  if (ahora?.estado !== 'libre') return false
  poner({ ...estado, mesas: conMesa(antes.n, loQuePasaba(antes)) })
  return true
}

/**
 * Deshace lo último que se le hizo a una mesa (abrirla, pedir su cuenta, sacarla de servicio): vuelve a como estaba,
 * si sigue en el estado al que se le llevó. Si entretanto pasó algo más, no la toca y lo dice.
 */
export function restaurarMesa(antes: Mesa, si: EstadoMesa) {
  const ahora = estado.mesas.find((m) => m.n === antes.n)
  if (!ahora || ahora.estado !== si || (si === 'sentada' && lineasDe(estado, antes.n).length > 0)) return false
  // El anticipo que hay ahora es de otra gente, o entró después de abrirla: quitarlo lo dejaría en ningún lado.
  const anticipo = estado.anticipos?.[antes.n]
  if (anticipo && !conCuenta(antes) && antes.reserva?.nombre !== anticipo.cliente) return false
  const abierto = cobroAbierto(estado, antes.n)
  // Con una parte ya cobrada no vuelve a estar libre, y lo que debe es lo de ahora.
  if (conDinero(antes.n) && !conCuenta(antes)) return false
  // Si ya salió de su grupo, vuelve suelta.
  const como = antes.unidaCon !== undefined && ahora.unidaCon === undefined ? suelta(antes) : antes
  const vuelve = { ...estado, mesas: conMesa(antes.n, loQuePasaba(como)), ...anticipoDeVuelta(antes, si) }
  poner(abierto || vuelve.anticipos?.[antes.n] ? conConsumo(vuelve, antes.n) : vuelve)
  return true
}

/** Al deshacer, su anticipo: si se había liberado, vuelve a su cuenta; si se había abierto, vuelve a su reserva y entra otra vez al sentarla. */
function anticipoDeVuelta(antes: Mesa, si: EstadoMesa): Pick<Sesion, 'anticipos' | 'anticiposCerrados'> {
  const { n } = antes
  if (!conCuenta(antes)) return estado.anticipos?.[n] ? { anticipos: sin(estado.anticipos, [n]) } : {}
  const suelto = si === 'libre' || si === 'reservada' ? estado.anticiposCerrados?.find((a) => a.mesa === n && a.suelto) : undefined
  if (!suelto) return {}
  const { folio, monto, cliente, hora } = suelto
  return { anticipos: { ...estado.anticipos, [n]: { folio, monto, cliente, hora } }, anticiposCerrados: estado.anticiposCerrados!.filter((a) => a !== suelto) }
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

/**
 * Los pagos, con la cuenta como quedó al cerrarla en el último: pudo cambiar después de él, si el anticipo cubrió lo demás. Quién
 * atendía y quién cobró no cambian: la propina es suya.
 */
function pagosAlCerrar(n: number) {
  const folio = estado.cobros?.[n]?.folio
  const ultimo = folio === undefined ? -1 : estado.pagos.map((p) => p.folio).lastIndexOf(folio)
  return estado.pagos.map((p, i) => (i === ultimo && p.cuenta ? { ...p, cuenta: { ...cuentaCobrada(n), mesero: p.cuenta.mesero, cobro: p.cuenta.cobro } } : p))
}
/**
 * Cobrada: la mesa pasa a «por limpiar» y suelta su comanda. De unas unidas, cobrar una no toca lo de las otras: si a alguna le
 * falta pagar, siguen juntas, y con la última que paga quedan todas por limpiar.
 */
export function cobrarMesa(n: number) {
  const juntas = grupoDe(estado.mesas, n)
  const faltan = juntas.filter((x) => x !== n && cuentaAbierta(estado, x))
  const grupo = faltan.length ? [n] : juntas
  const cobrado = cuentaDe(estado, n)
  // Lo que quedara en cocina de una mesa que ya pagó se da por servido: no se queda esperando a nadie. Lo que se mandó al cobrar, no: apenas va.
  const ahora = Date.now()
  // Una bolsa para llevar no: pagada o no, cocina la termina y espera a su dueño con lo que lleva.
  const espera = esDeLlevar(n)
  const cocina = espera ? estado.cocina : estado.cocina.map((c) => (grupo.includes(c.mesa) && pendiente(c) && !(c.alCobrar && !c.salio) ? cerrada(c, ahora) : c))
  // Si la cuenta tenía cliente, esta visita ya cuenta: cuántas lleva, cuánto dejó y qué pidió.
  const quien = estado.clienteDe[n]
  const pedido = lineasDe(estado, n)
    .slice()
    .sort((a, b) => valorDe(b) - valorDe(a))
    .slice(0, 3)
    .map((l) => platillo(l.platillo).nombre)
    .join(', ')
  const clientes = quien ? estado.clientes.map((c) => (c.id === quien ? { ...c, visitas: c.visitas + 1, gasto: centavos(c.gasto + cobrado), ultima: 'hoy', ultimoPedido: pedido || c.ultimoPedido } : c)) : estado.clientes
  const pagada = (x: Mesa): Mesa => {
    const pago = { cobrado: x.n === n ? cobrado : x.cobrado, pagoHace: 0 }
    return !faltan.length ? { ...x, ...LIMPIA, estado: 'limpiar', ...pago } : { ...x, estado: 'unida', antes: 'limpiar', consumo: 0, cuentaHace: undefined, espera: undefined, llamada: undefined, ...pago }
  }
  // La que se sumó vacía y pidió por su lado se queda con su propia cuenta.
  const queda = (x: Mesa): Mesa => (faltan.includes(x.n) && x.antes === 'libre' ? { ...x, antes: 'comiendo' } : x)
  poner({ ...estado, pagos: pagosAlCerrar(n), cocina, clientes, mesas: estado.mesas.map((x) => (grupo.includes(x.n) ? pagada(x) : queda(x))), ...anticiposCerrados(grupo, (x) => anticipoUsado(estado, x)), ...sinComanda(...grupo), ...(espera && { comandas: estado.comandas }) })
}

/** Se fueron: lo que salió al cobrar y seguía en cocina ya no tiene a quién llevársele. Los que se sienten después no lo heredan. */
const yaSeFueron = (n: number) => estado.cocina.map((c) => (c.mesa === n && c.alCobrar && pendiente(c) ? cerrada(c, Date.now()) : c))

/** Ya la limpiaron: vuelve a estar libre. */
export function limpiarMesa(n: number) {
  poner({ ...estado, mesas: conMesa(n, desocupada(n)), cocina: yaSeFueron(n) })
}

/** Piden al mesero (o se pasó el tiempo): la mesa guarda lo que era para volver a eso. */
export function llamar(n: number, motivo: 'mesero' | 'tiempo' = 'mesero') {
  const m = estado.mesas.find((x) => x.n === n)
  if (!m || m.estado === 'llamando' || m.estado === 'libre' || m.estado === 'reservada' || m.estado === 'limpiar' || m.estado === 'fuera') return
  poner({ ...estado, mesas: conMesa(n, { estado: 'llamando', antes: enServicio(subyacente(m)) ? subyacente(m) : 'unida', llamada: { motivo, hace: 0 } }) })
}

/** El mesero atiende la llamada: la mesa vuelve a donde estaba, unida si lo iba. */
export function atender(n: number) {
  const m = estado.mesas.find((x) => x.n === n)
  if (m?.estado !== 'llamando') return
  // De dos unidas, la que ya pagó sigue pagada: vuelve a estar por limpiar debajo.
  const pagada = m.unidaCon !== undefined && m.cobrado !== undefined && !cuentaAbierta(estado, n)
  const une = m.unidaCon !== undefined
  const era = m.antes === 'unida' ? undefined : m.antes
  poner({ ...estado, mesas: conMesa(n, { estado: une ? 'unida' : (m.antes ?? 'comiendo'), antes: pagada ? 'limpiar' : une ? era : undefined, llamada: undefined }) })
}

/**
 * Une dos mesas, o suma una a un grupo. Comparten la cuenta de la que la lleva; si la otra ya traía la suya, se juntan:
 * su comanda, lo que tiene en cocina, su cliente y su anticipo, pero no los descuentos. Si no se puede, no cambia nada y dice por qué.
 */
export function unirMesas(una: number, otra: number, { juntarCuentas = false } = {}): Union {
  const dice = (n: number) => nombreDeMesa(n).replace(/^Mesa (?=\d+$)/, 'La mesa ')
  // `brutoDe`: lo que ya cubrió un anticipo o un descuento también es una cuenta.
  const union = unionDe(estado.mesas.map((m) => ({ ...m, consumo: brutoDe(estado, m.n) })), una, otra, dice)
  if (!union.ok) return union
  const { principal, juntan } = union
  // Sumar una mesa vacía no toca la cuenta. Juntar dos sí: a medio cobro, primero se termina.
  const cobrandose = juntan.length ? [principal, ...juntan].find((n) => cobroAbierto(estado, n) || estado.cobrando?.mesa === n) : undefined
  if (cobrandose !== undefined) return { ok: false, porque: `${dice(cobrandose)} se está cobrando. Termina de cobrarla primero.` }
  // Lo que va en la terminal es por lo de una sola cuenta: hasta saber si pasó, esa cuenta no cambia.
  const enTarjeta = juntan.length ? [principal, ...juntan].find((n) => cobroPorSaberse(estado, n)) : undefined
  if (enTarjeta !== undefined) return { ok: false, porque: `${dice(enTarjeta)} tiene una tarjeta en la terminal. Primero hay que saber si pasó.` }
  // Cada cuenta lleva un solo anticipo, con el folio de su reserva: así ninguno se pierde.
  const conAnticipo = [principal, ...juntan].filter((n) => estado.anticipos?.[n])
  if (conAnticipo.length > 1) return { ok: false, porque: 'Las dos traen el anticipo de su reserva. Cobra cada una por su lado.' }
  // Dos cuentas juntas ya no se separan: sin un sí expreso no pasa nada, venga de donde venga. Lo invitado también cuenta.
  const suma = juntan.find((n) => brutoDe(estado, n) > 0 || lineasDe(estado, n).length > 0)
  if (suma !== undefined && !juntarCuentas) return { ok: false, porque: 'Las dos ya tienen cuenta. Confirma si se juntan.', cuentas: { queda: principal, suma } }
  const mesas = unidas(estado.mesas, union, LIMPIA)
  const todas = [principal, ...juntan]
  // Manda la que trae consumo: su IVA es el de lo que quedó junto, y también el de las que se suman.
  const conSuConsumo = todas.filter((n) => brutoDe(estado, n) > 0)
  const manda = conSuConsumo[0] ?? principal
  const ivas = { ...estado.ivas, ...Object.fromEntries([principal, ...union.nuevas].map((n) => [n, ivaDe(estado, manda)])) }
  if (!juntan.length) {
    poner({ ...estado, mesas, ivas })
    return union
  }
  // Un descuento se autorizó para lo de una cuenta: no vale para lo de las dos.
  const descuento = conSuConsumo.length > 1 ? undefined : estado.descuentos[manda]
  const cliente = todas.map((n) => estado.clienteDe[n]).find(Boolean)
  const { comandas, previo, clienteDe, ...resto } = sinComanda(...juntan)
  const juntas: Sesion = {
    ...estado,
    ...resto,
    // Lo que la terminal no cobró era por la cifra de antes: ya no se reintenta.
    ...(estado.enTerminal && { enTerminal: sin(estado.enTerminal, todas) }),
    ...(conAnticipo.length && { anticipos: { ...sin(estado.anticipos!, conAnticipo), [principal]: estado.anticipos![conAnticipo[0]] } }),
    mesa: juntan.includes(estado.mesa) ? principal : estado.mesa,
    mesas,
    comandas: { ...comandas, [principal]: todas.flatMap((n) => lineasDe(estado, n)) },
    previo: { ...previo, [principal]: centavos(todas.reduce((t, n) => t + (estado.previo[n] ?? 0), 0)) },
    ivas,
    descuentos: { ...sin(estado.descuentos, todas), ...(descuento && { [principal]: descuento }) },
    rebajas: conSuCuenta(todas.reduce((r, n) => (estado.descuentos[n] === descuento ? r : sinSuDescuento(r, estado.descuentos[n])), estado.rebajas), juntan, principal),
    clienteDe: cliente === undefined ? clienteDe : { ...clienteDe, [principal]: cliente },
    cocina: estado.cocina.map((c) => (juntan.includes(c.mesa) && pendiente(c) ? { ...c, mesa: principal } : c)),
  }
  poner(conConsumo(juntas, principal))
  return union
}

/** Separa un grupo: cada mesa vuelve a lo que era. Cada cuenta se queda entera donde estaba; las que no tenían quedan libres, y la que ya pagó, por limpiar. */
export function separarMesas(n: number) {
  const grupo = grupoDe(estado.mesas, n)
  if (grupo.length > 1) poner({ ...estado, mesas: estado.mesas.map((x) => (grupo.includes(x.n) ? suelta(x) : x)) })
}
/** Una mesa que sale de su grupo. Si llamaba, sigue llamando. */
function suelta(x: Mesa): Mesa {
  // Con su cuenta abierta no queda libre ni por limpiar, aunque se haya unido vacía.
  const debe = cuentaAbierta(estado, x.n)
  // Si llamó, ya no se sabe qué era: la que se sumó llegó vacía.
  const era = x.antes !== undefined && x.antes !== 'unida' ? x.antes : x.grupo && x.grupo[0] !== x.n ? 'libre' : 'comiendo'
  const vuelve = debe ? (enServicio(era) ? era : 'comiendo') : x.cobrado === undefined ? era : 'limpiar'
  if (x.estado === 'llamando') return { ...x, antes: vuelve === 'libre' ? 'sentada' : vuelve, unidaCon: undefined, grupo: undefined }
  return vuelve === 'libre' ? { ...x, ...LIMPIA, estado: 'libre' } : { ...x, estado: vuelve, antes: undefined, unidaCon: undefined, grupo: undefined }
}

/** Las mesas cuando `n` sale de su grupo: las demás siguen juntas, con la cuenta en la que la tenga; si queda una, suelta. */
function sinEnGrupo(n: number): readonly Mesa[] {
  const [lleva, ...otras] = grupoDe(estado.mesas, n)
  const quedan = lleva === n ? [...otras].sort((a, b) => Number(cuentaAbierta(estado, b)) - Number(cuentaAbierta(estado, a))) : [lleva, ...otras.filter((x) => x !== n)]
  return estado.mesas.map((x) => {
    if (x.n === n && quedan.length) return suelta(x)
    if (!quedan.includes(x.n)) return x
    return quedan.length < 2 ? suelta(x) : { ...x, grupo: quedan, unidaCon: x.n === quedan[0] ? quedan[1] : quedan[0] }
  })
}

/** Un id que nadie tenga: lo que se retoma de un cobro a medias ya trae los suyos. */
function idNuevo(letra: string, desde: number, hay: readonly { id: string }[]) {
  let k = desde + 1
  while (hay.some((x) => x.id === `${letra}${k}`)) k++
  return { id: `${letra}${k}`, k }
}

/** Deshace una unión donde sólo había una cuenta: la que se sumó vuelve a como estaba y el grupo que ya iba se queda. */
export function deshacerUnion(antes: Sesion, principal: number, nueva: number) {
  if (!grupoDe(estado.mesas, principal).includes(nueva)) return
  const eran = (n: number) => antes.mesas.find((m) => m.n === n)
  const llama = (n: number) => estado.mesas.find((m) => m.n === n && m.estado === 'llamando')?.llamada
  // Si llamaba, su llamada había pasado a la que lleva la cuenta: regresa con ella, a menos que ya la atendieran.
  const era = eran(nueva)
  const suya = era?.estado === 'llamando' ? llama(principal) : llama(nueva)
  if (era?.estado === 'llamando' && eran(principal)?.estado !== 'llamando') atender(principal)
  poner({ ...estado, mesas: sinEnGrupo(nueva) })
  // Sin nada suyo por cobrar ni cobrado, vuelve a como estaba.
  if (era && !cuentaAbierta(estado, nueva) && estado.mesas.find((m) => m.n === nueva)?.cobrado === undefined) {
    const como = suya && subyacente(era) === 'libre' ? 'sentada' : subyacente(era)
    poner({ ...estado, mesas: conMesa(nueva, { ...LIMPIA, ...loQuePasaba(era), ...(suya ? { estado: 'llamando', antes: como, llamada: suya } : { estado: como, antes: undefined, llamada: undefined }) }) })
  }
  // Su anticipo vuelve con ella, si la otra cuenta no lo ha usado ya y a ella no le han puesto otro.
  const anticipo = antes.anticipos?.[nueva]
  if (anticipo && !estado.anticipos?.[nueva] && estado.anticipos?.[principal]?.folio === anticipo.folio) poner(conConsumo(conConsumo({ ...estado, anticipos: { ...sin(estado.anticipos, [principal]), [nueva]: anticipo } }, principal), nueva))
  const suyo = antes.clienteDe[nueva]
  if (suyo === undefined || antes.clienteDe[principal] !== undefined || estado.clienteDe[principal] !== suyo) return
  poner({ ...estado, clienteDe: { ...sin(estado.clienteDe, [principal]), [nueva]: suyo } })
}

/** Una mesa libre o por limpiar sale de servicio, con su motivo. */
export function ponerFuera(n: number, motivo: string) {
  if (conDinero(n)) return
  poner({ ...estado, mesas: conMesa(n, { ...LIMPIA, estado: 'fuera', motivo }), cocina: yaSeFueron(n) })
}

export function quitarFuera(n: number) {
  poner({ ...estado, mesas: conMesa(n, desocupada(n)) })
}

let serie = 0
/** Misma medida e igual de para llevar. Lo pesado nunca es lo mismo: cada pesada es su línea. */
const mismoComo = (a: Como, b: Como) => a.peso === undefined && b.peso === undefined && a.medida === b.medida && !a.llevar === !b.llevar
const mismas = (a: Opciones, b: Opciones) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())

/**
 * Agrega a la comanda. Si ya hay una línea igual sin enviar y al mismo precio, le suma; si no, abre una nueva. Cada pesada es su línea. `unitario`: lo
 * que costaba en centavos, sólo si ya había salido a cocina y se está volviendo a poner.
 */
export const agregar = (n: number, platillo: string, opciones: Opciones, cantidad = 1, nota?: string, unitario?: number, como: Como = {}) => suma(n, platillo, opciones, cantidad, nota, unitario, como)

/** Lo que pidió la mesa desde sus teléfonos: sólo se suma a uno de esos renglones (`con`), nunca a lo que anota el mesero. */
export const agregarAparte = (n: number, platillo: string, opciones: Opciones, cantidad: number, nota: string | undefined, con: readonly string[], unitario?: number, como: Como = {}) => suma(n, platillo, opciones, cantidad, nota, unitario, como, con)

function suma(n: number, platillo: string, opciones: Opciones, cantidad: number, nota?: string, unitario?: number, como: Como = {}, con?: readonly string[]) {
  const lineas = lineasDe(estado, n)
  const cuesta = unitario ?? unitarioDe({ platillo, opciones, ...como })
  const igual = lineas.find((l) => (con ? con.includes(l.id) : !l.aparte) && !l.enviada && l.platillo === platillo && (l.nota ?? '') === (nota ?? '') && (l.unitario === unitario || l.unitario === cuesta) && mismas(l.opciones, opciones) && mismoComo(l, como))
  const siguientes = igual ? lineas.map((l) => (l === igual ? { ...l, cantidad: l.cantidad + cantidad } : l)) : [...lineas, { id: `n${++serie}`, platillo, cantidad, opciones, nota, ...como, enviada: false, unitario, ...(con && { aparte: true as const }) }]
  // La que llamó estando libre ya no lo está: si siguiera libre, la siguiente que la abriera borraría su cuenta.
  const libre = estado.mesas.some((m) => m.n === n && m.estado === 'llamando' && m.antes === 'libre')
  poner({ ...estado, comandas: { ...estado.comandas, [n]: siguientes }, ...(libre && { mesas: conMesa(n, { antes: 'sentada' }) }) })
}

/** Cambia la cantidad de una línea sin enviar; en cero, la quita. Si su precio ya se fijó y la carta cambió, las que se suman van aparte, a lo de ahora. */
export function cambiarCantidad(n: number, id: string, cantidad: number) {
  const suya = lineasDe(estado, n).find((l) => l.id === id)
  if (suya?.unitario !== undefined && cantidad > suya.cantidad && suya.unitario !== unitarioDe({ ...suya, unitario: undefined })) return agregar(n, suya.platillo, suya.opciones, cantidad - suya.cantidad, suya.nota, undefined, { medida: suya.medida, peso: suya.peso, llevar: suya.llevar })
  const siguientes = lineasDe(estado, n).flatMap((l) => (l.id !== id ? [l] : cantidad <= 0 ? [] : [{ ...l, cantidad }]))
  poner({ ...estado, comandas: { ...estado.comandas, [n]: siguientes } })
}

/** Cambia cómo va una línea que todavía no sale: sus opciones, su nota, su medida o peso, y si es para llevar. Sin `como`, eso último se queda igual. */
export function editarLinea(n: number, id: string, opciones: Opciones, nota?: string, como?: Como) {
  const cambia = (l: Linea): Linea => {
    const { medida, peso, llevar } = como ?? l
    return { ...l, opciones, nota, medida, peso, llevar, unitario: mismas(l.opciones, opciones) && l.medida === medida && l.peso === peso ? l.unitario : undefined }
  }
  poner({ ...estado, comandas: { ...estado.comandas, [n]: lineasDe(estado, n).map((l) => (l.id === id && !l.enviada ? cambia(l) : l)) } })
}

/** «Va después»: la línea se queda aquí cuando sale lo demás. */
export function marcarDespues(n: number, id: string, despues: boolean) {
  poner({ ...estado, comandas: { ...estado.comandas, [n]: lineasDe(estado, n).map((l) => (l.id === id && !l.enviada ? { ...l, despues: despues || undefined } : l)) } })
}

// ─── La comanda va a cocina y vuelve ────────────────────────────────────────
// Mandar no es «ya quedó»: la comanda sale con `envio` en camino y aquí espera a que cocina conteste. Quién contesta
// (la cocina simulada, site/cocina-simulada.ts) llama a `llegoComanda` o a `falloEnvio`; lo que se toca en la
// pantalla de Cocina (tomarla, tachar, sacarla) mueve el mismo estado, y el mesero lo ve en su comanda y en su mesa.

/** Con comida pedida, la mesa que no pedía pasa a «esperando». La que ya come sigue comiendo: su ronda se ve en su marca. */
const alPedir = (m: Mesa, consumo = m.consumo): Mesa => (subyacente(m) === 'sentada' ? avanzar({ ...m, consumo }, 'esperando', { espera: 0 }) : { ...m, consumo })

/** Manda a cocina lo nuevo, como una ronda, y ahí su precio queda fijo. Devuelve la ronda que salió (todavía en camino), o `null` si no había nada. */
export function enviarACocina(n: number): { id: string; piezas: number } | null {
  const lineas = lineasDe(estado, n)
  const nuevas = porSalir(lineas)
  const piezas = nuevas.reduce((s, l) => s + l.cantidad, 0)
  if (!piezas) return null
  const id = rondaAbierta(estado, n)
  const comandas = { ...estado.comandas, [n]: lineas.map((l) => (nuevas.includes(l) ? { ...l, enviada: true, despues: undefined, ronda: id, unitario: unitarioDe(l), dice: resumenDe(l) } : l)) }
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

/** Esa comanda salió al cobrar: cocina la termina aunque la mesa ya haya pagado. */
export const saleAlCobrar = (id: string) => cambiarComanda(id, (c) => ({ ...c, alCobrar: true }))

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
  // Las de ejemplo vienen con su número puesto: si esa mesa ya no se ve, no hay a quién servirla.
  if (!estado.mesas.some((m) => m.n === c.mesa)) return
  poner({ ...estado, cocina: [...estado.cocina, c], mesas: estado.mesas.map((m) => (m.n === c.mesa ? alPedir(m) : m)) })
}

/** Alguien en cocina toma la comanda («Empezar»). Aquí, entera; con el motor, desde una estación sólo lo suyo. */
export function tomarComanda(id: string, _estacion?: string) {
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

/** En cocina ya vieron que esa pieza se canceló. Si no queda nada que servir, la comanda se cierra: nadie la espera en el pase. */
export function darseEnterado(comanda: string, pieza: string) {
  const ahora = Date.now()
  cambiarComanda(comanda, (c) => {
    const piezas = c.piezas.map((p) => (p.id === pieza ? { ...p, enterada: true } : p))
    return piezas.every((p) => p.cantidad === 0 && p.enterada) ? cerrada({ ...c, piezas }, ahora) : { ...c, piezas }
  })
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

/**
 * Registra un pago: una cuenta completa o una de sus partes, que comparten folio. `queda`: todavía faltan partes, y así se
 * está dividiendo. Desde ahí la cuenta sigue abierta con ese folio, aunque la mesa se mude o cambie de número. Es del turno en
 * que se cobró (`turno`), aunque este aparato ya esté en otra caja; sin decirlo, del de ahora. `precios`: a cómo se cobró cada
 * línea, en centavos. La que todavía seguía a la carta se queda así: a los que faltan se les cobra lo mismo.
 */
export function registrarPago(pago: Omit<Pago, 'hora'>, queda?: Omit<CobroAbierto, 'folio'>, precios?: ReadonlyMap<string, number>) {
  const lineas = lineasDe(estado, pago.mesa)
  const fijas = precios && lineas.some((l) => l.unitario === undefined) ? { comandas: { ...estado.comandas, [pago.mesa]: lineas.map((l) => (l.unitario === undefined ? { ...l, unitario: precios.get(l.id) } : l)) } } : {}
  const conFijas = { ...estado, ...fijas }
  const sig = { ...conFijas, pagos: [...estado.pagos, { ...pago, hora: horaDelTurno(), turno: pago.turno ?? estado.turno?.folio, cuenta: cuentaCobrada(pago.mesa, conFijas) }] }
  poner(queda ? conConsumo({ ...sig, cobros: { ...estado.cobros, [pago.mesa]: { ...queda, folio: pago.folio } } }, pago.mesa) : sig)
}

/** Lo que se está cobrando, como va a quedar en Ventas. */
export function cuentaCobrada(n: number, s: Sesion = estado): CuentaCobrada {
  const previo = s.previo[n] ?? 0
  const d = s.descuentos[n]
  const monto = montoDescuento(d, brutoDe(s, n))
  const mesa = s.mesas.find((m) => m.n === n)
  const anticipo = anticipoUsado(s, n)
  return {
    ...(anticipo > 0 && { anticipo }),
    renglones: [
      ...(previo > 0 ? [{ id: 'previo', platillo: '', nombre: 'Rondas anteriores', cant: 1, total: previo }] : []),
      ...lineasDe(s, n).map((l) => {
        const cocina = soloDeCocina(l)
        return { id: l.id, platillo: l.platillo, nombre: nombreDe(l), cant: l.cantidad, total: importeDe(l), extras: extrasDe(l), ...(cocina && { cocina }) }
      }),
    ],
    ...(d && monto > 0 && { descuento: { nombre: d.tipo === 'pct' ? `${d.valor} % · ${d.motivo}` : d.motivo, monto } }),
    ...(ivaDe(s, n).puntosBase > 0 && { iva: ivaDe(s, n) }),
    // Una bolsa no la atiende nadie en particular.
    mesero: mesa && !esDeLlevar(n) ? MESEROS[mesa.mesero]?.corto : undefined,
    cobro: s.turno ? deCorto(s.turno.quien).corto : undefined,
  }
}

// ─── Corregir una venta ─────────────────────────────────────────────────────

/**
 * Regresa dinero de una venta: el efectivo sale de la caja de este aparato, hoy. El corte del día en que se cobró no cambia, y una propina que ya se
 * entregó no se le descuenta a nadie. `v`: la venta. `null`: no lo hay en el cajón.
 */
export function devolverVenta(d: Omit<Devolucion, 'id' | 'hora' | 'dia' | 'turno' | 'propinaDada' | 'deVenta'>, v?: DeVenta) {
  const id = `v${++folioMov}`
  const dada = d.propina > 0 ? propinaDada(estado, v ?? d) : undefined
  const una: Devolucion = { ...d, id, hora: horaDelTurno(), dia: 'hoy', turno: (estado.turno ?? estado.turnoPrevio)?.folio ?? '', ...(dada && { propinaDada: dada }), ...(d.propina > 0 && { deVenta: { folio: d.folio, dia: v?.dia, hora: v?.hora, mesero: v?.mesero } }) }
  const efectivo = d.por.find((p) => p.metodo === 'efectivo')?.monto ?? 0
  if (efectivo > 0 && (!estado.turno || cifrasDelTurno(estado).debeHaber < efectivo)) return null
  const sale = { id, hora: una.hora, concepto: `Devolución ${d.folio}`, monto: -efectivo, quien: d.quien, autorizo: d.autorizo }
  // Lo que había pagado su anticipo no sale de ninguna caja: queda dicho en el corte, para que gerencia lo resuelva.
  const suyo = estado.anticiposCerrados?.find((a) => a.ticket === d.folio && !a.devolucion)
  const resta = Math.round((d.consumo + d.propina) * 100) - d.por.reduce((t, p) => t + Math.round(p.monto * 100), 0)
  const porResolver = suyo && resta > 0 && { anticiposCerrados: [...estado.anticiposCerrados!, { ...suyo, monto: resta, usado: 0, hora: una.hora, turno: estado.turno?.folio, devolucion: id }] }
  poner({ ...estado, ...porResolver, devoluciones: [...(estado.devoluciones ?? []), una], movimientos: efectivo > 0 ? [...estado.movimientos, sale] : estado.movimientos })
  return id
}
/**
 * La quita y regresa a la caja lo que había salido. `false`: esa caja ya hizo su corte, o lo hizo el turno de la venta: ese corte ya
 * dijo a quién se le debe, y la propina volvería a deberse sin estar a nombre de nadie.
 */
export function deshacerDevolucion(id: string) {
  const una = estado.devoluciones?.find((d) => d.id === id)
  if (una && una.propina > 0 && !una.propinaDada && !cajaDeVenta(estado, una.deVenta ?? { folio: una.folio })) return false
  if (una?.por.some((p) => p.metodo === 'efectivo') && !deshacerMovimiento(id)) return false
  const { anticiposCerrados } = estado
  poner({ ...estado, ...(anticiposCerrados && { anticiposCerrados: anticiposCerrados.filter((a) => a.devolucion !== id) }), devoluciones: (estado.devoluciones ?? []).filter((d) => d.id !== id) })
  return true
}
/** Lo de tarjeta o transferencia ya se regresó en la terminal o en el banco. */
export function terminalRegresada(id: string, hecha = true) {
  poner({ ...estado, devoluciones: (estado.devoluciones ?? []).map((d) => (d.id === id ? { ...d, hecha } : d)) })
}
/**
 * Se anotó en una forma de pago y fue otra, o la propina quedó mal. El total no se toca y el corte de esta caja cambia solo.
 * `false`: su turno ya hizo el corte, o esa propina ya se entregó y no puede bajar.
 */
export function corregirPago(pago: Pago, cambio: { metodo: Metodo; propina: number }, v?: DeVenta) {
  const es = (p: Pago) => p.folio === pago.folio && !p.cancelado
  const suya = { hora: pago.hora, mesero: v?.mesero, folio: pago.folio, turno: pago.turno }
  if (!cajaDeVenta(estado, suya)) return false
  if (cambio.propina < (estado.pagos.find(es) ?? pago).propina && propinaDada(estado, suya)) return false
  const era = pago.era ?? { metodo: pago.metodo, propina: pago.propina }
  const nuevo = { ...pago, ...cambio, era }
  poner({ ...estado, pagos: estado.pagos.some(es) ? estado.pagos.map((p) => (es(p) ? nuevo : p)) : [nuevo, ...estado.pagos] })
  return true
}

// ─── La caja ────────────────────────────────────────────────────────────────

/** Lo que quedó sin turno porque la caja estaba cerrada pasa a ser de `folio`: así sale en un solo corte. */
function conSuTurno(folio: string): Pick<Sesion, 'anticiposCerrados' | 'porAclarar'> {
  const { anticiposCerrados, porAclarar } = estado
  const suyo = <T extends { turno?: string }>(x: T): T => (x.turno === undefined ? { ...x, turno: folio } : x)
  return { ...(anticiposCerrados && { anticiposCerrados: anticiposCerrados.map(suyo) }), ...(porAclarar && { porAclarar: porAclarar.map(suyo) }) }
}
/** Abre la caja de este aparato: desde aquí se puede cobrar. El turno empieza limpio, con el fondo que se contó y, aparte, las propinas que dejó su último corte. */
export function abrirTurno(fondo: number, quien: string) {
  const k = numeroDeCorte(estado)
  const deAntes = estado.turnoPrevio?.alEquipo
  const folio = `MP-C-${String(k).padStart(4, '0')}`
  // Lo que el banco aprobó, o lo que sobró de un anticipo, con todas las cajas cerradas sale en el corte de ésta.
  poner({ ...estado, ...conSuTurno(folio), turno: { abrio: horaDelTurno(), quien, fondo, folio, ...(deAntes && { deAntes }) }, turnoPrevio: null, movimientos: [], propinaDeAntes: centavos((estado.propinaDeAntes ?? 0) + propinaDelTurno(estado)) })
}

/**
 * El corte cerró el turno: la caja queda cerrada con el fondo que se dejó para mañana, que nunca es más de lo contado. Las
 * propinas del equipo también se quedan, y se siguen debiendo. `false`: no hay turno, es la última abierta y quedan mesas sin cobrar,
 * no se sabe si pasó un cobro suyo con tarjeta, o el cajón ya no está como lo `visto` al contar.
 */
export function cerrarTurno(fondo: number, contado = fondo, visto?: LoDelCajon) {
  if (!estado.turno || porCobrar(estado).length || mesasPorSaberse(estado).length || (visto && cambioElCajon(visto, loDelCajon(estado)))) return false
  const { alEquipo, seQueda } = paraManana(fondo, contado, propinaEnElCajon(estado))
  const { folio } = estado.turno
  // Lo que se queda de quien reservó y no llegó sale en el primer corte que se cierre, de la caja que sea, y en ningún otro.
  const seQuedan = estado.seQuedan?.map((x) => (x.turno === undefined ? { ...x, turno: folio } : x))
  poner({ ...estado, ...conSuTurno(folio), ...(seQuedan && { seQuedan }), turno: null, turnoPrevio: { ...estado.turno, ...(alEquipo > 0 && { alEquipo }) }, fondoDejado: seQueda })
  return true
}

/** Reabre el turno que se acababa de cerrar (para corregir el corte), con su porqué. */
export function reabrirTurno(reabierto?: Turno['reabierto']) {
  if (estado.turno || !estado.turnoPrevio) return
  const { folio } = estado.turnoPrevio
  if (estado.cortes) poner({ ...estado, cortes: estado.cortes.filter((c) => c.folio !== folio) })
  const { alEquipo: _, ...suyo } = estado.turnoPrevio
  poner({ ...estado, turno: { ...suyo, ...(reabierto && { reabierto }) }, turnoPrevio: null })
}

/** Pone otra caja en este aparato. La que estaba se queda como iba. */
export function usarCaja(id: string) {
  if (id === estado.aqui) return
  const { donde: _, ...suya } = cajaDe(estado, id)
  const { [id]: __, ...resto } = estado.otras
  poner({ ...estado, ...suya, aqui: id, otras: estado.aqui === null ? resto : { ...resto, [estado.aqui]: cajaDe(estado, estado.aqui) } })
}

/** Este aparato se queda sin caja hasta que tome una. La que tenía se queda como iba. */
export function dejarCaja() {
  const { aqui } = estado
  if (aqui === null) return
  poner({ ...estado, turno: null, turnoPrevio: null, fondoDejado: null, movimientos: [], aqui: null, otras: { ...estado.otras, [aqui]: cajaDe(estado, aqui) } })
}

/** Si la de este aparato se quitó, o no tenía, toma una que esté libre; si no hay, se queda sin caja. Lo que guardaba la quitada se queda con ella. */
export function tomarLaQueQuede() {
  // Con el motor, en cuál cobra este aparato lo dice el servidor.
  if (MOTOR) return
  const { cajas } = cajasGuardadas()
  if (estado.turno || cajas.some((c) => c.id === estado.aqui)) return
  const otra = cajas.find((c) => !cajaDe(estado, c.id).donde)
  if (otra) usarCaja(otra.id)
  else dejarCaja()
}

/** Las cajas que guardó otra ventana de este aparato. La que aquí está abierta se queda hasta su corte. */
function tomarLasDeLaOtra() {
  if (MOTOR) return
  tomarCajas((id) => cajaDe(estado, id).turno !== null)
  tomarLaQueQuede()
}
/** Vuelve a leer lo guardado, por si no llegó el aviso. Lo que este aparato no pudo guardar no se pierde: eso no se relee. */
export const tomarCajasGuardadas = () => void (seGuardaron() && tomarLasDeLaOtra())
// Se oye desde aquí, que siempre está cargado: quien está en Cobrar se entera de lo que se cambió en Cajas en otra ventana.
if (typeof window !== 'undefined') {
  // `null`: se borró todo lo de este sitio.
  window.addEventListener('storage', (e) => (e.key === CLAVE_DE_CAJAS || e.key === null) && tomarLasDeLaOtra())
}

/**
 * Trae a este aparato una caja abierta en otro: es la misma, con su turno, su dinero y su dueño. Devuelve cómo
 * regresarla, o `null` si no se puede (ya no está allá, o este aparato ya cobra en una).
 */
export function traerCaja(id: string): (() => void) | null {
  const { donde } = cajaDe(estado, id)
  if (!donde || (cajaQueCobra(estado) !== null && !estado.otras[id]?.turno?.dia)) return null
  const antes = estado.aqui
  usarCaja(id)
  return () => {
    if (estado.aqui !== id) return
    const suya = { ...cajaDe(estado, id), donde }
    if (antes === null) dejarCaja()
    else usarCaja(antes)
    poner({ ...estado, otras: { ...estado.otras, [id]: suya } })
  }
}

/** Para el panel: las cajas como al abrir la página. Devuelve cómo deshacerlo. */
export function ponerCajaDeEjemplo(como: CajaAlEmpezar) {
  const { turno, turnoPrevio, fondoDejado, movimientos, aqui, otras, propinaDeAntes } = estado
  poner({ ...estado, ...cajasDeEjemplo(como), propinaDeAntes: undefined })
  return () => poner({ ...estado, turno, turnoPrevio, fondoDejado, movimientos, aqui, otras, propinaDeAntes })
}

let folioMov = 0
/** Efectivo que entra (monto positivo) o sale (negativo) del cajón, y quién lo autorizó si pedía PIN. Devuelve su id, para deshacerlo, o `null` si no puede salir. */
export function registrarMovimiento(concepto: string, monto: number, quien?: string, autorizo?: string, para?: string) {
  if (monto < 0 && noPuedeSalir(concepto, -monto, { hay: cifrasDelTurno(estado).debeHaber, debe: propinaPorEntregar(estado) })) return null
  const id = `m${++folioMov}`
  const tras = concepto === PROPINAS_PAGADAS ? estado.pagos.at(-1)?.folio : undefined
  poner({ ...estado, movimientos: [...estado.movimientos, { id, hora: horaDelTurno(), concepto, monto, quien, ...(autorizo && { autorizo }), ...(para && { para }), ...(tras && { tras }) }] })
  return id
}
/**
 * Lo deshace en la caja donde se anotó, aunque ya se esté en otra: anota el contrario, no lo borra. `false` si su turno ya se
 * cerró (ya salió en el corte), si ya se había deshecho o si era una entrada que ya se gastó.
 */
export function deshacerMovimiento(id: string, quien?: string, autorizo?: string) {
  const suyo = porDeshacer(estado, id)
  if (!suyo || noAlcanzaParaDeshacer(estado, id)) return false
  const { caja, m } = suyo
  const contrario: Movimiento = { id: `m${++folioMov}`, hora: horaDelTurno(), concepto: `Se deshizo: ${m.concepto}`, monto: -m.monto, quien, ...(autorizo && { autorizo }), deshace: id }
  const movimientos = [...cajaDe(estado, caja).movimientos, contrario]
  const luego = caja === estado.aqui ? { ...estado, movimientos } : { ...estado, otras: { ...estado.otras, [caja]: { ...cajaDe(estado, caja), movimientos } } }
  // Si con ésa se había entregado una propina devuelta, ahora sí deja de deberse; menos si hay otra entrega, aunque sea de después.
  const devoluciones = estado.devoluciones?.map((d) => {
    if (!d.propinaDada?.includes(id)) return d
    const { propinaDada: eran, ...sin } = d
    const quedan = eran.filter((x) => x !== id)
    const dada = quedan.length ? quedan : d.deVenta && entregasDe(luego, d.deVenta)
    return dada ? { ...sin, propinaDada: dada } : sin
  })
  poner({ ...luego, devoluciones })
  return true
}

/** Guarda cómo quedó un corte, para el del día. Si se reabre, se quita. */
export function anotarCorte(c: CorteHecho) {
  poner({ ...estado, cortes: [...(estado.cortes ?? []).filter((x) => x.folio !== c.folio), c] })
}

// ─── Descuentos, cortesías y cancelaciones ──────────────────────────────────
// Todo lo que baja una cuenta o deshace algo ya mandado lleva su porqué y, cuando toca, quién lo autorizó (el PIN de
// gerencia, ui/autorizar.tsx). Queda anotado para los reportes de la dueña.

let folioNota = 0
const nota = () => ({ id: `x${++folioNota}`, hora: horaDelTurno() })
/** La cuenta cambió: lo que la mesa trae a la vista también. */
const conConsumo = (s: Sesion, n: number): Sesion => ({ ...s, mesas: s.mesas.map((m) => (m.n === n ? { ...m, consumo: consumoDe(s, n) } : m)) })

/** El reporte sin el descuento que se quita. Los de cuentas ya cobradas se quedan, aunque hayan sido en la misma mesa. */
const sinSuDescuento = (rebajas: Sesion['rebajas'], d?: Descuento) => rebajas.filter((r) => r.id !== d?.registro)
/** Lo rebajado a unas cuentas todavía abiertas, a nombre de la mesa que se las queda. */
const conSuCuenta = (rebajas: Sesion['rebajas'], de: readonly number[], a: number) =>
  rebajas.map((r) => (de.includes(r.mesa) && (r.id === estado.descuentos[r.mesa]?.registro || lineasDe(estado, r.mesa).some((l) => r.id === `c-${r.mesa}-${l.id}`)) ? { ...r, mesa: a, id: r.id.replace(`c-${r.mesa}-`, `c-${a}-`) } : r))

/** Pone (o quita, con `null`) el descuento de una cuenta. Se queda con el tope de hoy: cambiarlo después no toca los ya dados. */
export function ponerDescuento(n: number, d: Descuento | null, quien = '') {
  if (bolsaPagada(estado, n)) return
  const anotado = nota()
  const descuentos = d ? { ...estado.descuentos, [n]: { ...d, tope: topeDe(ventaGuardada(), d.rol), registro: anotado.id } } : sin(estado.descuentos, [n])
  const sig = { ...estado, descuentos }
  const monto = montoDescuento(d ?? undefined, brutoDe(estado, n))
  // En el reporte queda sólo el último descuento de la cuenta: cambiarlo no deja dos.
  const rebajas = sinSuDescuento(estado.rebajas, estado.descuentos[n])
  if (d) rebajas.push({ ...anotado, clase: 'descuento', mesa: n, detalle: d.tipo === 'pct' ? `${d.valor}\u00a0% de la cuenta` : 'Monto fijo', monto, motivo: d.motivo, quien, autorizo: d.autorizo })
  poner(conConsumo({ ...sig, rebajas }, n))
}

/** Marca una línea como cortesía (o deja de serlo, con `null`). */
export function ponerCortesia(n: number, id: string, c: { motivo: string; autorizo: string } | null, quien = '') {
  const l = lineasDe(estado, n).find((x) => x.id === id)
  if (!l || bolsaPagada(estado, n)) return
  const comandas = { ...estado.comandas, [n]: lineasDe(estado, n).map((x) => (x.id === id ? { ...x, cortesia: c ?? undefined } : x)) }
  const rebajas = estado.rebajas.filter((r) => r.id !== `c-${n}-${id}`)
  if (c) rebajas.push({ ...nota(), id: `c-${n}-${id}`, clase: 'cortesia', mesa: n, detalle: `${l.cantidad} × ${nombreDe(l)}`, monto: valorDe(l), motivo: c.motivo, quien, autorizo: c.autorizo })
  poner(conConsumo({ ...estado, comandas, rebajas }, n))
}

/**
 * Cancela `cantidad` de una línea que ya salió a cocina. La cuenta baja, cocina lo ve tachado en su comanda (si no
 * lo había sacado) y queda anotado con su porqué y quién lo autorizó.
 */
export function cancelarLinea(n: number, id: string, cantidad: number, datos: { motivo: string; quien: string; autorizo: string }) {
  const l = lineasDe(estado, n).find((x) => x.id === id)
  if (!l || bolsaPagada(estado, n)) return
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
            return { ...pz, cantidad: Math.max(0, queda), canceladas: (pz.canceladas ?? 0) + k, enterada: undefined, hecha: queda <= 0 ? true : pz.hecha }
          }),
        },
  )
  const una: Cancelacion = { ...nota(), clase: 'platillo', mesa: n, detalle: `${k} × ${nombreDe(l)}`, monto: (unitarioDe(l) * k) / 100, ...datos }
  poner(conConsumo({ ...estado, comandas, cocina, cancelaciones: [...estado.cancelaciones, una] }, n))
}

/**
 * Cancela lo que el turno abierto cobró de un ticket: deja de contar en su venta, su propina y su cajón, y queda anotado. Lo
 * que se cobró en otro turno (de otra caja, o de ésta antes de su corte) sigue pagado: un corte ya hecho no cambia. Si a la
 * cuenta le faltaban partes, la mesa vuelve a deber lo cancelado. `false`: no quedaba nada que cancelar, o el efectivo que se
 * devuelve ya no está en el cajón.
 */
export function cancelarTicket(folio: string, datos: { motivo: string; quien: string; autorizo: string }): boolean {
  const suyos = porCancelar(estado, folio)
  // Lo que ya se regresó desde Ventas no se regresa otra vez.
  if (!suyos.length || noAlcanzaParaCancelar(estado, folio) || estado.devoluciones?.some((d) => d.folio === folio)) return false
  const seVa = (p: Pago) => suyos.includes(p)
  const total = centavos(suyos.reduce((t, p) => t + p.total + p.propina, 0))
  const una: Cancelacion = { ...nota(), clase: 'ticket', mesa: suyos[0].mesa, detalle: `Ticket ${folio}`, monto: total, ...datos }
  const mesa = mesaConFolio(estado, folio)
  const abierta = mesa === undefined ? undefined : cobroAbierto(estado, mesa)
  const sig = { ...estado, pagos: estado.pagos.map((p) => (seVa(p) ? { ...p, cancelado: { motivo: datos.motivo, autorizo: datos.autorizo, ...(!abierta && { cerrada: true as const }) } } : p)), cancelaciones: [...estado.cancelaciones, una] }
  if (mesa === undefined || !abierta) {
    // Ya no queda nada pagado de esa cuenta: su anticipo tampoco se gastó en ella, y queda entero por resolver.
    const nada = !sig.pagos.some((p) => p.folio === folio && !p.cancelado)
    poner(nada && estado.anticiposCerrados ? { ...sig, anticiposCerrados: estado.anticiposCerrados.map((a) => (a.ticket === folio ? { ...a, usado: 0 } : a)) } : sig)
    return true
  }
  const pagadas = partesPagadas(estado, mesa)
  const pagaron = abierta.pagaron.filter((_, i) => !seVa(pagadas[i]))
  poner(conConsumo({ ...sig, cobros: pagaron.length ? { ...estado.cobros, [mesa]: { ...abierta, pagaron } } : sin(estado.cobros!, [mesa]) }, mesa))
  return true
}

// ─── Mover y pasar ──────────────────────────────────────────────────────────

/**
 * Muda a la gente con su cuenta a otra mesa: se lleva su comanda, lo que tiene en cocina, su descuento y su cliente.
 * La que dejan queda por limpiar. Devuelve `false` si no se pudo (la de destino ya no está libre, o van unidas).
 */
export function moverCuenta(de: number, a: number) {
  const origen = estado.mesas.find((m) => m.n === de)
  const destino = estado.mesas.find((m) => m.n === a)
  if (!origen || !destino || de === a || !recibeCuenta(destino) || origen.estado === 'unida' || origen.unidaCon !== undefined) return false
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
    rebajas: conSuCuenta(estado.rebajas, [de], a),
    ivas: { ...sin(estado.ivas ?? {}, [de]), [a]: ivaDe(estado, de) },
    clienteDe: lleva(estado.clienteDe),
    ...(estado.cobros && { cobros: lleva(estado.cobros) }),
    ...(estado.enTerminal && { enTerminal: lleva(estado.enTerminal) }),
    ...(estado.anticipos && { anticipos: lleva(estado.anticipos) }),
    ...(estado.cobrando?.mesa === de && { cobrando: { ...estado.cobrando, mesa: a } }),
    cocina: estado.cocina.map((c) => (c.mesa === de && pendiente(c) ? { ...c, mesa: a } : c)),
  })
  return true
}

/** La mesa (y su grupo, si va unida) pasa a otro mesero: lo que tenga en cocina le avisa a quien la recibe. */
export function pasarMesa(n: number, mesero: number) {
  const m = estado.mesas.find((x) => x.n === n)
  if (!m || m.mesero === mesero) return
  const grupo = grupoDe(estado.mesas, n)
  poner({ ...estado, mesas: estado.mesas.map((x) => (grupo.includes(x.n) ? { ...x, mesero } : x)), cocina: estado.cocina.map((c) => (grupo.includes(c.mesa) && pendiente(c) ? { ...c, mesero } : c)) })
}

/** El mapa de mesas cambió (site/mapa.ts): cada mesa toma su lugar y su número, con su cuenta y su comanda. */
export function ponerMapa(antes: Mapa, mapa: Mapa) {
  poner(conMapa(estado, antes, mapa))
}

/** Otra ventana guardó un mapa que aquí esconde una mesa ocupada: se pone cuando quede libre. Mientras, éste no se edita. */
let enEspera: No | null = null
export const mapaEnEspera = () => enEspera

/** Toma el mapa que guardó otra ventana de este aparato. Las cuentas de ésta no se tocan. */
function tomarElGuardado() {
  const antes = estado.mapa!
  const mapa = mapaGuardado()
  const estorba = seOcultaria(salonDe(antes, estado.mesas, estado.aparte), mapa)
  enEspera = estorba && { ...estorba, porque: `El mapa cambió en otra ventana. Aquí se verá cuando quede libre ${nombreDeMesa(estorba.mesa!)}.` }
  if (!estorba && !mismoMapa(antes, mapa)) ponerMapa(antes, mapa)
}
if (estado.mapa && typeof window !== 'undefined') {
  // `null`: se borró todo lo de este sitio.
  window.addEventListener('storage', (e) => (e.key === CLAVE_DEL_MAPA || e.key === null) && tomarElGuardado())
  alCambiarSesion(() => enEspera && tomarElGuardado())
}

// ─── Reservas ───────────────────────────────────────────────────────────────

/** Guarda una mesa libre para alguien, a su hora. */
export function reservarMesa(n: number, r: Reserva, _fueraDeHorario?: boolean) {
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

/** Regresa a una lista lo que se le quitó entre `antes` y `despues`, y le quita lo que ganó. Lo de más tarde se queda. */
const comoAntes = <T,>(ahora: readonly T[], antes: readonly T[], despues: readonly T[]) => [...ahora.filter((x) => antes.includes(x) || !despues.includes(x)), ...antes.filter((x) => !despues.includes(x))]

/**
 * Deshacer lo que bajó una cuenta y le quitó su descuento: regresan los dos, con lo anotado en el reporte y en cocina.
 * `false`: después de eso la cuenta ya cambió, y no se toca.
 */
export function regresarCuenta(n: number, antes: Sesion, despues: Sesion) {
  if (bolsaPagada(estado, n) || (['comandas', 'descuentos', 'cobros'] as const).some((k) => estado[k]?.[n] !== despues[k]?.[n])) return false
  const eran = new Map(antes.cocina.flatMap((c) => c.piezas).map((p) => [p.id, p]))
  const cambiaron = new Set(despues.cocina.flatMap((c) => c.piezas).filter((p) => eran.has(p.id) && eran.get(p.id) !== p).map((p) => p.id))
  const cocina = estado.cocina.map((c) => (c.piezas.some((p) => cambiaron.has(p.id)) ? { ...c, piezas: c.piezas.map((p) => (cambiaron.has(p.id) ? eran.get(p.id)! : p)) } : c))
  const descuentos = { ...estado.descuentos, ...(antes.descuentos[n] && { [n]: antes.descuentos[n] }) }
  poner(conConsumo({ ...estado, comandas: { ...estado.comandas, [n]: lineasDe(antes, n) }, descuentos, cocina, cancelaciones: comoAntes(estado.cancelaciones, antes.cancelaciones, despues.cancelaciones), rebajas: comoAntes(estado.rebajas, antes.rebajas, despues.rebajas) }, n))
  return true
}

/** Deshacer «Sale»: la comanda vuelve a cocina tal como estaba, si sigue en el pase sin servir. */
export function restaurarComanda(antes: Comanda) {
  const ahora = estado.cocina.find((c) => c.id === antes.id)
  if (!ahora?.salio || ahora.servida) return false
  cambiarComanda(antes.id, () => antes)
  return true
}
