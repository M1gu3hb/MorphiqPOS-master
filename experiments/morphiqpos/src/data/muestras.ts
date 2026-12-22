// Datos de ejemplo de las piezas de superficie y contenido de Componentes (barra de íconos, pila, carrusel,
// avatares, servicios, recibo, sugerencias, panal y métricas). Todo es inventado, con pesos mexicanos e IVA incluido.

import type { Categoria } from './menu'

export const IVA = 0.16

// ─── Meseros del turno ──────────────────────────────────────────────────────
// Los cinco primeros son los de data/restaurante.ts; los demás son los que se pueden sumar con «+».
export const TURNO = [
  { nombre: 'Itzel Ramírez', iniciales: 'IR', cat: 'brasa' },
  { nombre: 'Ramiro Cárdenas', iniciales: 'RC', cat: 'mar' },
  { nombre: 'Miguel Solís', iniciales: 'MS', cat: 'entradas' },
  { nombre: 'Emiliano Ortega', iniciales: 'EO', cat: 'tacos' },
  { nombre: 'Paola Méndez', iniciales: 'PM', cat: 'postres' },
  { nombre: 'Joaquín Villaseñor', iniciales: 'JV', cat: 'bebidas' },
  { nombre: 'Xóchitl Ibarra', iniciales: 'XI', cat: 'brasa' },
  { nombre: 'Mauricio Tello', iniciales: 'MT', cat: 'mar' },
] as const satisfies readonly { nombre: string; iniciales: string; cat: Categoria }[]

// ─── Pila: lo que dejó el día ───────────────────────────────────────────────
export const RESUMEN_DIA = [
  { id: 'ventas', etiqueta: 'Ventas', titulo: 'Vas 12 % arriba de un jueves normal', texto: 'La cena empezó temprano: a las 19 h ya llevas $46,800 y falta el pico de las 21 h.' },
  { id: 'cocina', etiqueta: 'Cocina', titulo: 'La brasa tarda 3 minutos de más', texto: 'Los tacos de rib eye salen en 14 min en promedio; la meta es 11. Conviene avisar a la parrilla.' },
  { id: 'propinas', etiqueta: 'Propinas', titulo: 'La propina promedio subió a 16 %', texto: 'Itzel y Ramiro concentran la mitad. En la terraza se deja menos que en el salón.' },
  { id: 'mesas', etiqueta: 'Salón', titulo: 'Tres mesas ya pidieron la cuenta', texto: 'Las mesas 3, 11 y 19. Si se liberan en 10 minutos entra la reservación de las 20:30.' },
  { id: 'inventario', etiqueta: 'Inventario', titulo: 'Quedan 6 porciones de pulpo', texto: 'Al ritmo de hoy se acaban antes de las 21 h. Se puede marcar como «por agotarse» en la carta.' },
] as const

// ─── Carrusel: platillos del día ────────────────────────────────────────────
export const DEL_DIA = [
  { id: 'rib', cat: 'brasa', nombre: 'Tacos de rib eye', nota: 'A la brasa, con cebolla asada y salsa macha.', precio: 225, tiempo: '14 min' },
  { id: 'aguachile', cat: 'mar', nombre: 'Aguachile negro', nota: 'Camarón crudo, limón y salsa de chile negro.', precio: 268, tiempo: '9 min' },
  { id: 'esquites', cat: 'entradas', nombre: 'Esquites con chicatana', nota: 'Elote tierno y mayonesa de hormiga.', precio: 118, tiempo: '7 min' },
  { id: 'flan', cat: 'postres', nombre: 'Flan de cajeta', nota: 'Con sal de mar y nuez caramelizada.', precio: 96, tiempo: '3 min' },
  { id: 'mezcal', cat: 'bebidas', nombre: 'Paloma de mezcal', nota: 'Toronja, sal de gusano y espuma de limón.', precio: 145, tiempo: '4 min' },
] as const satisfies readonly { id: string; cat: Categoria; nombre: string; nota: string; precio: number; tiempo: string }[]

// ─── Servicios contratados ──────────────────────────────────────────────────
export const SERVICIOS = [
  { id: 'terminal', nombre: 'Terminal de cobro', plan: 'Plan Mostrador', precio: 899, cargo: '15 de diciembre', estado: 'activo' },
  { id: 'cfdi', nombre: 'Facturación electrónica', plan: 'Hasta 300 facturas al mes', precio: 349, cargo: '2 de enero', estado: 'activo' },
  { id: 'linea', nombre: 'Pedidos en línea', plan: 'Plan Reparto', precio: 1290, cargo: 'Pausado desde el 1 de diciembre', estado: 'pausado' },
] as const

// ─── Recibo ─────────────────────────────────────────────────────────────────
/** El ticket de muestra: el de los mockups de la marca (sin mesero, propina ni forma de pago). */
export const TICKET = {
  folio: '0142',
  mesa: 5,
  fecha: '21/12/2026 14:08',
  lineas: [
    { cant: 2, nombre: 'Tacos al pastor', total: 156 },
    { cant: 1, nombre: 'Pozole rojo', total: 145 },
    { cant: 1, nombre: 'Guacamole', total: 95 },
    { cant: 2, nombre: 'Agua de jamaica', total: 84 },
    { cant: 1, nombre: 'Flan de la casa', total: 68 },
  ],
} as const

export function totalesTicket(t: { lineas: readonly { total: number }[] } = TICKET) {
  const total = t.lineas.reduce((s, l) => s + l.total, 0)
  const subtotal = Math.round((total / (1 + IVA)) * 100) / 100
  return { subtotal, iva: Math.round((total - subtotal) * 100) / 100, total }
}

// ─── Sugerencias para una mesa ──────────────────────────────────────────────
export const SUGERENCIAS = [
  { id: 'flan', cat: 'postres', nombre: 'Flan de cajeta', precio: 96, agotado: false },
  { id: 'mezcal', cat: 'bebidas', nombre: 'Mezcal espadín', precio: 130, agotado: false },
  { id: 'guac', cat: 'entradas', nombre: 'Guacamole con chapulín', precio: 142, agotado: false },
  { id: 'pulpo', cat: 'mar', nombre: 'Pulpo zarandeado', precio: 395, agotado: true },
  { id: 'tuetano', cat: 'brasa', nombre: 'Tuétano asado', precio: 245, agotado: false },
] as const satisfies readonly { id: string; cat: Categoria; nombre: string; precio: number; agotado: boolean }[]

// ─── Panal: ocupación del salón por zona y hora (porcentaje) ────────────────
export const HORAS_PANAL = [14, 15, 16, 17, 18, 19, 20, 21] as const
export const ZONAS_PANAL = ['Terraza', 'Salón', 'Barra', 'Patio', 'Privado'] as const
export const OCUPACION: readonly (readonly number[])[] = [
  [38, 22, 10, 18, 46, 78, 92, 84],
  [64, 41, 24, 33, 70, 94, 100, 88],
  [30, 26, 20, 28, 52, 72, 86, 90],
  [18, 12, 8, 14, 36, 58, 74, 62],
  [0, 0, 0, 25, 25, 50, 100, 75],
]

// ─── Métricas ───────────────────────────────────────────────────────────────
export const VENTA_SEMANA = { valor: 344280.5, cambio: 0.081, datos: [51240, 38915, 41307, 44862, 58430, 62140, 47386.5], textos: ['Lunes · $51,240', 'Martes · $38,915', 'Miércoles · $41,307', 'Jueves · $44,862', 'Viernes · $58,430', 'Sábado · $62,140', 'Domingo · $47,386'], marcas: ['L', 'M', 'M', 'J', 'V', 'S', 'D'] } as const
export const COMENSALES = { valor: 412, cambio: -0.034, datos: [38, 52, 47, 61, 58, 74, 82, 64, 49, 71] } as const
