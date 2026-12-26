import type { Billetes } from '~/data/billetes'
import type { Metodo } from '~/data/caja'
import { esDeLlevar } from '~/data/llevar'
import { platillo, unitarioDe, type Linea } from '~/data/menu'
import { consumoPorPersona, repartirSegun } from '~/ui/cuenta/repartir'

import { cobroVivo, type EnElMotor } from './datos/cobro-vivo'
import { cuentaPagada } from './frecuentes-cobro'
import { lugarDe } from './nombres'
import { anticipoUsado, centavos, cobrarMesa, cobroAbierto, cuentaDe, empezarCobro, folioNuevo, lineasDe, partesPagadas, porcentajeDe, registrarPago, sesion, type CobroAbierto, type Propina, type Sesion } from './sesion'

// Cuánto se le cobra ahora a una mesa. Se calcula cada vez de la cuenta como está y de lo que ya se pagó, que vive en la
// sesión: por eso da lo mismo si se fueron a otra pantalla, si la mesa se mudó o si pidieron algo más.

/** Lo que se elige antes de cobrar: la propina y cómo se divide. */
export type Ajuste = Omit<CobroAbierto, 'folio' | 'pagaron'> & Readonly<{ /** La división se tocó en esta pantalla: con el motor, manda sobre la que ya traía la cuenta. */ tocoPartes?: true }>

export const propinaDe = (p: Propina, cuenta: number) => (p.modo === 'pct' ? porcentajeDe(cuenta, p.valor) : centavos(p.valor))
const suma = (xs: readonly number[]) => centavos(xs.reduce((t, x) => t + x, 0))

/**
 * Lo que paga cada parte. Mientras la cuenta no cambie, lo que se dijo al dividir. Si cambió después de cobrar alguna, las
 * que ya pagaron se quedan en lo que pagaron, y lo que falta se reparte entre las demás.
 */
function montosDe(total: number, falta: number, pesos: readonly number[], pagaron: readonly number[], pagado: readonly number[]) {
  const alDividir = repartirSegun(total, pesos)
  if (pagaron.every((i, k) => pagado[k] === alDividir[i])) return { montos: alDividir, recalculada: false }
  const deben = pesos.map((_, i) => i).filter((i) => !pagaron.includes(i))
  const suyo = repartirSegun(falta, deben.map((i) => pesos[i]))
  return { montos: pesos.map((_, i) => (pagaron.includes(i) ? pagado[pagaron.indexOf(i)] : suyo[deben.indexOf(i)])), recalculada: true }
}

/** `queda`: ahora sólo pagan una parte de lo suyo; esto falta por cobrar, con otra forma. */
export type CobroDeMesa = ReturnType<typeof cobroDeMuestra> & Readonly<{ motor?: EnElMotor; queda?: number }>

/** Con el motor, de la cuenta que contestó el servidor (datos/cobro-vivo.ts). Mientras no llega, de lo que se alcanza a ver. */
export function cobroDe(s: Sesion, n: number, elegido: Ajuste): CobroDeMesa {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) {
    const viva = s.cuentas?.[n]
    if (viva) return cobroVivo(s, n, viva, elegido)
  }
  return cobroDeMuestra(s, n, elegido)
}
/** `elegido` sólo cuenta mientras nadie ha pagado: con una parte cobrada mandan la propina y la división con que se cobró. */
function cobroDeMuestra(s: Sesion, n: number, elegido: Ajuste) {
  const abierto = cobroAbierto(s, n)
  const { propina, partes: dichas, modo, reparto } = abierto ?? elegido
  const pagaron = abierto?.pagaron ?? []
  const cuenta = cuentaDe(s, n)
  const montoPropina = propinaDe(propina, cuenta)
  const total = centavos(cuenta + montoPropina)
  const pagos = partesPagadas(s, n)
  const pagado = pagos.map((p) => centavos(p.total + p.propina))
  // Lo que ya pagó al reservar no se vuelve a cobrar: se reparte entre las partes sólo lo demás.
  const anticipo = anticipoUsado(s, n)
  const porPagar = centavos(total - anticipo)
  const falta = Math.max(0, centavos(porPagar - suma(pagado)))
  // Ya pagaron todas y entró algo después: lo que falta es una parte más.
  const partes = falta > 0 && pagaron.length >= dichas ? dichas + 1 : dichas
  const pesos = partes > 1 && modo === 'platillos' ? consumoPorPersona(lineasDe(s, n), s.previo[n] ?? 0, reparto, partes) : Array.from({ length: partes }, () => 1)
  const { montos, recalculada } = montosDe(porPagar, falta, pesos, pagaron, pagado)
  // A quien no le toca nada no se le cobra: se salta, y no detiene a los demás.
  const deben = montos.flatMap((x, i) => (x > 0 && !pagaron.includes(i) ? [i] : []))
  const sigue = deben[0] ?? partes - 1
  const aPagar = deben.length ? montos[sigue] : 0
  // De lo que paga, cuánto es consumo; lo demás es propina. La última parte se lleva los centavos: juntas suman la cuenta.
  const consumo = Math.min(falta, Math.max(0, centavos(cuenta - anticipo - suma(pagos.map((p) => p.total)))))
  return {
    ajuste: { propina, partes, modo, reparto },
    cuenta,
    montoPropina,
    total,
    montos,
    /** La cuenta ya no es la que se dividió: las partes pueden ser distintas. */
    recalculada,
    /** Cuántas partes ya no deben nada. */
    pagadas: partes - deben.length,
    pagaron,
    falta,
    /** Lo que pone el anticipo de su reserva, y lo que le sobra: eso no se regresa solo. */
    anticipo,
    sobra: centavos((s.anticipos?.[n]?.monto ?? 0) / 100 - anticipo),
    /** Pagaron más de lo que quedó en la cuenta (se canceló o se descontó algo después). */
    deMas: Math.max(0, centavos(suma(pagado) - porPagar)),
    /** La parte que paga ahora (desde 0), y cuánto. */
    sigue,
    aPagar,
    suConsumo: falta > 0 ? centavos((aPagar * consumo) / falta) : 0,
    /** Con este cobro la cuenta queda cerrada. */
    ultima: deben.length <= 1,
    folio: abierto?.folio,
  }
}

/**
 * CON VARIAS FORMAS: de lo que toca ahora, sólo `monto` va con esta forma de pago. La cuenta sigue abierta y lo que queda es una
 * parte más, igual que cuando entra algo después de cobrar; por eso sólo se puede con el último que debe.
 */
export function pagaSolo(c: CobroDeMesa, monto: number | null): CobroDeMesa {
  if (monto === null || !c.ultima || !(monto > 0 && monto < c.aPagar)) return c
  // Una sola cuenta con dos formas no es «cada quien lo suyo».
  const modo = c.ajuste.partes === 1 ? 'iguales' : c.ajuste.modo
  return { ...c, ajuste: { ...c.ajuste, modo }, aPagar: monto, suConsumo: centavos((monto * c.suConsumo) / c.aPagar), queda: centavos(c.aPagar - monto), ultima: false }
}

/**
 * LO QUE NADIE HA MANDADO A COCINA y entra en este cobro: lo que la mesa pidió desde sus teléfonos o, en una bolsa, cualquier
 * cosa. Cobrado, la cuenta se cierra y ya no le llega a nadie: primero se decide si sale o se quita. La parte de alguien que
 * paga sólo lo suyo no espera por lo de los demás; la que cierra la cuenta responde por todo. Con el motor, con algo sin mandar no
 * se cobra nada, lo haya puesto quien lo haya puesto.
 */
export function porMandar(s: Sesion, n: number, { ultima, sigue, ajuste: { partes, modo, reparto } }: CobroDeMesa): readonly Linea[] {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return lineasDe(s, n).filter((l) => !l.enviada)
  const quedan = lineasDe(s, n).filter((l) => !l.enviada && (l.aparte || esDeLlevar(n)))
  if (ultima || modo !== 'platillos') return quedan
  const deOtro = (de: number | undefined) => de !== undefined && de < partes && de !== sigue
  return quedan.filter((l) => !Array.from({ length: l.cantidad }, (_, k) => reparto[`${l.id}#${k}`]).every(deOtro))
}
/** Lo que se cobraría si esas líneas salen de la cuenta. */
export function cobroSin(s: Sesion, n: number, { ajuste }: CobroDeMesa, ids: readonly string[]) {
  const viva = s.cuentas?.[n]
  // Sin ellas el total ya no es el que dijo el servidor.
  return cobroDe({ ...s, comandas: { ...s.comandas, [n]: lineasDe(s, n).filter((l) => !ids.includes(l.id)) }, ...(viva && { cuentas: { ...s.cuentas, [n]: { ...viva, alDia: false } } }) }, n, ajuste)
}

/** La cuenta con el precio de cada línea puesto: lo que todavía seguía a la carta se queda en lo que dice ahora. */
export const conPrecios = (s: Sesion, n: number): Sesion => ({ ...s, comandas: { ...s.comandas, [n]: lineasDe(s, n).map((l) => ({ ...l, unitario: unitarioDe(l) })) } })

/** Registra lo que se cobra ahora y devuelve su folio. La cuenta queda abierta con ese folio hasta `cobrarMesa`. `lineas`: las que se cobraron, con su precio. */
export function cobrarParte(n: number, c: CobroDeMesa, metodo: Metodo, cliente?: string, turno?: string, lineas = lineasDe(sesion(), n), billetes?: Billetes) {
  // Ya estaba todo pagado: se cierra sin anotar un cobro de cero.
  if (c.folio && c.aPagar === 0) return c.folio
  const folio = c.folio ?? folioNuevo(sesion())
  registrarPago({ folio, mesa: n, ...lugarDe(n), metodo, total: c.suConsumo, propina: centavos(c.aPagar - c.suConsumo), cliente, turno, ...(billetes && { billetes }) }, { ...c.ajuste, pagaron: [...(cobroAbierto(sesion(), n)?.pagaron ?? []), c.sigue] }, new Map(lineas.map((l) => [l.id, unitarioDe(l)])))
  return folio
}

/**
 * Lo que había al tocar «Cobrar»: la cuenta entera, cuánto se cobra y con qué. Eso, y no otra cosa, se anota y sale en el
 * recibo, aunque la cuenta cambie mientras llega el pago.
 */
export type Toma = Readonly<{ s: Sesion; mesa: number; cobro: CobroDeMesa; metodo: Metodo; cliente?: string; billetes?: Billetes; /** En efectivo, lo que entregaron, en pesos. */ recibido?: number }>
export function tomarCobro(s: Sesion, mesa: number, cobro: CobroDeMesa, metodo: Metodo, cliente?: string, billetes?: Billetes, recibido?: number): Toma {
  empezarCobro(mesa)
  return { s: conPrecios(s, mesa), mesa, cobro, metodo, cliente, billetes, recibido }
}

/**
 * Llegó el pago: se anota lo que se tomó, en el turno en que se tomó, y se ve cómo está la cuenta ahora. Si no falta nada se
 * cierra; si entró algo, sigue abierta. `n`: dónde está hoy esa cuenta. La mesa pudo mudarse mientras tanto: se sigue a la
 * cuenta, no a su número.
 */
export function terminarCobro({ s, mesa, cobro, metodo, cliente, billetes }: Toma, n = sesion().cobrando?.mesa ?? mesa) {
  const folio = cobrarParte(n, cobro, metodo, cliente, s.turno?.folio, lineasDe(s, mesa), billetes)
  const { falta, deMas, sobra } = cobroDe(sesion(), n, cobro.ajuste)
  const habia = new Map(lineasDe(s, mesa).map((l) => [l.id, l.cantidad]))
  // Lo que entró y no cuesta tampoco se pierde: todavía hay que mandarlo a cocina. Y lo que pidió la mesa nunca se cierra sin salir.
  const porEnviar = lineasDe(sesion(), n).some((l) => !l.enviada && (l.cantidad > (habia.get(l.id) ?? 0) || (l.aparte && !platillo(l.platillo).agotado)))
  const abierta = !cobro.ultima || falta > 0 || porEnviar
  const pase = abierta ? undefined : cuentaPagada(sesion(), n, folio)
  if (!abierta) cobrarMesa(n)
  return { folio, mesa: n, falta, deMas, sobra: abierta ? 0 : sobra, abierta, pase }
}
