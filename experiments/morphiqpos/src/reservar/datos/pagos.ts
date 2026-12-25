import { cancelaHasta, conReserva, deLlave, dineroDe, empieza, estadoDe, laMia, llaveNueva, no, ocupado, type AvisoDePago, type Base, type Ctx, type EstadoDePago, type Pago, type Queda, type Quien, type Reserva } from './base'
import { lugaresQueQuedan, mesaPara } from './reglas'
import type { Centavos, ConQue, DelLibro, Mia, R } from './tipos'

// EL DINERO DE UNA RESERVA. El monto sale de `pide`, que lo puso el servidor. Regresar de la página de pago no confirma nada: sólo
// el aviso del proveedor, ya con la firma revisada (firmas.ts). Cada pago se devuelve por donde entró y por lo que entró. Aquí nunca
// se ve una tarjeta.

/** Lo que hay que pedirle al proveedor después de guardar. Se dice «devuelto» o «cobrado» hasta que contesta (`anotaDinero`). */
export type Mueve = Readonly<{ que: 'devolver' | 'cobrar'; referencia: string; suyo: string; monto: Centavos }>
export type ConDinero = Readonly<{ mueve?: readonly Mueve[] }>
const con = (m: readonly Mueve[]): ConDinero => (m.length ? { mueve: m } : {})

const pon = (b: Base, ...ps: readonly Pago[]): Base => ({ ...b, pagos: [...b.pagos.map((x) => ps.find((p) => p.referencia === x.referencia) ?? x), ...ps.filter((p) => !b.pagos.some((x) => x.referencia === p.referencia))] })

type Abierto = R<{ referencia: string; monto: Centavos; tipo: Pago['tipo']; con: ConQue; vence: number; suyo: string | null; /** Los que ya no: se cierran con el proveedor antes de abrir éste. */ cierra: readonly string[] }>
/** Abre un cobro, o contesta el que ya estaba abierto. Todavía no habla con el proveedor. */
export function preparaPago(b: Base, c: Ctx, _: Quien, p: { llave: string; con: ConQue; intento: string }): Queda<Abierto> {
  const r = deLlave(b, p?.llave)
  if (!r) return { base: b, sale: no('no-encontrada') }
  if (!laMia(b, r, c).puede.pagar || r.pide.cobro === 'nada') return { base: b, sale: no('ya-no-se-puede') }
  const conQue = p.con === 'transferencia' && r.pide.cobro === 'anticipo' ? 'transferencia' : 'tarjeta'
  const abiertos = b.pagos.filter((x) => x.reserva === r.id && x.estado === 'abierto')
  const ya = abiertos.find((x) => x.con === conQue)
  const otros = abiertos.filter((x) => x !== ya)
  const pago: Pago = ya ?? { referencia: llaveNueva(c), reserva: r.id, suyo: null, tipo: r.pide.cobro, con: conQue, monto: r.pide.total - dineroDe(b, r).neto, estado: 'abierto' }
  return { base: pon(b, ...otros.map((x) => ({ ...x, estado: 'cerrado' as const })), pago), sale: { ok: true, referencia: pago.referencia, monto: pago.monto, tipo: pago.tipo, con: conQue, vence: r.vence ?? c.ahora, suyo: pago.suyo, cierra: otros.map((x) => x.referencia) } }
}

/** Cómo le puso el proveedor a ese cobro. Si su aviso ya había llegado, se casa ahora. */
export function anotaSuyo(b: Base, c: Ctx, _: unknown, p: { referencia: string; suyo: string }): Queda<{ ok: boolean } & ConDinero> {
  const x = b.pagos.find((y) => y.referencia === p.referencia)
  if (!x) return { base: b, sale: { ok: false } }
  const suelto = b.sueltos.find((a) => a.suyo === p.suyo)
  const base = pon({ ...b, sueltos: b.sueltos.filter((a) => a !== suelto) }, { ...x, suyo: p.suyo })
  return suelto ? avisaPago(base, c, null, { ...suelto, referencia: p.referencia }) : { base, sale: { ok: true } }
}

type Movidos = Readonly<{ base: Base; mueve: readonly Mueve[] }>
/** Deja cada pago de esa reserva como `queda` diga, y contesta qué hay que pedirle al proveedor. */
function pasa(b: Base, id: string, queda: (x: Pago) => EstadoDePago): Movidos {
  const van = b.pagos.flatMap((x): readonly Pago[] => {
    const estado = x.reserva === id ? queda(x) : x.estado
    const { falta: _, ...suyo } = x
    return estado === x.estado ? [] : [{ ...suyo, estado }]
  })
  const mueve = van.flatMap((x): readonly Mueve[] => (x.suyo && (x.estado === 'por-devolver' || x.estado === 'por-cobrar') ? [{ que: x.estado === 'por-devolver' ? 'devolver' : 'cobrar', referencia: x.referencia, suyo: x.suyo, monto: x.monto }] : []))
  return { base: pon(b, ...van), mueve }
}
/** Por donde entró y por lo que entró. De una tarjeta que sólo se guardó no hay qué devolver. */
const regresa = (x: Pago): EstadoDePago => (x.estado === 'guardada' || x.monto === 0 ? 'suelta' : 'por-devolver')

/** Al soltar una reserva se devuelve todo lo que sigue aquí. `leCuesta`: canceló tarde, y se le había dicho cuánto. */
export const alSoltarla = (b: Base, r: Reserva, leCuesta: boolean): Movidos =>
  pasa(b, r.id, (x) => {
    if (x.estado === 'abierto') return 'cerrado'
    if (x.estado === 'raro') return regresa(x)
    if (x.estado === 'pagado') return leCuesta ? x.estado : regresa(x)
    if (x.estado === 'guardada') return leCuesta ? 'por-cobrar' : regresa(x)
    return x.estado
  })
/** Se cargan sólo las garantías guardadas, por lo que se dijo al reservar. */
export const carga = (b: Base, r: Reserva): Movidos => pasa(b, r.id, (x) => (x.estado === 'guardada' ? 'por-cobrar' : x.estado))

/** Lo que contestó el proveedor cuando se le pidió mover dinero. */
export function anotaDinero(b: Base, _: Ctx, __: unknown, { referencia, salio }: { referencia: string; salio: boolean }): Queda<{ ok: boolean }> {
  const x = b.pagos.find((y) => y.referencia === referencia)
  if (x?.estado !== 'por-devolver' && x?.estado !== 'por-cobrar') return { base: b, sale: { ok: false } }
  const devolvia = x.estado === 'por-devolver'
  return { base: pon(b, salio ? { ...x, estado: devolvia ? 'devuelto' : 'cobrado' } : { ...x, estado: 'atorado', falta: devolvia ? 'devolver' : 'cobrar' }), sale: { ok: true } }
}
/** Qué le pasa al dinero de esa reserva que una persona tiene que ver, y de cuánto se trata. */
export function porArreglar(b: Base, r: Reserva, ahora: number): DelLibro['revisa'] {
  const suma = (e: EstadoDePago) => b.pagos.filter((x) => x.reserva === r.id && x.estado === e).reduce((t, x) => t + x.monto, 0)
  const hay = (e: EstadoDePago) => b.pagos.some((x) => x.reserva === r.id && x.estado === e)
  if (hay('atorado')) return { que: 'no-salio', monto: suma('atorado') }
  if (hay('raro')) return { que: 'otro-monto', monto: suma('raro') }
  return estadoDe(r, ahora) === 'vencida' && suma('pagado') > 0 ? { que: 'nadie-contesto', monto: suma('pagado') } : null
}
/**
 * Arregla lo que se quedó a medias. Lo que el proveedor no pudo se vuelve a pedir, con la misma referencia: aunque sí hubiera pasado,
 * no se mueve dos veces. Lo que llegó por otro monto, y lo de una reserva que se venció ya pagada, se devuelve.
 */
export function reintentaDinero(b: Base, c: Ctx, __: unknown, { id }: { id: string }): Queda<R<ConDinero>> {
  const r = b.reservas.find((x) => x.id === id)
  const vencida = !!r && estadoDe(r, c.ahora) === 'vencida'
  const { base, mueve } = pasa(b, id, (x) => {
    if (x.estado === 'atorado') return x.falta === 'cobrar' ? 'por-cobrar' : 'por-devolver'
    return x.estado === 'raro' || (vencida && (x.estado === 'pagado' || x.estado === 'guardada')) ? regresa(x) : x.estado
  })
  return base.pagos.every((x, i) => x === b.pagos[i]) ? { base: b, sale: no('ya-no-se-puede') } : { base, sale: { ok: true, ...con(mueve) } }
}

/** ¿Su mesa sigue libre? Para un pago que llegó cuando ya se había soltado. */
function sigueLibre(b: Base, c: Ctx, r: Reserva): boolean {
  const mesa = c.plano.mesas.find((m) => m.id === r.mesa)
  const cita = { ajustes: { ...c.ajustes, mesasFuera: [], zonasFuera: [] }, plano: { ...c.plano, mesas: mesa ? [mesa] : [] }, ocupa: ocupado(b, c, r.id), dia: r.dia, min: r.min, personas: r.personas }
  return lugaresQueQuedan(cita) >= r.personas && mesaPara({ ...cita, seccion: r.zona }) !== null
}

/** Lo que dice el proveedor, una sola vez por aviso. */
export function avisaPago(b: Base, c: Ctx, _: unknown, a: AvisoDePago): Queda<{ ok: true } & ConDinero> {
  if (b.avisos.includes(a.evento)) return { base: b, sale: { ok: true } }
  const pago = b.pagos.find((x) => (a.referencia ? x.referencia === a.referencia : x.suyo !== null && x.suyo === a.suyo))
  const r = pago && b.reservas.find((x) => x.id === pago.reserva)
  // Todavía no se sabe de quién es: se guarda, sin darlo por visto.
  if (!pago || !r) return { base: b.sueltos.some((x) => x.evento === a.evento) ? b : { ...b, sueltos: [...b.sueltos, a].slice(-200) }, sale: { ok: true } }
  const listo = (base: Base, m: readonly Mueve[] = []): Queda<{ ok: true } & ConDinero> => ({ base: { ...base, avisos: [...base.avisos, a.evento].slice(-500) }, sale: { ok: true, ...con(m) } })
  // Uno que ya se había cerrado y aun así pagaron es dinero que entró: cuenta.
  if (!['abierto', 'cerrado', 'no-paso'].includes(pago.estado)) return listo(b)
  const suyo = pago.suyo ?? a.suyo
  if (a.que === 'no-paso') return listo(pon(b, { ...pago, suyo, estado: 'no-paso' }))
  // Otro monto u otra cosa no confirma: lo tiene que ver una persona. Se anota lo que de verdad entró.
  if (a.que !== (pago.tipo === 'garantia' ? 'guardada' : 'pagado') || a.monto !== pago.monto) return listo(pon(b, { ...pago, suyo, estado: 'raro', monto: a.que === 'pagado' ? a.monto : 0 }))
  const estado = estadoDe(r, c.ahora)
  const base = pon(b, { ...pago, suyo, estado: a.que })
  // Llegó tarde: todavía sirve si su mesa sigue libre y su hora no ha pasado.
  const espera = estado === 'por-pagar' || (estado === 'vencida' && r.estado === 'por-pagar' && empieza(r, c.zona) > c.ahora && sigueLibre(b, c, r))
  if (espera) return listo(dineroDe(base, r).cubierta ? conReserva(base, { ...r, estado: 'confirmada', vence: null }) : base)
  // Ya estaba pagada, su mesa ya es de otro o su hora ya pasó: regresa ESTE pago y nada más.
  if (a.que === 'guardada') return listo(pon(base, { ...pago, suyo, estado: 'suelta' }))
  return listo(pon(base, { ...pago, suyo, estado: 'por-devolver' }), [{ que: 'devolver', referencia: pago.referencia, suyo, monto: pago.monto }])
}

export function cancela(b: Base, c: Ctx, _: Quien, p: { llave: string; intento: string }): Queda<R<{ mia: Mia } & ConDinero>> {
  const r = deLlave(b, p?.llave)
  if (!r) return { base: b, sale: no('no-encontrada') }
  // Tocar dos veces contesta lo mismo.
  if (r.estado === 'cancelada') return { base: b, sale: { ok: true, mia: laMia(b, r, c) } }
  if (!laMia(b, r, c).puede.cancelar) return { base: b, sale: no('ya-no-se-puede') }
  const hasta = cancelaHasta(r, c.zona)
  const fuera: Reserva = { ...r, estado: 'cancelada', vence: null, cerrada: c.ahora }
  const d = alSoltarla(b, r, hasta !== null && c.ahora > hasta)
  const base = conReserva(d.base, fuera)
  return { base, sale: { ok: true, mia: laMia(base, fuera, c), ...con(d.mueve) } }
}
