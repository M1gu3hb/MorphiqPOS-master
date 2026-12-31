import { cuadra, DENOMINACIONES, nombreDe, type Metodo } from './caja'

// CUÁNTOS BILLETES Y MONEDAS HAY DE CADA UNO: al contar el cajón, al recibir un pago y al dar el cambio. Todo en centavos
// enteros. Lo que no se sabe no se inventa: un pago sin anotar se queda sin anotar, y el corte lo dice.

/** Cuántas hay de cada una, por su valor en pesos. La que no está: ninguna. */
export type Piezas = Readonly<Record<number, number>>
/** Lo que entró al cajón y lo que salió de cambio en un cobro en efectivo. */
export type Billetes = Readonly<{ entra: Piezas; sale: Piezas }>

/** Más de una sola no caben en un cajón. */
const TOPE = 999
const c = (pesos: number) => Math.round(pesos * 100)
export const NINGUNA: Piezas = {}

export const valeEn = (p: Piezas) => DENOMINACIONES.reduce((t, d) => t + c(d.valor) * (p[d.valor] ?? 0), 0) / 100
export const cuantasSon = (p: Piezas) => DENOMINACIONES.reduce((t, d) => t + (p[d.valor] ?? 0), 0)
/** Deja `n` de esa. Con cero se quita. */
export function conPieza(p: Piezas, valor: number, n: number): Piezas {
  const { [valor]: _, ...resto } = p
  const quedan = Math.min(TOPE, Math.max(0, Math.trunc(n)))
  return quedan ? { ...resto, [valor]: quedan } : resto
}

/** Las de varios, sumadas. */
export const juntas = (son: readonly Piezas[]): Piezas => Object.fromEntries(DENOMINACIONES.map((d) => [d.valor, son.reduce((t, p) => t + (p[d.valor] ?? 0), 0)] as const).filter(([, n]) => n > 0))

/** Con las menos piezas, de la mayor a la menor. Lo que no llega a la moneda más chica se queda fuera. */
export function repartir(monto: number, soloBilletes = false): Piezas {
  let falta = Math.max(0, c(monto))
  const van: Record<number, number> = {}
  for (const d of DENOMINACIONES) {
    if (soloBilletes && d.tipo !== 'billete') continue
    const n = Math.min(TOPE, Math.floor(falta / c(d.valor)))
    if (!n) continue
    van[d.valor] = n
    falta -= n * c(d.valor)
  }
  return van
}
/** Con qué pagaron. Sólo se propone si sale en puros billetes: lo exacto con monedas no se adivina. */
export function loQueDieron(recibido: number): Piezas {
  const van = repartir(recibido, true)
  return c(valeEn(van)) === c(recibido) ? van : NINGUNA
}

/** Cuánto de más (o de menos) se dio de cambio. Cero si la diferencia es de centavos que nadie puede dar. */
export function deMasEnElCambio(sale: Piezas, cambio: number): number {
  const dif = (c(valeEn(sale)) - c(cambio)) / 100
  return cuadra(dif) ? 0 : dif
}

/** «1 de $500 y 2 de $20». */
export function enPalabras(p: Piezas): string {
  const van = DENOMINACIONES.filter((d) => p[d.valor]).map((d) => `${p[d.valor]} de ${nombreDe(d)}`)
  return van.length > 1 ? `${van.slice(0, -1).join(', ')} y ${van.at(-1)}` : (van[0] ?? '')
}

type Cobro = Readonly<{ folio: string; metodo: Metodo; total: number; propina: number; cancelado?: unknown; billetes?: Billetes }>
export type Anotado = Readonly<{
  /** Lo que quedó en el cajón de cada una. Puede ser menos que cero: se dio de cambio lo que ya estaba. */
  piezas: Piezas
  /** Todas las que entraron y las que salieron de cada una, aunque ya no quede ninguna. Sólo con el motor. */
  movidas?: Readonly<{ entraron: Piezas; salieron: Piezas }>
  /** Lo que valen juntas. */
  vale: number
  cobros: number
  /** Los que dieron otro cambio del que tocaba, y cuánto le faltó (o sobró) al cajón por eso. */
  mal: readonly Readonly<{ folio: string; monto: number }>[]
}>
/** Lo anotado en los cobros en efectivo de un turno. `null`: nadie anotó nada, y no hay nada que decir. */
export function loAnotado(cobros: readonly Cobro[]): Anotado | null {
  const suyos = cobros.flatMap((p) => (p.metodo === 'efectivo' && !p.cancelado && p.billetes ? [{ ...p, ...p.billetes }] : []))
  if (!suyos.length) return null
  const pares = DENOMINACIONES.map(({ valor }) => [valor, suyos.reduce((t, x) => t + (x.entra[valor] ?? 0) - (x.sale[valor] ?? 0), 0)] as const)
  const piezas: Piezas = Object.fromEntries(pares.filter(([, n]) => n !== 0))
  const mal = suyos.flatMap(({ folio, total, propina, entra, sale }) => {
    const monto = (c(valeEn(entra)) - c(valeEn(sale)) - c(total) - c(propina)) / 100
    return cuadra(monto) ? [] : [{ folio, monto }]
  })
  return { piezas, vale: valeEn(piezas), cobros: suyos.length, mal }
}
