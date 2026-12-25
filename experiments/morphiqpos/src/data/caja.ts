import { DIAS, mxn } from './restaurante'

// La caja de ejemplo de MorphiqPOS a la hora del corte. Todo cuadra: los tres métodos suman la venta del día y el
// efectivo esperado sale de los movimientos.

/** Cómo se pagó, en el orden en que se lee. De aquí salen Corte y Ventas: agregar una forma es un renglón. */
export const METODOS = {
  tarjeta: { nombre: 'Tarjeta' },
  efectivo: { nombre: 'Efectivo' },
  transferencia: { nombre: 'Transferencia' },
} as const satisfies Record<string, { nombre: string }>
export type Metodo = keyof typeof METODOS
export const LOS_METODOS = Object.keys(METODOS) as readonly Metodo[]
/** Una cifra por forma de pago. */
export const porMetodo = (de: (m: Metodo) => number) => Object.fromEntries(LOS_METODOS.map((m) => [m, de(m)])) as Record<Metodo, number>
const conCero = (v: Partial<Record<Metodo, number>>) => porMetodo((m) => v[m] ?? 0)

/** Lo vendido hoy por método (suma DIAS.hoy.venta). */
export const VENTA_POR_METODO = conCero({ tarjeta: 29379.5, efectivo: 12794.5, transferencia: 5212.5 })
/** Las propinas de hoy por método (suman DIAS.hoy.propinas). */
const PROPINAS_POR_METODO = conCero({ tarjeta: 3232, efectivo: 1407.5, transferencia: 573 })

export const TURNO = { cajera: 'Miguel Solís', abrio: '13:00', folio: 'MP-C-0213' } as const

/** Lo que ya llevaba vendido un turno del ejemplo al abrir la página. */
export type CifrasDelTurno = { venta: Record<Metodo, number>; propinas: Record<Metodo, number>; tickets: number }
export const SIN_CIFRAS: CifrasDelTurno = { venta: conCero({}), propinas: conCero({}), tickets: 0 }
export const CIFRAS_EJEMPLO: Record<'hoy' | 'ayer', CifrasDelTurno> = {
  hoy: { venta: VENTA_POR_METODO, propinas: PROPINAS_POR_METODO, tickets: DIAS.hoy.tickets },
  /** Suman DIAS.ayer.venta y DIAS.ayer.propinas. */
  ayer: { venta: conCero({ tarjeta: 38526.5, efectivo: 16778.5, transferencia: 6835 }), propinas: conCero({ tarjeta: 4160.9, efectivo: 1812, transferencia: 738.2 }), tickets: DIAS.ayer.tickets },
}

/** Quién tiene las demás cajas en el ejemplo, desde qué hora y en qué aparato. */
export const OTROS_TURNOS = [
  { quien: 'Ramiro Cárdenas', abrio: '13:20', donde: 'Terminal 3', folio: 'MP-C-0210' },
  { quien: 'Itzel Ramírez', abrio: '13:00', donde: 'Terminal 2', folio: 'MP-C-0212' },
  { quien: 'Tomás Aguilar', abrio: '12:30', donde: 'Tablet de la terraza', folio: 'MP-C-0211' },
  { quien: 'Paola Méndez', abrio: '13:45', donde: 'Tablet 2', folio: 'MP-C-0209' },
] as const

/** Lo que cobra el banco por la terminal del ejemplo: 3.5 %. Un negocio de verdad escribe la suya. */
export const COMISION_EJEMPLO = 350

/** Lo que entró y salió del cajón además de las ventas. */
export const MOVIMIENTOS_CAJA: readonly { hora: string; concepto: string; monto: number }[] = [
  { hora: '13:00', concepto: 'Fondo inicial', monto: 2000 },
  { hora: '16:25', concepto: 'Pago a proveedor (hielo)', monto: -380 },
  { hora: '17:10', concepto: 'Retiro parcial a la caja fuerte', monto: -3000 },
]

/**
 * Los últimos tickets del turno de ejemplo. Su venta y su propina ya van dentro de las de hoy: se enlistan para verlos y,
 * si hace falta, cancelarlos (entonces sí se restan).
 */
export const TICKETS_EJEMPLO: readonly { folio: string; hora: string; mesa: number; metodo: Metodo; total: number; propina: number }[] = [
  { folio: 'MP-4176', hora: '18:52', mesa: 9, metodo: 'tarjeta', total: 1284.5, propina: 128.5 },
  { folio: 'MP-4177', hora: '19:04', mesa: 4, metodo: 'efectivo', total: 742, propina: 74 },
  { folio: 'MP-4178', hora: '19:11', mesa: 13, metodo: 'tarjeta', total: 2136, propina: 320.5 },
  { folio: 'MP-4179', hora: '19:23', mesa: 22, metodo: 'transferencia', total: 918.5, propina: 92 },
  { folio: 'MP-4180', hora: '19:36', mesa: 16, metodo: 'efectivo', total: 1260, propina: 126 },
]

// ─── Por qué ────────────────────────────────────────────────────────────────
// Un descuento, una cortesía, una cancelación y un movimiento del cajón siempre llevan su porqué: es lo que la dueña
// lee después en los reportes. Son los de siempre, a un toque; no se escribe nada.

export const MOTIVOS_DESCUENTO = ['Cumpleaños', 'Cliente frecuente', 'Promoción del día', 'Tardó la comida', 'Personal'] as const
export const MOTIVOS_CORTESIA = ['Cortesía de la casa', 'Cumpleaños', 'Compensar un error', 'Invitado de la casa'] as const
export const MOTIVOS_CANCELAR = ['Cambió de opinión', 'Error al capturar', 'Tardó demasiado', 'Salió mal de cocina'] as const
export const MOTIVOS_REABRIR = ['Conté mal', 'Faltó un movimiento', 'Un cobro quedó mal', 'Se cerró antes de tiempo'] as const
export const MOTIVOS_TICKET = ['Mesa equivocada', 'Otro método de pago', 'Cobro duplicado', 'Reclamo del cliente'] as const
/** Los que llevan su propia regla: la propina que se le entrega al equipo, lo que se guarda en la caja fuerte y el cambio que se mete. */
export const PROPINAS_PAGADAS = 'Propinas pagadas'
export const RETIRO = 'Retiro a la caja fuerte'
/** Lo que se compra con dinero del cajón: con proveedor o de emergencia. */
export const GASTOS: readonly string[] = ['Pago a proveedor', 'Compra de emergencia']
export const CAMBIO = 'Cambio en monedas'
export const CONCEPTOS_SALIDA = ['Pago a proveedor', RETIRO, 'Compra de emergencia', PROPINAS_PAGADAS] as const
export const CONCEPTOS_ENTRADA = [CAMBIO, 'Reposición de fondo', 'Anticipo de evento'] as const

/** Arriba de este porcentaje, un descuento lo autoriza gerencia. Las cortesías y las cancelaciones, siempre. */
export const TOPE_DESCUENTO = 10

export type Denominacion = { valor: number; tipo: 'billete' | 'moneda' }

export const DENOMINACIONES: readonly Denominacion[] = [
  { valor: 1000, tipo: 'billete' },
  { valor: 500, tipo: 'billete' },
  { valor: 200, tipo: 'billete' },
  { valor: 100, tipo: 'billete' },
  { valor: 50, tipo: 'billete' },
  { valor: 20, tipo: 'billete' },
  { valor: 10, tipo: 'moneda' },
  { valor: 5, tipo: 'moneda' },
  { valor: 2, tipo: 'moneda' },
  { valor: 1, tipo: 'moneda' },
  { valor: 0.5, tipo: 'moneda' },
]

/** El primer conteo de quien lleva la caja: le faltan cuatro pesos. */
export const CONTEO_INICIAL: Record<number, number> = { 1000: 5, 500: 9, 200: 10, 100: 9, 50: 5, 20: 6, 10: 2, 5: 3, 2: 4, 1: 4, 0.5: 2 }

/** La moneda más chica que se cuenta: cincuenta centavos. */
const LA_MAS_CHICA = Math.min(...DENOMINACIONES.map((d) => d.valor))
/** El cajón cuadra aunque la diferencia sea de centavos que nadie puede contar. La exacta se guarda y sale en el papel. */
export const cuadra = (diferencia: number) => Math.round(Math.abs(diferencia) * 100) < LA_MAS_CHICA * 100

const enCentavos = (n: number) => Math.round(n * 100)
/**
 * En qué se reparte lo contado, en este orden: las propinas en efectivo que se le deben al equipo (`debe`), el fondo de mañana y,
 * lo que sobre, al banco. Las tres partes suman lo contado, y ninguna es más de lo que hay.
 */
export function paraManana(fondo: number, contado: number, debe: number): Readonly<{ alEquipo: number; seQueda: number; alBanco: number; faltaAlEquipo: number; falta: number }> {
  const alEquipo = Math.min(debe, contado)
  const resto = enCentavos(contado - alEquipo) / 100
  const seQueda = Math.min(fondo, resto)
  return { alEquipo, seQueda, alBanco: enCentavos(resto - seQueda) / 100, faltaAlEquipo: enCentavos(debe - alEquipo) / 100, falta: enCentavos(fondo - seQueda) / 100 }
}
/**
 * Por qué ese dinero no puede salir del cajón, o `null`. `hay`: lo que debe haber. `debe`: lo que falta por entregar de
 * propinas; dar de más sería un préstamo.
 */
export function noPuedeSalir(concepto: string, monto: number, { hay, debe }: Readonly<{ hay: number; debe: number }>): string | null {
  if (concepto === PROPINAS_PAGADAS && enCentavos(monto) > enCentavos(debe)) return debe > 0 ? `De propinas se deben ${mxn(debe)}` : 'No se deben propinas'
  return enCentavos(monto) > enCentavos(hay) ? `En el cajón debe haber ${mxn(hay)}` : null
}

export const nombreDe = (d: Denominacion) => (d.valor < 1 ? '50 ¢' : `$${d.valor.toLocaleString('es-MX')}`)

/** Los billetes que un cliente daría para pagar `total`: el justo hacia arriba y los redondos que siguen. */
export function billetesPara(total: number) {
  const opciones = new Set<number>()
  for (const paso of [50, 100, 200, 500, 1000]) {
    const arriba = Math.ceil(total / paso) * paso
    if (arriba > total) opciones.add(arriba)
  }
  return [...opciones].sort((a, b) => a - b).slice(0, 4)
}
