import { useSyncExternalStore } from 'react'

import { enCocina, type Comanda } from '~/data/cocina'
import { conIva } from '~/data/iva'
import { cuentaDe, idDeLinea, lineasDeCuenta, PEDIDOS, totalPedido, type Pedido } from '~/data/llevar'
import { resumenDe } from '~/data/menu'
import { enServicio } from '~/data/restaurante'
import { mesaDeMuestra } from '~/data/salon'

import { MOTOR } from './datos/encendido'
// Va antes que los comandos: ella es quien los arma, y si uno se lee primero los arma a medias.
import { cancelarLinea, cancelarTicket } from './sesion'
import { llevar } from './datos/comandos/llevar'
import { centavos, cobroAbierto, cobroPorSaberse, consumoDe, contarBolsas, estado, faltaDevolver, ivaDe, poner, porCancelar, useSesion, type Sesion } from './datos/estado'
import { conPin, pinEnMano } from './datos/gesto'
import * as vivos from './datos/llevar-vivos'
import { abrirBolsa } from './datos/ordenes-vivas'
import { cuentaCancelada } from './frecuentes-cobro'
import { ivaDelNegocio } from './venta-guardada'

// Los pedidos para llevar del día. Una bolsa es una cuenta sin mesa: se le toma la orden, se cocina y se cobra con las
// mismas pantallas, y aquí sólo vive lo suyo (a nombre de quién, para qué hora, si paga al recoger).

/** Lo que sólo existe con el motor. Se pregunta aquí mismo por `__MOTOR__`, para que al construir apagado se quede fuera (datos/encendido.ts). */
const motor: () => ReturnType<typeof llevar> & typeof vivos & { abrirBolsa: typeof abrirBolsa } =
  typeof __MOTOR__ !== 'undefined' && __MOTOR__
    ? () => ({ ...llevar(), ...vivos, abrirBolsa })
    : () => {
        throw new Error('Sólo con el motor')
      }

// Con el motor los trae el servidor: mientras no estén conectados, no se enseñan unos inventados.
let pedidos: readonly Pedido[] = MOTOR ? [] : [...PEDIDOS].sort((a, b) => a.para - b.para)
// El número de una bolsa entregada no se vuelve a dar ese día.
const elMayor = (ps: readonly Pedido[], de = 0) => ps.reduce((n, p) => (p.deAyer ? n : Math.max(n, p.numero)), de)
let ultimo = elMayor(pedidos)
export const numeroNuevo = () => ultimo + 1
const oyentes = new Set<() => void>()
/** Los pedidos como se tomaron, sin lo que les suma la sesión: guardarles lo calculado los dejaría sin cambiar. */
export function ponerPedidos(siguientes: readonly Pedido[], llegaron = true) {
  yaLlegaron = llegaron
  pedidos = [...siguientes].sort((a, b) => a.para - b.para)
  ultimo = elMayor(pedidos, ultimo)
  oyentes.forEach((o) => o())
}
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
/** Con el motor, `false` mientras no conteste: no se dice que no hay ninguno. */
let yaLlegaron = !MOTOR
export const useYaLlegaron = () => useSyncExternalStore(suscribir, () => yaLlegaron)
export const pedidoDe = (mesa: number) => pedidos.find((p) => cuentaDe(p) === mesa)
export const usePedidoDe = (mesa: number) => useSyncExternalStore(suscribir, () => pedidoDe(mesa))

const CON_QUE = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' } as const

/** Con qué se cobró aquí y en qué ticket. Si ese ticket se canceló, o en Ventas se devolvió todo lo que llevaba, la bolsa está devuelta; si fue sólo en una de sus dos cajas, dice lo que falta. */
function suPago(s: Sesion, n: number): Pick<Pedido, 'pagado' | 'devuelto' | 'porDevolver' | 'total' | 'propina' | 'folio'> | undefined {
  const suyos = s.pagos.filter((x) => x.mesa === n)
  const folio = suyos.at(-1)?.folio
  const partes = suyos.filter((x) => x.folio === folio)
  const valen = partes.filter((x) => !x.cancelado)
  const cuentan = valen.length ? valen : partes
  if (!folio || !cuentan.length) return undefined
  const suma = (de: 'total' | 'propina') => centavos(cuentan.reduce((t, x) => t + x[de], 0))
  const metodos = new Set(cuentan.map((x) => x.metodo))
  const regresado = centavos((s.devoluciones ?? []).reduce((t, d) => t + (d.folio === folio ? d.consumo : 0), 0))
  return { pagado: metodos.size > 1 ? 'Varias formas' : CON_QUE[cuentan[0].metodo], devuelto: !valen.length || (regresado > 0 && regresado >= suma('total')) || undefined, porDevolver: faltaDevolver(s, folio), total: suma('total'), propina: suma('propina'), folio }
}

/** Lo que ya dice la sesión de una bolsa: lo que se le agregó en Orden, lo que cocina terminó, lo que debe y si ya se cobró. */
function conSuCuenta(s: Sesion, p: Pedido): Pedido {
  const n = cuentaDe(p)
  const m = s.mesas.find((x) => x.n === n)
  if (!m) return { ...p, total: p.total ?? conIva(totalPedido(p), ivaDe(s, n)), lineas: p.lineas.map((l, i) => ({ ...l, id: idDeLinea(p, i) })) }
  const pago = m.estado === 'limpiar' ? suPago(s, n) : undefined
  const pagado = p.pagado ?? pago?.pagado
  const suyas = s.comandas[n] ?? []
  const enCurso = s.cocina.filter((c) => c.mesa === n && enCocina(c)).flatMap((c) => c.piezas)
  const cobrando = cobroPorSaberse(s, n)
  return { total: pagado ? conIva(totalPedido(p), ivaDe(s, n)) : consumoDe(s, n), parte: (!pagado && cobroAbierto(s, n) !== undefined) || undefined, tarjeta: cobrando && (cobrando.vuelta.fase === 'fallo' ? 'sinSaberse' : 'enCamino'), ...p, ...pago, pagado, lineas: suyas.map((l) => ({ id: l.id, sinMandar: (!l.enviada && !pagado) || undefined, platillo: l.platillo, cantidad: l.cantidad, opciones: l.opciones, unitario: l.unitario, detalle: resumenDe(l) || undefined, lista: !!l.enviada && !enCurso.some((x) => x.id === `${l.ronda}-${l.id}` && !x.hecha) })) }
}

// Con el motor ya llegan con su cuenta (datos/llevar-vivos.ts).
export const pedidosConSuCuenta = (s: Sesion): readonly Pedido[] => (MOTOR ? pedidos : pedidos.map((p) => conSuCuenta(s, p)))
export function usePedidos(): readonly Pedido[] {
  const s = useSesion()
  useSyncExternalStore(suscribir, () => pedidos)
  return pedidosConSuCuenta(s)
}

/** Entra una bolsa nueva. */
export const agregarPedido = (p: Pedido) => ponerPedidos([...pedidos, p])

/** Corrige sus datos. Si cambia la hora, la bolsa cambia de lugar en la repisa. */
export const corregirPedido = (id: string, cambio: Partial<Pick<Pedido, 'nombre' | 'telefono' | 'para'>>) => ponerPedidos(pedidos.map((p) => (p.id === id ? { ...p, ...cambio } : p)))

/**
 * Sale de la repisa (se entregó, o se quitó) y su cuenta se cierra con ella: lo que esperaba en el pase se da por entregado y
 * ya no hay nada que atender. Devuelve cómo deshacerlo.
 */
export function sacarPedido(id: string): () => void {
  const antes = pedidos
  const p = antes.find((x) => x.id === id)
  ponerPedidos(antes.filter((x) => x.id !== id))
  if (atendida === id) atendida = undefined
  if (!p) return () => ponerPedidos(antes)
  const n = cuentaDe(p)
  const suya = estado.mesas.find((m) => m.n === n)
  const { [n]: lineas, ...comandas } = estado.comandas
  const enElPase = new Map(estado.cocina.flatMap((c): [string, Comanda][] => (c.mesa === n && c.salio && !c.servida ? [[c.id, c]] : [])))
  const mesas = suya ? estado.mesas.filter((m) => m.n !== n) : estado.mesas
  const ahora = Date.now()
  poner({
    ...estado,
    mesas,
    mesa: estado.mesa === n ? ((mesas.find((m) => enServicio(m.estado)) ?? mesas[0])?.n ?? n) : estado.mesa,
    comandas,
    cocina: enElPase.size ? estado.cocina.map((c) => (enElPase.has(c.id) ? { ...c, servida: ahora } : c)) : estado.cocina,
  })
  return () => {
    ponerPedidos([...pedidos.filter((x) => x.id !== id), p])
    poner({
      ...estado,
      mesas: suya ? [...estado.mesas.filter((m) => m.n !== n), suya] : estado.mesas,
      comandas: lineas ? { ...estado.comandas, [n]: lineas } : estado.comandas,
      cocina: estado.cocina.map((c) => enElPase.get(c.id) ?? c),
    })
  }
}

/** Dónde está lo que falta por devolver de un ticket: todo en esta caja, algo en otra que sigue abierta, o ya dentro de un corte. */
export function dondeSeCobro(s: Sesion, folio: string): 'aqui' | 'otra' | 'corte' {
  const deAqui = porCancelar(s, folio)
  const fuera = s.pagos.filter((x) => x.folio === folio && !x.cancelado && !deAqui.includes(x))
  if (!fuera.length) return 'aqui'
  const turnos = Object.values(s.otras).map((c) => c.turno?.folio)
  return fuera.every((x) => turnos.includes(x.turno)) ? 'otra' : 'corte'
}

/** Nadie ha pagado nada de esa bolsa, ni hay una tarjeta en la terminal de la que no se sepa si pasó. */
export function nadaPagado(id: string): boolean {
  const p = pedidosConSuCuenta(estado).find((x) => x.id === id)
  return !!p && !p.pagado && !p.parte && !p.tarjeta
}

/** Se cancela entera. Sin cobrar: cada platillo se cancela con su motivo y la bolsa sale. Pagada: se devuelve, y la bolsa se queda hasta que alguien la quite. `false`: hay dinero suyo que no se pudo devolver. */
export function cancelarPedido(p: Pedido, datos: { motivo: string; quien: string; autorizo: string }): boolean {
  if (p.pagado) {
    // El dinero sale por donde sale el de cualquier ticket: así lo sabe el corte.
    // Completo o nada: lo que se cobró en otra caja se cancela allá primero.
    if (p.folio && (dondeSeCobro(estado, p.folio) !== 'aqui' || !cancelarTicket(p.folio, datos))) return false
    if (p.folio) cuentaCancelada(p.folio)
    ponerPedidos(pedidos.map((x) => (x.id === p.id ? { ...x, pagado: p.pagado, total: p.total, propina: p.propina, devuelto: true, lineas: p.lineas } : x)))
    return true
  }
  // Lo que ya dio no se queda sin bolsa: primero se cancela ese ticket. Y si su tarjeta va en la terminal, primero se sabe si pasó.
  if (!nadaPagado(p.id)) return false
  const n = cuentaDe(p)
  atender(p)
  for (const l of estado.comandas[n] ?? []) cancelarLinea(n, l.id, l.cantidad, datos)
  sacarPedido(p.id)
  return true
}

// ─── Con el motor ───────────────────────────────────────────────────────────
// Lo hace el servidor: se espera con `await`, y si no se pudo lanza lo mismo que cualquier acción (datos/gesto.ts).

/** El borrador que se está abriendo: qué bolsas había antes de su primer toque. Si se supo tarde que sí se abrió, el siguiente toque la encuentra. */
let abriendo: Readonly<{ gesto: string; antes: ReadonlySet<string>; iba: Pick<Pedido, 'nombre' | 'telefono'> }> | undefined
/** Abre la bolsa y la devuelve con el número que le dio el servidor. `gesto`: el de ese borrador (datos/comandos/llevar.ts). */
export async function abrirBolsaNueva(gesto: string, datos: Pick<Pedido, 'nombre' | 'telefono' | 'para' | 'pagaAhora'>): Promise<Pedido | undefined> {
  if (abriendo?.gesto !== gesto) abriendo = { gesto, antes: new Set(motor().lasQueHay().map((p) => p.id)), iba: datos }
  const { antes, iba } = abriendo
  await motor().abrir(gesto, datos)
  // Otro aparato pudo abrir una al mismo tiempo: la nuestra es la que quedó a ese nombre.
  const nuevas = motor().lasQueHay().filter((p) => !antes.has(p.id) && !p.lineas.length)
  const deEse = (de: typeof iba) => nuevas.filter((p) => p.nombre === de.nombre && (p.telefono ?? '') === (de.telefono ?? '')).at(-1)
  const suya = deEse(datos) ?? deEse(iba) ?? nuevas.at(-1)
  if (suya && datos.pagaAhora) motor().seCobraAhora(suya.id)
  return suya
}
export async function corregirBolsa(p: Pedido, datos: Pick<Pedido, 'nombre' | 'telefono' | 'para'>) {
  const cambio = { ...(datos.nombre !== p.nombre && { nombre: datos.nombre }), ...((datos.telefono ?? '') !== (p.telefono ?? '') && { telefono: datos.telefono ?? '' }), ...(datos.para !== p.para && { para: datos.para }) }
  if (Object.keys(cambio).length) await motor().cambiar(p, cambio)
}
/** Se la llevaron. Devuelve cómo quitarla de la repisa cuando termine su gesto. */
export async function entregarBolsa(p: Pedido): Promise<() => void> {
  const quitar = motor().despedir(p)
  try {
    await motor().entregar(p)
  } catch (e) {
    quitar()
    throw e
  }
  if (atendida === p.id) atendida = undefined
  return quitar
}
/**
 * Se cancela entera, sin haberse cobrado: primero lo que ya salió a cocina, uno por uno y con su motivo, y al final la bolsa. Si algo
 * se queda a la mitad, lo cancelado ya está cancelado y al repetir sigue con lo demás. `autoriza`: con el PIN de gerencia, si hace falta.
 * Devuelve cómo quitarla de la repisa cuando termine su gesto, o `null` si se cerró la hoja.
 */
export async function cancelarBolsa(p: Pedido, autoriza: (hacer: () => Promise<void>) => Promise<boolean>, motivo: string): Promise<(() => void) | null> {
  const quitar = motor().despedir(p)
  try {
    if (!(await autoriza(() => cancelarLoSuyo(p, motivo)))) return quitar(), null
  } catch (e) {
    quitar()
    throw e
  }
  if (atendida === p.id) atendida = undefined
  return quitar
}
function cancelarLoSuyo(p: Pedido, motivo: string): Promise<void> {
  const n = cuentaDe(p)
  const [primera, ...demas] = (estado.comandas[n] ?? []).filter((l) => l.enviada)
  if (!primera) return motor().descartar(p)
  // El mismo PIN sirve para todos: el primero ya lo comprobó.
  const pin = pinEnMano()
  const cancela = async (l: typeof primera) => {
    const hacer = () => cancelarLinea(n, l.id, l.cantidad, { motivo, quien: '', autorizo: '' })
    await (pin === undefined ? hacer() : conPin(pin, hacer))
  }
  return cancela(primera).then(async () => {
    for (const l of demas) await cancela(l)
    await motor().descartar(p)
  })
}

/** «Bolsa nueva» desde otra pantalla: Para llevar abre ya con la etiqueta por escribir. */
let porArmar = false
export const armarOtra = () => void (porArmar = true)
export const hayPorArmar = () => {
  const si = porArmar
  porArmar = false
  return si
}

/** De regreso de Orden o de Cobrar, al frente sigue la que se atendía. */
let atendida: string | undefined
export const recienAtendida = () => atendida
/** La que se va a ver al abrir Para llevar. */
export const traerAlFrente = (id: string) => void (atendida = id)

/** La pone como la cuenta que se atiende: Orden y Cobrar la abren igual que a una mesa. */
export function atender(p: Pedido) {
  atendida = p.id
  const n = cuentaDe(p)
  if (MOTOR) return motor().abrirBolsa(n)
  if (estado.mesas.some((m) => m.n === n)) return poner({ ...estado, mesa: n })
  const nueva = p.lineas.length === 0
  poner({ ...estado, mesa: n, mesas: [...estado.mesas, { ...mesaDeMuestra(nueva ? 'sentada' : p.pagado ? 'limpiar' : 'comiendo', n), comensales: 1, consumo: 0 }], comandas: { ...estado.comandas, [n]: lineasDeCuenta(p) }, ivas: { ...estado.ivas, [n]: ivaDelNegocio() } })
}

// Con la última caja, tampoco se quedan sin cobrar las que nadie ha abierto.
contarBolsas((s) => pedidosConSuCuenta(s).flatMap((p) => (p.pagado || !p.lineas.length || s.mesas.some((m) => m.n === cuentaDe(p)) ? [] : [cuentaDe(p)])))
