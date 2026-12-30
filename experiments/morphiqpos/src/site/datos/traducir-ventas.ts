import type { FormaCobrada, PagoPorDevolver, PasoDeLaVenta, RenglonEnPantalla, VentaDeLaLista, VentaEnLista, VentaEntera, VentasEnPantalla } from '@morphiqpos/contracts'

import { METODOS, type Metodo } from '~/data/caja'
import { cuentaDe } from '~/data/llevar'
import { cartaViva, pesoEnTexto } from '~/data/menu'
import { deCorto } from '~/data/personal'
import { mxn } from '~/data/restaurante'
import { valeDevolver, type Coincide, type Devolucion, type Hallada, type PagoDeVenta, type Venta } from '~/data/tickets'

import { enCentavos, enPesos } from './traducir'
import { horaEnCorto } from './traducir-corte'
import { descuentoDe, sigueEnLaCuenta } from './traducir-orden'

// LAS VENTAS DEL MOTOR, COMO LAS CONOCE LA PANTALLA. La lista trae lo justo para reconocer cada una; el ticket entero llega aparte. Lo
// que vale, su IVA, lo devuelto y lo que queda son los que escribió el servidor: aquí no se vuelven a sumar.
// A quien le falta contar a ciegas su caja no le llega cuánto fue cada una: va marcada (`sinMonto`) y la pantalla lo dice con palabras.

const corto = (nombre: string | null) => (nombre ? deCorto(nombre).corto : undefined)
const enPalabras = (forma: FormaCobrada) => (forma === 'anticipo' ? 'Anticipo' : METODOS[forma].nombre)
const esForma = (forma: FormaCobrada): forma is Metodo => forma !== 'anticipo'
const suma = (ns: readonly number[]) => ns.reduce((t, n) => t + n, 0)

/** De qué mesa o de qué bolsa. */
function lugarDe({ mesas, paraLlevar }: VentaDeLaLista): Pick<Venta, 'mesa' | 'lugar' | 'cliente'> {
  if (paraLlevar) return { mesa: cuentaDe({ numero: paraLlevar.numero }), lugar: `Bolsa ${paraLlevar.numero}`, cliente: paraLlevar.nombre ?? undefined }
  const [suya, ...otras] = mesas
  return { mesa: suya ?? 0, ...(suya === undefined ? { lugar: 'Sin mesa' } : otras.length > 0 && { lugar: `Mesa ${suya}, con la ${otras.join(' y la ')}` }) }
}

/** Todo lo que se ha regresado de ella, junto. Uno por uno lo cuenta su historia. */
const loDevuelto = (v: VentaEnLista, piezas: Devolucion['piezas'] = {}): Devolucion[] =>
  v.devueltoCentavos + v.propinaDevueltaCentavos > 0 || Object.keys(piezas).length > 0
    ? [{ id: `${v.cuentaId}-d`, folio: v.folio, hora: '', piezas, consumo: enPesos(v.devueltoCentavos), propina: enPesos(v.propinaDevueltaCentavos), por: [], motivo: '', quien: '', autorizo: '' }]
    : []

/** Lo que ya pagó, junto: de la lista sólo se sabe cuánto y con qué formas. */
function loPagado(v: VentaEnLista): PagoDeVenta[] {
  const pagado = v.estado === 'abierta' ? v.totalCentavos - v.faltaCentavos : v.estado === 'cancelada' ? 0 : v.totalCentavos
  if (pagado + v.propinaCentavos === 0) return []
  return [{ metodo: v.metodos.find(esForma) ?? 'efectivo', total: enPesos(pagado), propina: enPesos(v.propinaCentavos) }]
}

const diceCuanto = (v: VentaDeLaLista): v is VentaEnLista => v.totalCentavos !== null
/** Un renglón de la lista. De una abierta siempre se sabe lo que falta: eso no ha entrado a la caja. `dia`: el de trabajo, y cuál es, si no es hoy ni ayer. */
export const traducirDeLista = (v: VentaDeLaLista, dia: Pick<Venta, 'dia' | 'fecha'>): Venta => ({
  id: v.cuentaId,
  folio: v.folio,
  ...dia,
  hora: v.estado === 'abierta' ? '' : horaEnCorto(v.cuando),
  ...lugarDe(v),
  mesero: corto(v.atiende),
  cobro: corto(v.cobro),
  // De la lista sólo se sabe qué lleva, en palabras: en un solo renglón, hasta que llega el ticket entero.
  renglones: [{ id: v.cuentaId, platillo: '', nombre: v.dice, cant: 1, total: enPesos(v.totalCentavos ?? 0) }],
  estado: v.estado,
  formas: v.metodos.map(enPalabras),
  ...(diceCuanto(v) ? { consumo: enPesos(v.totalCentavos), pagos: loPagado(v), devoluciones: loDevuelto(v) } : { sinMonto: true, consumo: enPesos(v.faltaCentavos), pagos: [], devoluciones: [] }),
})

/** El teléfono no se enseña en la lista: se marca a la persona. */
const COINCIDE: Readonly<Record<VentaEnLista['coincide'][number], Coincide>> = { folio: 'folio', mesa: 'mesa', monto: 'monto', telefono: 'persona', persona: 'persona', platillo: 'platillo', forma: 'forma' }
export const traducirHallada = (v: VentaDeLaLista, dia: Pick<Venta, 'dia' | 'fecha'>): Hallada => ({ venta: traducirDeLista(v, dia), por: v.coincide.map((c) => COINCIDE[c]) })

// ─── El ticket entero ───────────────────────────────────────────────────────

/** Como quedó escrito al venderlo, aunque ya no esté en la carta. La medida de siempre no se dice. */
function nombreDe({ nombre, productoId, medida, peso }: RenglonEnPantalla) {
  const laDeSiempre = cartaViva().find((p) => p.id === productoId)?.medidas?.[0]?.id
  return [nombre, ...(medida && medida.id !== laDeSiempre ? [medida.nombre.toLowerCase()] : []), ...(peso ? [pesoEnTexto(peso.cuanto, peso.unidad)] : [])].join(', ')
}
/** Un renglón de su ticket. */
function renglonDe(r: RenglonEnPantalla): Venta['renglones'][number] {
  const nombre = nombreDe(r)
  return { id: r.id, platillo: r.productoId ?? '', nombre: r.cortesia ? `${nombre} (cortesía)` : nombre, cant: r.cantidad, total: r.cortesia ? 0 : enPesos(r.valorCentavos), importe: r.cancelado ? 0 : enPesos(r.importeCentavos) }
}

/** Las piezas que ya no siguen cobradas: las que se vendieron menos las que quedan por devolver. */
function piezasDevueltas({ venta, cuenta, porDevolver }: VentaEntera): Devolucion['piezas'] {
  if (venta.estado !== 'parte' && venta.estado !== 'devuelta') return {}
  const quedan = new Map(porDevolver.map((p) => [p.renglonId, p.cantidad]))
  return Object.fromEntries(
    cuenta.renglones.flatMap((r) => {
      const suyas = venta.estado === 'devuelta' && !quedan.size ? r.cantidad : r.importeCentavos > 0 ? r.cantidad - (quedan.get(r.id) ?? 0) : 0
      return suyas > 0 ? [[r.id, Math.round(suyas * 1e4) / 1e4]] : []
    }),
  )
}

/** Cada pago como se cobró. Si alguno ya se corrigió o se regresó y no suman lo que dice la venta, van juntos. */
function pagosDe({ venta, cuenta }: VentaEntera): PagoDeVenta[] {
  const vivos = cuenta.pagos.filter((p) => !p.devuelto)
  const suyos = (vivos.length ? vivos : cuenta.pagos).flatMap((p) => (esForma(p.metodo) ? [{ ...p, metodo: p.metodo }] : []))
  if (suma(suyos.map((p) => p.propinaCentavos)) !== venta.propinaCentavos) return loPagado(venta)
  return suyos.map((p) => ({ metodo: p.metodo, total: enPesos(p.montoCentavos), propina: enPesos(p.propinaCentavos) }))
}

export function traducirVenta(e: VentaEntera, dia: Pick<Venta, 'dia' | 'fecha'>): Venta {
  const { venta, cuenta } = e
  const cancelada = venta.estado === 'cancelada'
  const descuento = descuentoDe(cuenta)
  const porque = cancelada ? cuenta.renglones.find((r) => r.cancelado)?.cancelado?.motivo : undefined
  return {
    ...traducirDeLista(venta, dia),
    // Lo cancelado no se lee, salvo que se haya cancelado todo.
    renglones: cuenta.renglones.filter((r) => cancelada || sigueEnLaCuenta(r)).map(renglonDe),
    ...(descuento && cuenta.descuento!.montoCentavos > 0 && { descuento: { nombre: `${descuento.tipo === 'pct' ? `${descuento.valor} % · ` : ''}${descuento.motivo}`, monto: enPesos(cuenta.descuento!.montoCentavos) } }),
    ...(cuenta.impuestosCentavos > 0 && { iva: { puntosBase: cuenta.iva.puntosBase ?? 0, incluido: cuenta.iva.incluido }, impuestos: enPesos(cuenta.impuestosCentavos) }),
    ...(cuenta.anticipo?.usadoCentavos && { anticipo: enPesos(cuenta.anticipo.usadoCentavos) }),
    pagos: pagosDe(e),
    devoluciones: loDevuelto(venta, piezasDevueltas(e)),
    ...(porque && { motivo: porque }),
  }
}

// ─── Lo que le ha pasado ────────────────────────────────────────────────────

/** Un paso de su historia, listo para leerse. `falta`: hay que regresarlo en la terminal o en el banco. */
export type PasoLeido = Readonly<{ id: string; hora: string; dice: string; monto: number; falta?: string }>

const diceDe = ({ que, dice, centavos, operacionId }: PasoDeLaVenta, quien: string, enPartes: boolean) => {
  const monto = mxn(enPesos(centavos ?? 0))
  if (que === 'cobro') return enPartes ? `${quien} cobró ${monto}` : `${quien} la cobró`
  if (que === 'correccion') return `${quien} corrigió el pago. ${dice}.`
  if (que === 'deshecho') return `${quien} deshizo la devolución.`
  return operacionId === null ? `${quien} la canceló. ${dice}.` : `${quien} devolvió ${monto}. ${dice}.`
}

export function traducirHistoria({ historia }: VentaEntera): PasoLeido[] {
  const enPartes = historia.filter((p) => p.que === 'cobro').length > 1
  return historia.map((p, i) => {
    const quien = corto(p.quien) ?? 'Alguien'
    return {
      id: `${p.operacionId ?? p.que}-${i}`,
      hora: horaEnCorto(p.cuando),
      monto: enPesos(p.centavos ?? 0),
      dice: `${diceDe(p, quien, enPartes)}${p.autorizo && p.autorizo !== p.quien ? ` Autorizó ${corto(p.autorizo)}.` : ''}`,
      ...(p.enLaTerminal === 'falta' && p.operacionId !== null && { falta: p.operacionId }),
    }
  })
}

// ─── Devolver ───────────────────────────────────────────────────────────────

/** Una parte de lo que sale. `anticipo`: no sale de aquí, lo resuelve gerencia. */
export type SaleDe = Readonly<{ metodo: FormaCobrada; centavos: number }>
const EN_ORDEN: readonly FormaCobrada[] = ['efectivo', 'tarjeta', 'transferencia', 'anticipo']
const llenar = (caben: readonly number[], total: number) => {
  let falta = total
  return caben.map((cabe) => {
    const toca = Math.max(0, Math.min(cabe, falta))
    falta -= toca
    return toca
  })
}

/** Por dónde sale, como lo reparte el servidor cuando no se le dice (packages/domain/src/venta/devolver.ts): primero el efectivo, y la propina de donde se dejó. */
export function porDondeSale(quedan: readonly PagoPorDevolver[], consumoCentavos: number, propinaCentavos: number): SaleDe[] {
  const pagos = EN_ORDEN.flatMap((m) => quedan.filter((p) => p.metodo === m))
  const consumo = llenar(pagos.map((p) => p.quedaCentavos), consumoCentavos)
  const propina = llenar(pagos.map((p) => p.propinaQuedaCentavos), propinaCentavos)
  return EN_ORDEN.flatMap((metodo) => {
    const centavos = suma(pagos.map((p, i) => (p.metodo === metodo ? consumo[i]! + propina[i]! : 0)))
    return centavos > 0 ? [{ metodo, centavos }] : []
  })
}

/**
 * De cuál caja sale: de la que recibió esos pagos, si sigue abierta; si no, de ésta o de otra abierta. Lo que entró en otra caja
 * abierta se devuelve desde ella, en otro paso: entre varias, de la que alcance para `cuanto`. `null`: no hay ninguna abierta, y lo
 * de tarjeta se puede regresar así.
 */
export function deCualCaja({ cajas, regresaPor }: Pick<VentaEntera, 'cajas' | 'regresaPor'>, cuanto = 0) {
  const suyos = (id: string | undefined) => regresaPor.filter((p) => p.cajaId === null || p.cajaId === id)
  const entroEn = (id: string) => regresaPor.some((p) => p.cajaId === id && p.quedaCentavos + p.propinaQuedaCentavos > 0)
  const alcanza = (id: string) => suma(suyos(id).map((p) => p.quedaCentavos)) >= cuanto
  const recibieron = cajas.filter((c) => entroEn(c.id))
  const alcanzan = recibieron.filter((c) => alcanza(c.id))
  const deEsas = alcanzan.length > 0 ? alcanzan : recibieron
  const caja = deEsas.find((c) => c.esTuya) ?? deEsas[0] ?? cajas.find((c) => c.esTuya) ?? cajas[0] ?? null
  return { caja, pagos: suyos(caja?.id) }
}

/**
 * Lo que se separó y lo que sale con eso, en centavos: lo mismo que va a contestar el servidor. `partida`: se pagó en varias cajas
 * abiertas y de ninguna sale completo; es lo que alcanza en ésta. El servidor sólo la parte cuando se devuelve toda, con su propina.
 * `preguntan`: de lo separado, lo que salió del almacén. Si se devuelve toda desde varias cajas, los platillos van con la última: antes no.
 */
export function cuentasDeDevolver(v: Venta, { porDevolver, ...e }: Pick<VentaEntera, 'cajas' | 'regresaPor' | 'porDevolver'>, separadas: Devolucion['piezas'], conPropina: boolean) {
  const todo: Devolucion['piezas'] = Object.fromEntries(porDevolver.map((p) => [p.renglonId, p.cantidad]))
  // Si mientras tanto alguien más devolvió algo, no se puede separar más de lo que queda.
  const piezas: Devolucion['piezas'] = Object.fromEntries(Object.entries(separadas).flatMap(([id, n]) => (todo[id] ? [[id, Math.min(n, todo[id])]] : [])))
  const esTodo = porDevolver.length > 0 && porDevolver.every((p) => piezas[p.renglonId] === p.cantidad)
  // Con lo último sale lo que quede: así lo devuelto suma exacto lo que se cobró.
  const quedaEnTodas = suma(e.regresaPor.map((p) => p.quedaCentavos))
  const valen = esTodo ? quedaEnTodas : Math.min(quedaEnTodas, enCentavos(valeDevolver(v, piezas)))
  const { caja, pagos } = deCualCaja(e, valen)
  const queda = suma(pagos.map((p) => p.quedaCentavos))
  const propinaQueda = suma(pagos.map((p) => p.propinaQuedaCentavos))
  const propina = conPropina ? propinaQueda : 0
  const nadaDeAqui = queda + propinaQueda === 0
  const partida = valen > queda && (nadaDeAqui || !esTodo || propina < propinaQueda) ? queda : null
  const consumo = partida === null ? Math.min(queda, valen) : valen
  const faltaOtraCaja = esTodo && propina === propinaQueda && pagos.length < e.regresaPor.length
  const preguntan = faltaOtraCaja ? [] : porDevolver.flatMap((p) => (p.pregunta && piezas[p.renglonId] ? [p.renglonId] : []))
  return { caja, todo, piezas, esTodo, preguntan, consumo, propina, propinaQueda, partida, salen: partida === null ? porDondeSale(pagos, consumo, propina) : [], yaDada: propina > 0 && pagos.some((p) => p.propinaYaEntregadaCentavos > 0) }
}

type Cuentas = ReturnType<typeof cuentasDeDevolver>
/**
 * Por qué no se puede pedir así. `alcanza` lo dice el servidor para devolver todo, con su propina: si ésa se queda, o si es una parte,
 * quizá sí alcance, y contesta él.
 */
export function porQueNoSale({ caja, partida, salen, esTodo, propina, propinaQueda }: Cuentas): 'partida' | 'cerrada' | 'falta' | null {
  if (partida !== null) return 'partida'
  if (!salen.some((x) => x.metodo === 'efectivo')) return null
  if (!caja) return 'cerrada'
  return esTodo && propina === propinaQueda && !caja.alcanza ? 'falta' : null
}

/** En el corte de quién sale lo de la terminal o el banco, si no es el de este aparato: a quien lo firma se le va a restar de su venta. */
export function enCualCorte({ caja, salen }: Cuentas): string | undefined {
  if (!salen.some((x) => x.metodo === 'tarjeta' || x.metodo === 'transferencia') || caja?.esTuya) return undefined
  return caja ? `Sale en el corte de ${caja.nombre}.` : 'Sale en el siguiente corte.'
}

// ─── Lo del día ─────────────────────────────────────────────────────────────

export type DelDia = Readonly<{ ventas: number; venta: number; propina: number; /** De lo que se restó, lo que era de otro día. Sólo se sabe del de hoy. */ deOtroDia: number; /** Falta contar a ciegas: cuánto suman no lo dice. */ sinMonto?: boolean }>

/** La venta y la propina del día, como las dicen el corte y el reporte: lo que se regresó ese día ya viene sumado por el servidor. */
export function traducirDia({ suman }: Pick<VentasEnPantalla, 'suman'>, esHoy: boolean): DelDia {
  const ventas = suman.porEstado.cobrada + suman.porEstado.parte
  if (suman.cobradoCentavos === null) return { ventas, venta: 0, propina: 0, deOtroDia: 0, sinMonto: true }
  const regreso = suman.regresadoEseDia ?? { consumoCentavos: 0, propinaCentavos: 0 }
  return {
    ventas,
    venta: enPesos(suman.cobradoCentavos - regreso.consumoCentavos),
    propina: enPesos((suman.propinaCentavos ?? 0) - regreso.propinaCentavos),
    // Lo que se vendió hoy sólo pudo devolverse hoy: lo demás que se regresó era de otro día.
    deOtroDia: esHoy ? enPesos(Math.max(0, regreso.consumoCentavos - (suman.devueltoCentavos ?? 0))) : 0,
  }
}
