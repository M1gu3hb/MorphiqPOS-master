import { Invoice01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState } from 'react'

import { METODOS, type Metodo } from '~/data/caja'
import { otroDia } from '~/data/cajas'
import { desgloseDe, SIN_IVA } from '~/data/iva'
import { fechaDePapel, horaDelTurno, mxn } from '~/data/restaurante'
import { consumoDeVenta, devueltoDe, formasDe, porDondeSale, propinaDeVenta, propinaQueQueda, todoLoQueQueda, totalDeVenta, valeDevolver, type Venta } from '~/data/tickets'
import { cifrasDelTurno, corregirPago, nombreDeMesa, propinaDada, useSesion } from '~/site/sesion'
import { nombreDeCaja } from '~/site/cajas'
import { deshacer, devolver } from '~/site/devolucion'
import { personaActual } from '~/site/persona'
import { pagoDe, turnoCerrado } from '~/site/tickets'
import { pedirAutorizacion, quienFirma } from '~/ui/autorizar'
import { avisar } from '~/ui/aviso'
import type { DatosTicket } from '~/ui/papeles'

import { ventasDelMotor } from './tickets-motor'
import { convertir } from './tickets-paso'

// Lo que se puede hacer con una venta desde su ticket: devolver una parte o toda, y corregir cómo se pagó.

export const MOTIVOS_DEVOLVER = ['Salió mal de cocina', 'No lo pidieron', 'Se cobró dos veces', 'No quedó contento'] as const
/** Quien cobró corrige lo suyo sin PIN durante estos minutos. */
const RECIENTE = 10
const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3))
const centavos = (n: number) => Math.round(n * 100) / 100

/** «Ayer», o qué día fue. Vacío si es de hoy. */
export const diaDeVenta = (v: Venta) => (v.fecha ? otroDia(v.fecha, new Date()).corto : v.dia === 'ayer' ? 'Ayer' : '')
export const lugarDeVenta = (v: Venta) => v.lugar ?? (v.dia === 'hoy' && !v.folio ? nombreDeMesa(v.mesa) : `Mesa ${v.mesa}`)

/** El día en que se cobró, como va en el papel. */
function fechaDe(v: Venta) {
  const hoy = fechaDePapel()
  if (!v.hora) return hoy
  const [d, m, a] = hoy.slice(0, 10).split('/').map(Number)
  const [suyo, mes, dd] = v.fecha?.split('-').map(Number) ?? []
  const dia = suyo ? new Date(suyo, mes! - 1, dd!) : new Date(a!, m! - 1, d! - (v.dia === 'ayer' ? 1 : 0))
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(dia.getDate())}/${dos(dia.getMonth() + 1)}/${dia.getFullYear()} ${v.hora}`
}

/** El ticket de una venta con los datos del papel de siempre. */
export function papelDe(v: Venta): DatosTicket {
  const consumo = consumoDeVenta(v)
  const propina = propinaDeVenta(v)
  const partes = v.pagos.length > 1 ? `${v.pagos.length} partes` : undefined
  return {
    folio: v.folio || '—',
    mesa: v.mesa,
    lugar: v.lugar,
    mesero: v.mesero,
    cliente: v.cliente,
    fecha: fechaDe(v),
    lineas: v.renglones.map((r) => ({ cant: r.cant, nombre: r.nombre, total: r.total, extras: r.extras })),
    ...(v.impuestos === undefined ? desgloseDe(consumo, v.iva ?? SIN_IVA) : { subtotal: centavos(consumo - v.impuestos), iva: v.impuestos, ivaPuntos: v.iva?.puntosBase }),
    propina,
    propinaPct: consumo ? propina / consumo : 0,
    total: totalDeVenta(v),
    ...(v.anticipo && { anticipo: v.anticipo }),
    ...(v.descuento && { descuento: { nombre: v.descuento.nombre, monto: v.descuento.monto } }),
    ...(v.estado !== 'abierta' && v.pagos.length > 0 && { pago: { metodo: formasDe(v).at(-1)!, partes } }),
  } as DatosTicket
}

/** La venta abierta va en la dirección: se puede compartir, y «atrás» en el teléfono vuelve a la lista. */
export function useAbierta(telefono: boolean, llega?: string): [string | null, (id: string | null) => void] {
  const lee = () => new URLSearchParams(location.search).get('venta')
  const [id, setId] = useState(() => llega ?? lee())
  /** Dónde iba la lista al abrir un ticket: al volver, ahí sigue. */
  const iba = useRef(0)
  const pasar = (nuevo: string | null, yaSeVio = false) => {
    const cual = nuevo ?? id
    if (!telefono || !cual || yaSeVio || Boolean(nuevo) === Boolean(id)) return setId(nuevo)
    if (nuevo) iba.current = scrollY
    convertir(cual, Boolean(nuevo), () => setId(nuevo), nuevo ? 0 : iba.current)
  }
  useEffect(() => {
    // En el iPhone, el dedo que regresa ya trae su propia animación.
    const vuelve = (e: PopStateEvent) => pasar(lee(), e.hasUAVisualTransition)
    addEventListener('popstate', vuelve)
    return () => removeEventListener('popstate', vuelve)
  })
  const abrir = (nuevo: string | null) => {
    const u = new URL(location.href)
    if (nuevo) u.searchParams.set('venta', nuevo)
    else u.searchParams.delete('venta')
    history[telefono && nuevo ? 'pushState' : 'replaceState'](history.state, '', u)
    pasar(nuevo)
  }
  return [id, abrir]
}

export type Piezas = Readonly<Record<string, number>>
export type Hecho = { que: string; deshacer: () => void }

function useDevolverAqui(v: Venta, alTerminar: (h: Hecho | null) => void) {
  const s = useSesion()
  const [piezas, setPiezas] = useState<Piezas>({})
  const [conPropina, setConPropina] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)
  const [pidiendo, setPidiendo] = useState(false)
  const todo = todoLoQueQueda(v)
  const esTodo = Object.entries(todo).every(([id, n]) => piezas[id] === n)
  const consumo = valeDevolver(v, piezas)
  const propina = conPropina ? propinaQueQueda(v) : 0
  const monto = centavos(consumo + propina)
  const por = useMemo(() => porDondeSale(v, monto), [v, monto])
  /** Lo que se pagó con su anticipo: no sale de aquí. */
  const delAnticipo = centavos(monto - por.reduce((t, p) => t + p.monto, 0))
  const efectivo = por.find((p) => p.metodo === 'efectivo')?.monto ?? 0
  const enCaja = cifrasDelTurno(s).debeHaber
  /** El equipo ya tiene esa propina: si se regresa, la pone el negocio. */
  const yaDada = propina > 0 && propinaDada(s, v) !== undefined
  /** Por qué no se puede todavía, con las palabras de la caja. */
  const no: Devolviendo['no'] = efectivo > 0 && !s.turno ? 'cerrada' : efectivo > 0 && enCaja < efectivo ? 'falta' : null

  const mover = (id: string, cuantas: number) => {
    const n = Math.max(0, Math.min(todo[id] ?? 0, (piezas[id] ?? 0) + cuantas))
    const { [id]: _, ...resto } = piezas
    const quedan = n ? { ...resto, [id]: n } : resto
    setPiezas(quedan)
    // Sin nada separado se empieza de nuevo: la propina vuelve a quedarse con quien atendió.
    if (!Object.keys(quedan).length) setConPropina(false)
  }
  /** Empieza de nuevo: nada separado, sin motivo. */
  const vaciar = () => {
    setPiezas({})
    setConPropina(false)
    setMotivo(null)
  }
  const ponerTodo = () => {
    setPiezas(todo)
    setConPropina(propinaQueQueda(v) > 0)
  }
  const confirmar = async () => {
    if (!monto || !motivo || no || pidiendo) return
    setPidiendo(true)
    const quien = await pedirAutorizacion({ que: `Devolver ${mxn(monto)} · ${v.folio}` })
    setPidiendo(false)
    if (!quien) return
    const d: Parameters<typeof devolver>[0] = { folio: v.folio, piezas, consumo, propina, por, ...(efectivo > 0 && { caja: nombreDeCaja(s.aqui) }), motivo, quien: quienFirma(), autorizo: quien.corto }
    const id = devolver(d, v)
    if (id === null) return
    alTerminar({ que: delAnticipo > 0 ? `Se devolvieron ${mxn(monto)}: ${mxn(delAnticipo)} eran de su anticipo y los resuelve gerencia.` : `Se devolvieron ${mxn(monto)}.`, deshacer: () => void (deshacer(id, v) || avisar({ titulo: 'Ya no se puede deshacer', detalle: 'Su turno ya hizo el corte.', tono: 'alerta', icono: Invoice01Icon })) })
  }
  return { piezas, mover, vaciar, ponerTodo, esTodo, consumo, propina, hayPropina: propinaQueQueda(v), conPropina, setConPropina, yaDada, monto, por, delAnticipo, no, enCaja, caja: s.aqui ? nombreDeCaja(s.aqui) : undefined, motivo, setMotivo, confirmar, pidiendo }
}
/** Lo que se está separando para devolverse. `enCaja`: con el motor sólo se sabe si alcanza, salvo en una `partida`. */
export type Devolviendo = {
  piezas: Piezas
  mover: (id: string, cuantas: number) => void
  vaciar: () => void
  ponerTodo: () => void
  esTodo: boolean
  consumo: number
  propina: number
  /** La que queda por regresar, se escoja o no. */
  hayPropina: number
  conPropina: boolean
  setConPropina: (si: boolean) => void
  yaDada: boolean
  /** En cuál corte sale lo que no es efectivo, si no es el de este aparato. */
  corte?: string
  monto: number
  /** `caja`: de cuál cajón, si sale efectivo de varios. Sólo con el motor. */
  por: readonly { metodo: Metodo; monto: number; caja?: string }[]
  delAnticipo: number
  /** `partida`: una de las cajas donde se pagó es de otro día, y sin ella no alcanza. Sólo con el motor. */
  no: 'cerrada' | 'falta' | 'partida' | null
  enCaja?: number
  caja: string | undefined
  motivo: string | null
  setMotivo: (motivo: string | null) => void
  /** De lo separado, lo que salió del almacén: si se puede volver a vender. Con lo último, también lo invitado. `si` nulo: falta contestar. Sólo con el motor. */
  preguntas?: readonly { id: string; piezas: number; si: boolean | null }[]
  contestar?: (id: string, si: boolean) => void
  confirmar: () => Promise<void>
  pidiendo: boolean
}
/** Ya se dijo todo lo que hace falta para pedirla. */
export const listaParaPedir = (d: Devolviendo, enLinea: boolean) => d.monto > 0 && d.motivo !== null && !d.no && enLinea && !d.preguntas?.some((p) => p.si === null)
export const useDevolver: (v: Venta, alTerminar: (h: Hecho | null) => void) => Devolviendo = ventasDelMotor ? ventasDelMotor.useDevolver : useDevolverAqui

function useCorregirAqui(v: Venta, alTerminar: (h: Hecho | null) => void) {
  const s = useSesion()
  const pago = pagoDe(v, s)
  if (!pago) return turnoCerrado(v, s) ? 'Su turno ya hizo el corte: el pago ya no se cambia aquí.' : null
  /** La propina que ya se entregó puede subir, no bajar: habría que quitársela a alguien. */
  const minima = propinaDada(s, { ...v, turno: pago.turno }) ? pago.propina : 0
  const nada = (titulo: string) => avisar({ titulo, detalle: 'Su turno ya hizo el corte, o esa propina ya se entregó.', tono: 'alerta', icono: Invoice01Icon })
  const corregir = async (cambio: { metodo: Metodo; propina: number }) => {
    if (cambio.metodo === pago.metodo && cambio.propina === pago.propina) return
    const mio = pago.turno === s.turno?.folio && v.dia === 'hoy' && s.turno?.quien === personaActual()?.nombre && minutos(horaDelTurno()) - minutos(pago.hora) <= RECIENTE
    if (!mio && !(await pedirAutorizacion({ que: `Corregir el pago · ${v.folio}` }))) return
    if (!corregirPago(pago, cambio, v)) return nada('No se cambió el pago')
    const que = cambio.metodo !== pago.metodo ? `Quedó como ${METODOS[cambio.metodo].nombre.toLowerCase()}.` : `Quedó con ${mxn(cambio.propina)} de propina.`
    alTerminar({ que, deshacer: () => void (corregirPago(pago, { metodo: pago.metodo, propina: pago.propina }, v) || nada('Ya no se puede deshacer')) })
  }
  return { pago, minima, corregir }
}
/** `entre`: se pagó con varios, y primero se dice cuál; mientras, no hay `pago`. Sólo con el motor. */
export type Corrigiendo = {
  entre?: { opciones: readonly string[]; valor: string | null; escoger: (cual: string | null) => void }
  pago?: { metodo: Metodo; propina: number }
  minima: number
  corregir: (cambio: { metodo: Metodo; propina: number }) => Promise<unknown>
}
/** Corregir cómo se anotó el pago. Un texto dice por qué ya no se puede; `null`: no hay pago que corregir. */
export const useCorregir: (v: Venta, alTerminar: (h: Hecho | null) => void) => string | null | Corrigiendo = ventasDelMotor ? ventasDelMotor.useCorregir : useCorregirAqui

export const quedaCobrado = (v: Venta) => centavos(totalDeVenta(v) - devueltoDe(v))

