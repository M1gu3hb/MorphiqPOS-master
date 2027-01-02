import type { PagoPorDevolver, VentaDeLaLista, VentaEntera } from '@morphiqpos/contracts'
import { useEffect, useMemo, useState } from 'react'

import { METODOS, type Metodo } from '~/data/caja'
import { diaDe } from '~/data/cajas'
import { mxn } from '~/data/restaurante'
import { buscarVentas, type Hallada, type Venta } from '~/data/tickets'
import { FalloMotor } from '~/site/datos/motor'
import { consultar, ESTADOS, hayMas, mirar, ticketsVivos, traerMas, traerVenta, traerVentas, useTicketsVivos, type TicketsVivos } from '~/site/datos/tickets-vivos'
import { horaEnCorto } from '~/site/datos/traducir-corte'
import { hoyDeTrabajo } from '~/site/datos/traducir-reporte'
import { cuentasDeDevolver, deCualSeHabla, enCualCorte, porQueNoSale, traducirDeLista, traducirDia, traducirHallada, traducirHistoria, traducirVenta, type PorDevolver } from '~/site/datos/traducir-ventas'
import { abrirVenta, corregir, deshacer, devolver, yaSeRegreso } from '~/site/datos/ventas-del-motor'
import { conGerencia } from '~/site/gerencia'
import { personaActual } from '~/site/persona'
import { gestos, useGesto } from '~/site/sesion'
import { useSiPaso, yaSeDijo } from '~/ui/en-duda'

import type { Corrigiendo, Devolviendo, Hecho, Piezas } from './tickets-estado'
import type { DelDia, ElTicket, Filtro, Lista } from './tickets-lista'

// VENTAS CON EL MOTOR: qué sale en la tira, el ticket que se está viendo y lo que se le puede hacer, con lo que contestó el servidor.
// Cuánto vale cada pieza, de cuál caja sale y hasta cuándo se deshace lo dice él; aquí sólo se enseña antes de pedirlo.

/** Lo que se pregunta solo: si no llega, la pantalla se queda con lo que tenía y el vigía lo vuelve a pedir. */
const callado = (p: Promise<unknown>) =>
  void p.catch((e: unknown) => {
    if (!(e instanceof FalloMotor)) throw e
  })
const centavos = (pesos: number) => Math.round(pesos * 100)
const suma = (ns: readonly number[]) => ns.reduce((t, n) => t + n, 0)
const esDeGerencia = () => personaActual()?.rol === 'duena'
/** Como `conGerencia`. Si se cierra la hoja del PIN, el «no» ya se leyó ahí. */
async function conPermiso(accion: string, sobre: string, que: string, libre: boolean, hacer: () => unknown) {
  const paso = await conGerencia({ que }, libre, hacer)
  if (!paso) gestos.olvidarElNo(accion, sobre)
  return paso
}

// ─── La lista ───────────────────────────────────────────────────────────────

/** Entre una tecla y otra no se le pregunta al servidor. */
const ESCRIBIENDO = 250
/** Lo que cabe en su búsqueda. */
const LARGO = 80
const NADA: DelDia = { ventas: 0, venta: 0, propina: 0, deOtroDia: 0 }

/** De qué día fue, si no es de hoy ni de ayer. */
function deQueDia({ cuando, estado }: Pick<VentaDeLaLista, 'cuando' | 'estado'>): Pick<Venta, 'dia' | 'fecha'> {
  const hoy = hoyDeTrabajo()
  const suyo = estado === 'abierta' ? hoy : hoyDeTrabajo(new Date(cuando))
  if (suyo === hoy) return { dia: 'hoy' }
  const [a, m, d] = hoy.split('-').map(Number)
  return { dia: 'ayer', ...(suyo !== diaDe(new Date(a!, m! - 1, d! - 1)) && { fecha: suyo }) }
}

/** Lo que contestó el servidor. De los que se piden por separado (devueltas: una parte o completas), lo más nuevo arriba. */
function halladasDe({ hallado, consulta }: TicketsVivos): Hallada[] {
  const todas = (hallado ?? []).flatMap((t) => t.paginas.flatMap((p) => p.ventas))
  const enOrden = consulta.filtro === 'devueltas' ? [...todas].sort((a, b) => (a.cuando < b.cuando ? 1 : -1)) : todas
  return enOrden.map((v) => traducirHallada(v, deQueDia(v)))
}

function useLista(escrito: string, filtro: Filtro): Lista {
  const t = useTicketsVivos()
  const texto = escrito.slice(0, LARGO)
  useEffect(() => {
    const espera = setTimeout(() => callado(consultar({ filtro, busca: texto })), texto ? ESCRIBIENDO : 0)
    return () => clearTimeout(espera)
  }, [texto, filtro])
  const { dias, enteras } = t
  const todas = useMemo(() => [...new Map(dias.flatMap((d, i) => d.paginas.flatMap((p) => p.ventas.map((v) => [v.cuentaId, traducirDeLista(v, { dia: i ? 'ayer' : 'hoy' })] as const)))).values()], [dias])
  const contesto = t.hallado !== null && t.consulta.filtro === filtro && t.consulta.busca === texto
  const halladas = useMemo((): Hallada[] => {
    if (contesto) return halladasDe(t)
    // Mientras contesta, lo que ya se tiene.
    const suyas = todas.filter((v) => ESTADOS[filtro].includes(v.estado) || (texto && filtro === 'todas'))
    return texto ? buscarVentas(suyas, texto) : suyas.map((venta) => ({ venta, por: [] }))
  }, [contesto, t.hallado, todas, texto, filtro])
  const enteros = useMemo(() => new Map([...enteras].map(([id, e]) => [id, traducirVenta(e, deQueDia(e.venta))])), [enteras])
  const suman = dias.map((d) => d.paginas[0]!.suman)
  const deLaBusqueda = contesto ? t.hallado![0]?.paginas[0]?.suman.porEstado : undefined
  const una: Lista['una'] = (id) => (id === null ? undefined : (enteros.get(id) ?? todas.find((v) => v.id === id) ?? halladas.find((h) => h.venta.id === id)?.venta))
  return {
    halladas,
    cuantas: (f) => suma(suman.flatMap(({ porEstado }) => ESTADOS[f].map((e) => porEstado[e]))),
    enTodas: texto && filtro !== 'todas' && !halladas.length && deLaBusqueda ? suma(Object.values(deLaBusqueda)) : 0,
    dias: { hoy: suman[0] ? traducirDia({ suman: suman[0] }, true) : NADA, ayer: suman[1] ? traducirDia({ suman: suman[1] }, false) : NADA },
    una,
    vieneEnCamino: (id) => id !== null && !t.sinTicket.has(id) && !una(id),
    lugar: ({ id }) => {
      const i = todas.findIndex((v) => v.id === id)
      return i >= 0 ? i : todas.length + halladas.findIndex((h) => h.venta.id === id)
    },
    esNueva: (id) => t.nuevas.has(id),
    hayMas: hayMas(t),
    vuelta: suma([...dias, ...(t.hallado ?? [])].map((d) => d.paginas.length)),
    pedirMas: () => callado(traerMas()),
    ...(dias.length === 0 && { espera: t.porque !== undefined ? { dice: t.porque || 'No se pudieron ver las ventas.', reintentar: () => callado(traerVentas()) } : { dice: 'Trayendo las ventas…' } }),
    ...(dias.length > 0 && !contesto && !halladas.length && (texto || filtro !== 'todas') && { espera: { dice: 'Buscando…' } }),
  }
}

// ─── El ticket que se ve ────────────────────────────────────────────────────

/** Pide el ticket entero al abrirlo, y otra vez en cada vuelta mientras siga a la vista. */
function useVer(id: string | null) {
  useEffect(() => {
    mirar(id)
    if (id !== null) callado(traerVenta(id))
    return () => mirar(null)
  }, [id])
}

/** Lo que el servidor dice que se le puede hacer, y lo que le ha pasado. */
function useTicket(v: Venta): ElTicket {
  const { enteras, sinTicket } = useTicketsVivos()
  const e = enteras.get(v.id)
  const ultima = e && [...e.historia].reverse().find((p) => p.deshacer !== null)
  const operacionId = ultima?.operacionId ?? null
  const sin = sinTicket.get(v.id)
  const dudaAbrir = useGesto('abrirVenta', v.id)
  const dudaDevolver = useGesto('devolverVenta', v.id)
  const dudaPago = useGesto('corregirPago', v.id)
  const dudaDeshacer = useGesto('deshacerDevolucion', operacionId ?? '')
  const sePuede = ultima?.deshacer && 'sinPinHasta' in ultima.deshacer ? ultima.deshacer : null
  const hecho: Hecho | null =
    e && operacionId !== null && sePuede
      ? {
          que: `Se devolvieron ${mxn((ultima!.centavos ?? 0) / 100)}.`,
          deshacer: () => void conPermiso('deshacerDevolucion', operacionId, `Deshacer la devolución · ${v.folio}`, esDeGerencia() || Date.now() < Date.parse(sePuede.sinPinHasta), () => deshacer(operacionId, v.folio)).catch(yaSeDijo),
        }
      : null
  const pasos = e ? traducirHistoria(e) : []
  const falta = pasos.find((p) => p.falta)?.falta
  const dudaTerminal = useGesto('terminalRegresada', falta ?? '')
  // Al pasar a otra venta, el «no se pudo» de ésta ya se leyó.
  useEffect(
    () => () => {
      gestos.olvidarElNo('abrirVenta', v.id)
      gestos.olvidarElNo('corregirPago', v.id)
      if (operacionId) gestos.olvidarElNo('deshacerDevolucion', operacionId)
      if (falta) gestos.olvidarElNo('terminalRegresada', falta)
    },
    [v.id, operacionId, falta],
  )
  return {
    llego: e !== undefined,
    porque: sin && (sin.porque || 'No se pudo ver el ticket entero.'),
    ...(sin?.porAbrir ? { boton: 'Ver cuánto fue', reintentar: () => void abrirVenta(v.id, v.folio).catch(yaSeDijo) } : { reintentar: () => callado(traerVenta(v.id)) }),
    seDevuelve: e ? (e.seDevuelve === true || v.estado === 'devuelta' ? v.estado !== 'devuelta' : e.seDevuelve.no) : v.estado !== 'devuelta',
    pasos,
    hecho,
    dudas: [
      { gesto: dudaAbrir, que: 'No sabemos si se abrió.' },
      // Lo que no se pudo devolver se lee en su papel.
      { gesto: dudaDevolver?.fase === 'nose' ? dudaDevolver : undefined, que: 'No sabemos si se devolvió.' },
      { gesto: dudaPago, que: 'No sabemos si se corrigió el pago.' },
      { gesto: dudaDeshacer, que: 'No sabemos si se deshizo la devolución.' },
      { gesto: dudaTerminal, que: 'No sabemos si quedó dicho que ya se regresó.' },
    ],
    regresada: (id) => void yaSeRegreso(id).catch(yaSeDijo),
  }
}

// ─── Devolver ───────────────────────────────────────────────────────────────

const VACIA: PorDevolver = { porDevolver: [], regresaPor: [], cajas: [], cuenta: { renglones: [] } }

function useDevolver(v: Venta, alTerminar: (h: Hecho | null) => void): Devolviendo {
  const e = useTicketsVivos().enteras.get(v.id)
  const [separadas, setPiezas] = useState<Piezas>({})
  const [conPropina, setConPropina] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)
  const [seVenden, setSeVenden] = useState<Readonly<Record<string, boolean>>>({})
  const [pidiendo, setPidiendo] = useState(false)
  useSiPaso(useGesto('devolverVenta', v.id), () => alTerminar(null))
  const cuentas = cuentasDeDevolver(v, e ?? VACIA, separadas, conPropina)
  const { caja, todo, piezas, esTodo, pideTodo, consumo, propina, propinaQueda, partida, salen, por, yaDada } = cuentas
  const no = porQueNoSale(cuentas)
  const preguntas = cuentas.preguntan.map((p) => ({ ...p, si: seVenden[p.id] ?? null }))

  /** Se cambia lo que se iba a pedir: el «no» de antes ya no es de esto. */
  const callar = () => gestos.olvidarElNo('devolverVenta', v.id)
  const mover = (id: string, cuantas: number) => {
    callar()
    const n = Math.max(0, Math.min(todo[id] ?? 0, (piezas[id] ?? 0) + cuantas))
    const { [id]: _, ...resto } = piezas
    const quedan = n ? { ...resto, [id]: n } : resto
    setPiezas(quedan)
    // Lo que vuelve al ticket se lleva su respuesta, y la de lo invitado, que sólo va con lo último: si toca otra vez, se pregunta otra vez.
    if (cuantas < 0) setSeVenden((antes) => Object.fromEntries(Object.entries(antes).filter(([suyo]) => quedan[suyo])))
    // Sin nada separado se empieza de nuevo: la propina vuelve a quedarse con quien atendió.
    if (!Object.keys(quedan).length) setConPropina(false)
  }
  const monto = consumo + propina
  const confirmar = async () => {
    if (!e || !monto || !motivo || no || pidiendo || preguntas.some((p) => p.si === null)) return
    setPidiendo(true)
    try {
      const pide = { todo: pideTodo, piezas, propina: propina / 100, cajaId: caja?.id ?? null, por, motivo, seVenden: preguntas.map(({ id, si }) => ({ renglonId: id, si: si === true })) }
      if (await conPermiso('devolverVenta', v.id, `Devolver ${mxn(monto / 100)} · ${v.folio}`, esDeGerencia(), () => devolver(e, pide))) return alTerminar(null)
    } catch (x) {
      yaSeDijo(x)
    } finally {
      setPidiendo(false)
    }
    // No se hizo: quizá alguien más ya le movió algo.
    callado(traerVenta(v.id))
  }
  return {
    piezas,
    mover,
    vaciar: () => {
      callar()
      setPiezas({})
      setConPropina(false)
      setMotivo(null)
      setSeVenden({})
    },
    ponerTodo: () => {
      callar()
      setPiezas(todo)
      setConPropina(propinaQueda > 0)
    },
    esTodo,
    consumo: consumo / 100,
    propina: propina / 100,
    hayPropina: propinaQueda / 100,
    conPropina,
    setConPropina,
    yaDada,
    corte: enCualCorte(cuentas),
    monto: monto / 100,
    por: salen.flatMap(({ metodo, centavos: n, caja: cajon }) => (metodo === 'anticipo' ? [] : [{ metodo, monto: n / 100, caja: cajon }])),
    delAnticipo: (salen.find((x) => x.metodo === 'anticipo')?.centavos ?? 0) / 100,
    no,
    ...(partida !== null && { enCaja: partida / 100 }),
    caja: deCualSeHabla(cuentas),
    motivo,
    setMotivo,
    preguntas,
    contestar: (id, si) => {
      callar()
      setSeVenden((antes) => ({ ...antes, [id]: si }))
    },
    confirmar,
    pidiendo,
  }
}

// ─── Corregir cómo se pagó ──────────────────────────────────────────────────

/** Con los que se cobró. El anticipo no: lo resuelve gerencia. */
const losPagosDe = (e: VentaEntera) => (e.venta.estado === 'cobrada' ? e.regresaPor.flatMap((p) => (p.metodo === 'anticipo' ? [] : [{ ...p, metodo: p.metodo }])) : [])
/** Cómo se distingue cada uno: cuánto y con qué; si dos se leen igual, de qué parte fue o a qué hora; y si ni así, cuál de ellos. */
export function comoSeLlaman(suyos: readonly PagoPorDevolver[], { pagos }: VentaEntera['cuenta']): string[] {
  const seRepite = (n: string, i: number, todos: readonly string[]) => todos.some((x, j) => j !== i && x === n)
  const cortos = suyos.map((p) => `${mxn((p.quedaCentavos + p.propinaQuedaCentavos) / 100)} ${p.metodo === 'anticipo' ? 'anticipo' : METODOS[p.metodo].nombre.toLowerCase()}`)
  const largos = cortos.map((n, i) => {
    const suyo = pagos.find((p) => p.id === suyos[i]!.pagoId)
    return suyo && seRepite(n, i, cortos) ? `${n}, ${suyo.parte === null ? horaEnCorto(suyo.cobradoEn) : `parte ${suyo.parte}`}` : n
  })
  return largos.map((n, i) => (seRepite(n, i, largos) ? `${n} (${largos.slice(0, i + 1).filter((x) => x === n).length})` : n))
}

function useCorregir(v: Venta, alTerminar: (h: Hecho | null) => void): string | null | Corrigiendo {
  const { enteras } = useTicketsVivos()
  const [escogido, setEscogido] = useState<string | null>(null)
  const e = enteras.get(v.id)
  const suyos = e ? losPagosDe(e) : []
  if (!e || !suyos.length) return null
  const seCorrigen = suyos.filter((p) => p.seCorrige !== 'no')
  if (!seCorrigen.length) return e.seCorrige === true ? null : e.seCorrige.no
  const pago = suyos.length === 1 ? suyos[0] : seCorrigen.find((p) => p.pagoId === escogido)
  const nombres = comoSeLlaman(suyos, e.cuenta)
  const nombreDe = (id: string | undefined) => nombres[suyos.findIndex((p) => p.pagoId === id)]
  const pide = async (pagoId: string, cambio: { metodo: Metodo; propina: number }, como: VentaEntera) => {
    const suyo = losPagosDe(como).find((p) => p.pagoId === pagoId)
    if (!suyo || (cambio.metodo === suyo.metodo && centavos(cambio.propina) === suyo.propinaQuedaCentavos)) return false
    return await conPermiso('corregirPago', v.id, `Corregir el pago · ${v.folio}`, suyo.seCorrige === 'toque' || esDeGerencia(), () => corregir(como, pagoId, cambio))
  }
  return {
    ...(suyos.length > 1 && {
      entre: { opciones: seCorrigen.map((p) => nombreDe(p.pagoId)!), valor: nombreDe(pago?.pagoId) ?? null, escoger: (cual) => setEscogido(seCorrigen.find((p) => nombreDe(p.pagoId) === cual)?.pagoId ?? null) },
    }),
    ...(pago && { pago: { metodo: pago.metodo, propina: pago.propinaQuedaCentavos / 100 } }),
    minima: (pago?.propinaYaEntregadaCentavos ?? 0) / 100,
    corregir: async (cambio) => {
      if (!pago) return
      const { pagoId } = pago
      const antes = { metodo: pago.metodo, propina: pago.propinaQuedaCentavos / 100 }
      if (!(await pide(pagoId, cambio, e).catch(yaSeDijo))) return callado(traerVenta(v.id))
      const cual = suyos.length > 1 ? `El de ${mxn((pago.quedaCentavos + pago.propinaQuedaCentavos) / 100)} quedó` : 'Quedó'
      alTerminar({
        que: cambio.metodo !== antes.metodo ? `${cual} como ${METODOS[cambio.metodo].nombre.toLowerCase()}.` : `${cual} con ${mxn(cambio.propina)} de propina.`,
        // Desde como esté ahora: su versión ya es otra.
        deshacer: () => void pide(pagoId, antes, ticketsVivos().enteras.get(v.id)!).catch(yaSeDijo),
      })
    },
  }
}

/** Junto y en un solo lugar, como `delMotor` (site/datos/caja-del-motor.ts): sin el motor es `null` y nada de esto queda en el armado. */
export const ventasDelMotor = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? { useCorregir, useDevolver, useLista, useTicket, useVer } : null
