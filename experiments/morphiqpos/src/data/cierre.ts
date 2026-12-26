import { cuadra, DENOMINACIONES, porMetodo, PROPINAS_PAGADAS, type Metodo } from './caja'
import { mxn } from './restaurante'
import { consumoDeVenta, metodosDe, minutoDe, propinaDeVenta, totalDeVenta, type Devolucion, type Venta } from './tickets'

// Lo que se resuelve al hacer el corte: la propina de cada quien, lo que no se cobró, y por qué no cuadra el cajón.

const c = (pesos: number) => Math.round(pesos * 100)
const suma = <T>(xs: readonly T[], de: (x: T) => number) => xs.reduce((t, x) => t + de(x), 0)

// ─── La propina de cada quien ───────────────────────────────────────────────

export const COCINA = 'Cocina'
export const SIN_NADIE = 'Sin mesero'
/** Un renglón del cajón, con a quién se le dio si fue propina. */
export type DelCajon = { id: string; concepto: string; monto: number; para?: string; deshace?: string }
export type PropinaDe = { /** Con quién se queda en el motor: su id, o «cocina». La que no es de nadie no lo tiene. */ id?: string; nombre: string; cuentas: number; toca: number; entregada: number; falta: number; /** De lo que le toca, lo que se le debe de cortes anteriores. */ deAntes?: number; /** La última entrega, para deshacerla. */ ultima?: string }
export type SeLeDebe = Readonly<{ nombre: string; monto: number }>

/** Es de quien atiende la mesa, no de quien cobró. Lo que quedó sin entregar en el corte anterior (`antes`) se le sigue debiendo. A cocina le toca su parte de cada una, y todas suman lo que dejaron, al centavo. Una propina que se devolvió cuando ya se había entregado no se le descuenta a nadie. */
export function repartoDePropinas(ventas: readonly Venta[], cajon: readonly DelCajon[], cocina: number, antes: readonly SeLeDebe[] = []): PropinaDe[] {
  const deQuien = new Map<string, { propina: number; cuentas: number }>()
  for (const v of ventas) {
    const propina = c(propinaDeVenta(v)) - suma(v.devoluciones, (d) => (d.propinaDada ? 0 : c(d.propina)))
    if (v.estado === 'abierta' || v.estado === 'cancelada' || propina <= 0) continue
    const de = v.mesero ?? SIN_NADIE
    const va = deQuien.get(de) ?? { propina: 0, cuentas: 0 }
    deQuien.set(de, { propina: va.propina + propina, cuentas: va.cuentas + 1 })
  }
  const total = suma([...deQuien.values()], (x) => x.propina)
  const suya = (propina: number) => propina - Math.round((propina * cocina) / 100)
  const personas = [...deQuien].map(([nombre, x]) => ({ nombre, cuentas: x.cuentas, toca: suya(x.propina) })).sort((a, b) => b.toca - a.toca)
  const deCocina = total - suma(personas, (p) => p.toca)
  const vivas = cajon.filter((m) => m.concepto === PROPINAS_PAGADAS && !cajon.some((x) => x.deshace === m.id))
  const deHoy = [...personas, ...(deCocina > 0 ? [{ nombre: COCINA, cuentas: 0, toca: deCocina }] : [])]
  const soloDeAntes = antes.filter((a) => !deHoy.some((p) => p.nombre === a.nombre)).map((a) => ({ nombre: a.nombre, cuentas: 0, toca: 0 }))
  return [...deHoy, ...soloDeAntes].map((hoy) => {
    const deAntes = suma(antes.filter((a) => a.nombre === hoy.nombre), (a) => c(a.monto))
    const p = { ...hoy, toca: hoy.toca + deAntes }
    const suyas = vivas.filter((m) => m.para === p.nombre)
    const entregada = 0 - suma(suyas, (m) => c(m.monto))
    return { ...p, toca: p.toca / 100, entregada: entregada / 100, falta: Math.max(0, p.toca - entregada) / 100, ...(deAntes > 0 && { deAntes: deAntes / 100 }), ultima: suyas.at(-1)?.id }
  })
}

// ─── Lo que no se cobró ─────────────────────────────────────────────────────

/** Con estos motivos la cocina no perdió nada: no se hizo, o sí se cobró aparte. Con los demás, ya estaba hecho. */
const NADA_SE_PERDIO: readonly string[] = ['Error al capturar', 'No lo pidieron', 'Cobro duplicado', 'Se cobró dos veces', 'Mesa equivocada', 'Otro método de pago']
export type Baja = { id: string; venta?: string; mesa: number; /** Cómo se dice dónde fue, si no fue en una mesa. */ lugar?: string; hora: string; dice: string; motivo: string; quien?: string; monto: number; hecho?: boolean; /** La que se regresó con lo devuelto: no es venta. */ propina?: number; /** Se devolvió en este turno, y se había cobrado en otro. */ deOtro?: 'de ayer' | 'de otro turno' }
export type Bajas = { descuentos: Baja[]; cancelado: Baja[]; devuelto: Baja[] }
/** Un platillo que se canceló antes de cobrar. */
export type Cancelado = { id: string; clase: 'platillo' | 'ticket'; mesa: number; hora: string; detalle: string; motivo: string; quien: string; monto: number }

const piezas = (rs: readonly { cant: number; nombre: string }[]) => rs.map((r) => (r.cant > 1 ? `${r.cant} ${r.nombre}` : r.nombre)).join(', ')

/** Una devolución, con su venta. */
export type Regresado = Readonly<{ v: Venta; d: Devolucion }>
/** Lo que se devolvió en un turno, aunque la venta sea de otro. Lo que ya traía la muestra es del turno de su venta. */
export const devueltoEn = (turno: string | undefined, delTurno: readonly Venta[], todas: readonly Venta[]): Regresado[] =>
  todas.flatMap((v) => v.devoluciones.flatMap((d) => ((d.turno === undefined ? delTurno.includes(v) : d.turno === turno) ? [{ v, d }] : [])))
/** De lo devuelto, lo que era de la cuenta, por forma de pago. La propina sale primero de donde se dejó. */
export function consumoPorForma(devuelto: readonly Regresado[]): Record<Metodo, number> {
  const van = devuelto.flatMap(({ v, d }) => {
    const dejo = (m: Metodo) => suma(v.pagos.filter((p) => p.metodo === m), (p) => c(p.propina))
    let queda = c(d.propina)
    const suya = d.por.map((p) => {
      const n = Math.min(queda, c(p.monto), dejo(p.metodo))
      queda -= n
      return n
    })
    return d.por.map((p, i) => {
      const mas = Math.min(queda, c(p.monto) - suya[i]!)
      queda -= mas
      return { metodo: p.metodo, consumo: c(p.monto) - suya[i]! - mas }
    })
  })
  return porMetodo((m) => suma(van.filter((x) => x.metodo === m), (x) => x.consumo) / 100)
}

/** Uno por uno, lo más nuevo primero. Lo cancelado va a precio de carta: es lo que se dejó de cobrar. Lo devuelto, sin su propina: ésa se dice aparte. */
export function loQueBajo(ventas: readonly Venta[], cancelados: readonly Cancelado[] = [], devuelto: readonly Regresado[] = devueltoEn(undefined, ventas, ventas)): Bajas {
  const de = (v: Venta) => ({ venta: v.id, mesa: v.mesa, hora: v.hora })
  const hecho = (motivo: string) => !NADA_SE_PERDIO.includes(motivo)
  const deHoy = ventas.filter((v) => v.dia === 'hoy' && v.estado !== 'abierta')
  return {
    descuentos: deHoy.flatMap((v) => (v.descuento && v.estado !== 'cancelada' ? [{ ...de(v), id: v.id, dice: v.descuento.nombre, motivo: v.folio, quien: v.mesero, monto: v.descuento.monto }] : [])),
    cancelado: [
      ...cancelados.flatMap((x) => (x.clase === 'platillo' ? [{ id: x.id, mesa: x.mesa, hora: x.hora, dice: x.detalle, motivo: x.motivo, quien: x.quien, monto: x.monto, hecho: hecho(x.motivo) }] : [])),
      ...deHoy.flatMap((v) => (v.estado === 'cancelada' ? [{ ...de(v), id: v.id, dice: piezas(v.renglones), motivo: v.motivo ?? '', quien: v.mesero, monto: suma(v.renglones, (r) => c(r.total)) / 100, hecho: hecho(v.motivo ?? '') }] : [])),
    ].sort((a, b) => minutoDe(b.hora) - minutoDe(a.hora)),
    devuelto: [
      ...devuelto.map(({ v, d }) => ({
        ...de(v),
        id: d.id,
        hora: d.hora,
        dice: piezas(v.renglones.filter((r) => d.piezas[r.id]).map((r) => ({ ...r, cant: d.piezas[r.id]! }))) || 'Propina',
        motivo: d.motivo,
        quien: d.quien,
        monto: d.consumo,
        ...(d.propina > 0 && { propina: d.propina }),
        ...(!ventas.includes(v) && { deOtro: v.dia === 'ayer' ? ('de ayer' as const) : ('de otro turno' as const) }),
        hecho: hecho(d.motivo),
      })),
      // Un ticket cancelado completo, ya cobrado.
      ...deHoy.flatMap((v) => (v.estado === 'devuelta' && !v.devoluciones.length ? [{ ...de(v), id: v.id, dice: piezas(v.renglones), motivo: v.motivo ?? '', quien: v.cobro, monto: consumoDeVenta(v), ...(propinaDeVenta(v) > 0 && { propina: propinaDeVenta(v) }), hecho: hecho(v.motivo ?? '') }] : [])),
    ].sort((a, b) => minutoDe(b.hora) - minutoDe(a.hora)),
  }
}
export const sumaDe = (bs: readonly Baja[]) => suma(bs, (b) => c(b.monto)) / 100
export const propinaDevueltaDe = (bs: readonly Baja[]) => suma(bs, (b) => c(b.propina ?? 0)) / 100

// ─── Los montones ───────────────────────────────────────────────────────────

/** Qué tan alto se ve un montón, de 0 a 1: el primero ya se nota y cuarenta todavía caben. */
export const altoDe = (n: number) => (n > 0 ? 0.92 * (1 - Math.exp(-(n + 0.6) / 11)) : 0)
/** A esta altura quedan todos cuando cuadra. */
export const NIVEL = 0.64
/** Dónde se ve el hueco (o lo que sobra): en el billete más grande que cabe en la diferencia, y de qué tamaño. */
export function huecoDe(diferencia: number, debe: number) {
  if (cuadra(diferencia)) return null
  const cuanto = Math.abs(diferencia)
  const { valor } = DENOMINACIONES.find((d) => d.valor <= cuanto) ?? DENOMINACIONES.at(-1)!
  return { valor, alto: Math.min(NIVEL * 0.8, Math.max(0.14, debe > 0 ? (cuanto / debe) * 3 : 0)), falta: diferencia < 0 }
}

// ─── Por qué no cuadra ──────────────────────────────────────────────────────

export const MOTIVOS_DE_DIFERENCIA = ['Se dio mal el cambio', 'Un gasto sin anotar', 'Se cobró con otra forma de pago', 'El fondo no estaba completo', 'No se sabe'] as const
export type Pista = { id: string; dice: string; venta?: string; propina?: PropinaDe }

const CON: Readonly<Record<Metodo, string>> = { efectivo: 'en efectivo', tarjeta: 'con tarjeta', transferencia: 'por transferencia' }
/** Cómo se dice cada una, la encuentre quien la encuentre: la pantalla o el servidor. */
export const DICE_PISTA = {
  propina: (de: string) => `Es justo la propina de ${de}. ¿Ya se le dio?`,
  forma: (folio: string, metodo: Metodo, monto: number) => `${folio} se anotó ${CON[metodo]} por ${mxn(monto)}. ¿Fue ${metodo === 'efectivo' ? 'con tarjeta' : 'en efectivo'}?`,
  dosVeces: (concepto: string) => `«${concepto}» está anotado dos veces.`,
  movimiento: (concepto: string, salio: boolean) => `«${concepto}» es justo eso. ¿Sí ${salio ? 'salió' : 'entró'}?`,
  fondo: (fondo: number, dejado: number) => `Abrió con ${mxn(fondo)} y el corte anterior dejó ${mxn(dejado)}.`,
}

/** Lo que vale justo la diferencia, lo más probable primero y hasta dos. No acusa a nadie: dice dónde mirar. */
export function porQueNoCuadra(diferencia: number, { ventas, propinas, cajon, fondo, dejado, cambios = [] }: { ventas: readonly Venta[]; propinas: readonly PropinaDe[]; cajon: readonly DelCajon[]; fondo: number; /** Los cobros donde se anotó otro cambio del que tocaba. */ cambios?: readonly Readonly<{ folio: string; monto: number }>[]; dejado?: number | null }): Pista[] {
  if (cuadra(diferencia)) return []
  const falta = diferencia < 0
  const justo = (n: number) => Math.abs(c(n)) === Math.abs(c(diferencia))
  const pistas: Pista[] = []
  const deCambio = suma(cambios, (x) => c(x.monto))
  if (deCambio === c(diferencia)) pistas.push({ id: 'cambio', dice: `${cambios.length === 1 ? `En ${cambios[0]!.folio}` : `En ${cambios.length} cobros`} se dieron ${mxn(Math.abs(deCambio) / 100)} de ${falta ? 'más' : 'menos'} de cambio.` })
  const suya = propinas.find((p) => justo(p.falta))
  if (falta && suya) pistas.push({ id: `propina-${suya.nombre}`, dice: DICE_PISTA.propina(suya.nombre), propina: suya })
  // Un cobro entero que se anotó con otra forma de pago.
  for (const v of ventas) {
    if (v.dia !== 'hoy' || v.estado !== 'cobrada' || v.pagos.length !== 1 || !justo(totalDeVenta(v))) continue
    const efectivo = metodosDe(v)[0] === 'efectivo'
    if (efectivo === falta) pistas.push({ id: v.id, dice: DICE_PISTA.forma(v.folio, falta ? 'efectivo' : 'tarjeta', totalDeVenta(v)), venta: v.id })
  }
  const vivos = cajon.filter((m) => !m.deshace && !cajon.some((x) => x.deshace === m.id))
  for (const m of vivos) {
    if (!justo(m.monto) || m.monto < 0 === falta) continue
    const dos = vivos.filter((x) => x.concepto === m.concepto && x.monto === m.monto).length > 1
    pistas.push({ id: m.id, dice: dos ? DICE_PISTA.dosVeces(m.concepto) : DICE_PISTA.movimiento(m.concepto, m.monto < 0) })
    if (dos) break
  }
  if (dejado != null && c(fondo) - c(dejado) === -c(diferencia)) pistas.push({ id: 'fondo', dice: DICE_PISTA.fondo(fondo, dejado) })
  return pistas.slice(0, 2)
}
