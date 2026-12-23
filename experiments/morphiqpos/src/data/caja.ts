import { DIAS } from './restaurante'

// La caja de ejemplo de MorphiqPOS a la hora del corte. Todo cuadra: los tres métodos suman la venta del día y el
// efectivo esperado sale de los movimientos.

export type Metodo = 'efectivo' | 'tarjeta' | 'transferencia'

export const METODOS: Record<Metodo, { nombre: string }> = {
  efectivo: { nombre: 'Efectivo' },
  tarjeta: { nombre: 'Tarjeta' },
  transferencia: { nombre: 'Transferencia' },
}

/** Lo vendido hoy por método (suma DIAS.hoy.venta). */
export const VENTA_POR_METODO: Record<Metodo, number> = { tarjeta: 29379.5, efectivo: 12794.5, transferencia: 5212.5 }

export const TURNO = { cajera: 'Miguel Solís', abrio: '13:00', folio: 'MP-C-0213' } as const

/** Lo que ya llevaba vendido un turno del ejemplo al abrir la página. */
export type CifrasDelTurno = { venta: Record<Metodo, number>; tickets: number; propinas: number }
export const SIN_CIFRAS: CifrasDelTurno = { venta: { tarjeta: 0, efectivo: 0, transferencia: 0 }, tickets: 0, propinas: 0 }
export const CIFRAS_EJEMPLO: Record<'hoy' | 'ayer', CifrasDelTurno> = {
  hoy: { venta: VENTA_POR_METODO, tickets: DIAS.hoy.tickets, propinas: DIAS.hoy.propinas },
  /** Suma DIAS.ayer.venta. */
  ayer: { venta: { tarjeta: 38526.5, efectivo: 16778.5, transferencia: 6835 }, tickets: DIAS.ayer.tickets, propinas: DIAS.ayer.propinas },
}

/** Quién tiene las demás cajas en el ejemplo, desde qué hora y en qué aparato. */
export const OTROS_TURNOS = [
  { quien: 'Ramiro Cárdenas', abrio: '13:20', donde: 'Terminal 3', folio: 'MP-C-0210' },
  { quien: 'Itzel Ramírez', abrio: '13:00', donde: 'Terminal 2', folio: 'MP-C-0212' },
  { quien: 'Tomás Aguilar', abrio: '12:30', donde: 'Tablet de la terraza', folio: 'MP-C-0211' },
  { quien: 'Paola Méndez', abrio: '13:45', donde: 'Tablet 2', folio: 'MP-C-0209' },
] as const

/** Lo que entró y salió del cajón además de las ventas. */
export const MOVIMIENTOS_CAJA: readonly { hora: string; concepto: string; monto: number }[] = [
  { hora: '13:00', concepto: 'Fondo inicial', monto: 2000 },
  { hora: '16:25', concepto: 'Pago a proveedor (hielo)', monto: -380 },
  { hora: '17:10', concepto: 'Retiro parcial a la caja fuerte', monto: -3000 },
]

/**
 * Los últimos tickets del turno de ejemplo. Su venta ya va dentro de VENTA_POR_METODO: se enlistan para verlos y, si
 * hace falta, cancelarlos (entonces sí se restan).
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
export const MOTIVOS_TICKET = ['Mesa equivocada', 'Otro método de pago', 'Cobro duplicado', 'Reclamo del cliente'] as const
export const CONCEPTOS_SALIDA = ['Pago a proveedor', 'Retiro a la caja fuerte', 'Compra de emergencia', 'Propinas pagadas'] as const
export const CONCEPTOS_ENTRADA = ['Cambio en monedas', 'Reposición de fondo', 'Anticipo de evento'] as const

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
export const CONTEO_INICIAL: Record<number, number> = { 1000: 4, 500: 9, 200: 8, 100: 9, 50: 5, 20: 6, 10: 2, 5: 2, 2: 3, 1: 4, 0.5: 1 }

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
