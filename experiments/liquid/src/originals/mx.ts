// Morphiq Originals · datos y formatos de México para los mockups (POS, CRM, apps).
// Todo en es-MX: pesos con Intl, IVA del 16 %, horas de 24 h. Negocios y personas inventados, con
// nombres y precios creíbles.

/** El IVA general en México. */
export const IVA = 0.16

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pesosRedondos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
const compactos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1 })
const horas = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const dias = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })

/** Redondea a centavos. */
export const centavos = (n: number) => Math.round(n * 100) / 100

/** $1,234.50 (con centavos). `redondo`: $1,235. */
export const mxn = (n: number, redondo = false) => (redondo ? pesosRedondos : pesos).format(n)

/** $1.2 k, $184.5 k, $3.4 M (formato compacto de es-MX): para tableros. */
export const mxnCorto = (n: number) => compactos.format(n)

/** Subtotal, IVA y total a partir del subtotal (precios sin IVA). */
export function conIva(subtotal: number) {
  const iva = centavos(subtotal * IVA)
  return { subtotal: centavos(subtotal), iva, total: centavos(subtotal + iva) }
}

/** Desglosa un precio que ya incluye IVA (como se exhibe en mostrador). */
export function desglose(total: number) {
  const subtotal = centavos(total / (1 + IVA))
  return { subtotal, iva: centavos(total - subtotal), total: centavos(total) }
}

/** 13:05 (24 h). */
export const hora = (d: Date = new Date()) => horas.format(d)

/** 9 dic. */
export const dia = (d: Date = new Date()) => dias.format(d)

/** Negocios de ejemplo (inventados). */
export const NEGOCIOS = [
  { nombre: 'Café Tlacuache', giro: 'Cafetería', ciudad: 'Ciudad de México' },
  { nombre: 'Taquería Los Cuates', giro: 'Taquería', ciudad: 'Guadalajara' },
  { nombre: 'Panadería La Espiga', giro: 'Panadería', ciudad: 'Puebla' },
  { nombre: 'Abarrotes Doña Lupe', giro: 'Abarrotes', ciudad: 'Monterrey' },
  { nombre: 'Florería Xóchitl', giro: 'Florería', ciudad: 'Oaxaca' },
  { nombre: 'Ferretería El Tornillo', giro: 'Ferretería', ciudad: 'Querétaro' },
  { nombre: 'Mezcalería Tres Lunas', giro: 'Bar', ciudad: 'Mérida' },
] as const

/** Personas de ejemplo (inventadas) para clientes, prospectos y cajeros. */
export const PERSONAS = [
  { nombre: 'Mariana Torres', empresa: 'Grupo Alameda', puesto: 'Directora de compras' },
  { nombre: 'Luis Ángel Ramírez', empresa: 'Distribuidora Sierra Madre', puesto: 'Gerente regional' },
  { nombre: 'Fernanda Ochoa', empresa: 'Clínica Santa Fe', puesto: 'Administradora' },
  { nombre: 'Jorge Castañeda', empresa: 'Constructora Valle Alto', puesto: 'Socio' },
  { nombre: 'Ximena Robles', empresa: 'Hotel Casa Jacaranda', puesto: 'Gerente general' },
  { nombre: 'Diego Hernández', empresa: 'Café Tlacuache', puesto: 'Cajero' },
  { nombre: 'Valeria Méndez', empresa: 'Estudio Pátzcuaro', puesto: 'Fundadora' },
  { nombre: 'Rodrigo Salinas', empresa: 'Logística del Bajío', puesto: 'Director de operaciones' },
] as const

/** Productos de una cafetería, con precio de mostrador (IVA incluido). */
export const PRODUCTOS = [
  { id: 'olla', nombre: 'Café de olla', precio: 42, nota: 'Canela y piloncillo' },
  { id: 'americano', nombre: 'Americano', precio: 38, nota: 'Chiapas, 12 oz' },
  { id: 'capuchino', nombre: 'Capuchino', precio: 55, nota: 'Leche entera o de avena' },
  { id: 'concha', nombre: 'Concha de vainilla', precio: 22, nota: 'Recién horneada' },
  { id: 'chilaquiles', nombre: 'Chilaquiles verdes', precio: 118, nota: 'Con pollo y crema' },
  { id: 'horchata', nombre: 'Agua de horchata', precio: 35, nota: '500 ml' },
] as const

/** Iniciales para un avatar, del primer nombre y el último apellido: «Mariana Torres» → «MT», «Luis Ángel Ramírez» → «LR». */
export function iniciales(nombre: string) {
  const partes = nombre.split(/\s+/).filter(Boolean)
  const elegidas = partes.length > 1 ? [partes[0], partes[partes.length - 1]] : partes
  return elegidas.map((p) => p[0]?.toUpperCase() ?? '').join('')
}
