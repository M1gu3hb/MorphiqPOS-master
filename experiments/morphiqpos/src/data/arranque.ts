import { LARGO_PIN, nombreLimpio, type Rol } from './personal'

// EL PRIMER ARRANQUE (P30): de un negocio vacío a la primera venta. Cada paso trae lo obvio ya puesto; se entra a cualquiera, se
// deja a medias y se sigue después. Reglas sueltas, sin pantalla. El dinero va en centavos enteros.
// La firma del motor es D:\mpos-tmp\equipo\firmas\P30.ts.

export const PASOS_ARRANQUE = ['negocio', 'carta', 'mesas', 'gente', 'practica'] as const
export type PasoArranque = (typeof PASOS_ARRANQUE)[number]
export const NOMBRE_PASO: Record<PasoArranque, string> = { negocio: 'Nombre', carta: 'Carta', mesas: 'Mesas', gente: 'Gente', practica: 'Practicar' }

/** Lo que llega a la maqueta con cada paso (los `id` de sus objetos). */
export const LLEGA_CON: Record<PasoArranque, readonly string[]> = {
  negocio: ['negocio'],
  carta: ['cocina', 'insumos'],
  mesas: ['salon', 'portal'],
  gente: ['personas'],
  practica: ['cobro', 'ticket', 'cajas', 'aparatos', 'avisos', 'datos', 'apariencia'],
}

export type Propuesto = Readonly<{ nombre: string; categoria: string; centavos: number }>
export type GiroId = 'tacos' | 'cafe' | 'mariscos' | 'casera' | 'pizza' | 'bar'
const de = (categoria: string, ...lista: readonly (readonly [string, number])[]): readonly Propuesto[] => lista.map(([nombre, pesos]) => ({ nombre, categoria, centavos: pesos * 100 }))
/** Una carta corta por lo que venden: se quita lo que no va y se corrigen los precios. */
export const GIROS: Record<GiroId, Readonly<{ nombre: string; carta: readonly Propuesto[] }>> = {
  tacos: { nombre: 'Tacos', carta: [...de('Tacos', ['Taco al pastor', 22], ['Taco de bistec', 25], ['Taco de suadero', 25], ['Gringa', 68], ['Quesadilla', 45]), ...de('Bebidas', ['Agua fresca', 30], ['Refresco', 28], ['Cerveza', 45])] },
  cafe: { nombre: 'Café', carta: [...de('Café', ['Café americano', 42], ['Capuchino', 58], ['Latte', 62], ['Chocolate', 60]), ...de('Pan', ['Concha', 28], ['Croissant', 48], ['Rebanada de pastel', 78]), ...de('Bebidas', ['Agua mineral', 38])] },
  mariscos: { nombre: 'Mariscos', carta: [...de('Fríos', ['Aguachile', 189], ['Ceviche', 165], ['Coctel de camarón', 172]), ...de('Calientes', ['Pescado zarandeado', 320], ['Camarones al ajo', 245], ['Taco de pescado', 48]), ...de('Bebidas', ['Limonada', 45], ['Cerveza', 50])] },
  casera: { nombre: 'Comida casera', carta: [...de('Comida', ['Comida corrida', 110], ['Enchiladas', 125], ['Milanesa', 135], ['Chile relleno', 128]), ...de('Desayunos', ['Chilaquiles', 105], ['Huevos al gusto', 88]), ...de('Bebidas', ['Agua del día', 30], ['Café de olla', 35])] },
  pizza: { nombre: 'Pizza', carta: [...de('Pizzas', ['Margarita', 165], ['Pepperoni', 185], ['Hawaiana', 185], ['Cuatro quesos', 210]), ...de('Entradas', ['Pan de ajo', 75], ['Ensalada', 98]), ...de('Bebidas', ['Refresco', 32], ['Copa de vino', 110])] },
  bar: { nombre: 'Bar', carta: [...de('Cocteles', ['Margarita', 135], ['Mezcalita', 145], ['Mojito', 130], ['Paloma', 120]), ...de('Cervezas', ['Cerveza', 55], ['Cerveza artesanal', 95]), ...de('Para picar', ['Papas', 85], ['Alitas', 155])] },
}
export const GIRO_IDS = Object.keys(GIROS) as readonly GiroId[]

export const TOPE_MESAS = 60
export const MESAS_PROPUESTAS = 8
export const TOPE_PRECIO = 9_999_900
export const TOPE_PLATILLOS = 40
/** En el orden en que se necesitan. Quien arranca ya es gerencia. */
export const PUESTOS_ARRANQUE: readonly Rol[] = ['mesero', 'caja', 'cocina']

export type Integrante = Readonly<{ id: string; nombre: string; rol: Rol; pin: string }>
export type Arranque = Readonly<{
  nombre: string
  giro: GiroId | null
  platillos: readonly Propuesto[]
  /** `null`: todavía no se dice. 0: sólo mostrador. */
  mesas: number | null
  gente: readonly Integrante[]
  saltados: readonly PasoArranque[]
  practico: boolean
}>
export const VACIO: Arranque = { nombre: '', giro: null, platillos: [], mesas: null, gente: [], saltados: [], practico: false }

/** Sale de lo que hay, no de una marca. */
export function hecho(a: Arranque, p: PasoArranque): boolean {
  if (p === 'negocio') return a.nombre.trim().length > 1
  if (p === 'carta') return a.platillos.length > 0
  if (p === 'mesas') return a.mesas !== null
  if (p === 'gente') return a.gente.length > 0
  return a.practico
}
export const resuelto = (a: Arranque, p: PasoArranque) => hecho(a, p) || a.saltados.includes(p)
/** Con carta ya se puede vender: mesas y gente pueden venir después. */
export const puedeVender = (a: Arranque) => hecho(a, 'carta')
/** Dónde seguir: lo primero que falta. Todo listo, la práctica. */
export const sigue = (a: Arranque): PasoArranque => PASOS_ARRANQUE.find((p) => !resuelto(a, p)) ?? 'practica'
/** Lo que todavía no está en la maqueta. De puro mostrador, sin mesa. `ya`: lo que llegó a media práctica. */
export const faltanEnLaMaqueta = (a: Arranque, ya: readonly string[] = []): readonly string[] =>
  [...PASOS_ARRANQUE.flatMap((p) => (hecho(a, p) ? [] : LLEGA_CON[p])), ...(a.mesas === 0 ? ['salon'] : [])].filter((id) => !ya.includes(id))

export const cuantos = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`)
export function diceDe(a: Arranque, p: PasoArranque): string {
  if (!hecho(a, p)) return a.saltados.includes(p) ? 'Después' : ''
  if (p === 'negocio') return a.nombre.trim()
  if (p === 'carta') return cuantos(a.platillos.length, 'platillo', 'platillos')
  if (p === 'mesas') return a.mesas === 0 ? 'Sólo mostrador' : cuantos(a.mesas!, 'mesa', 'mesas')
  if (p === 'gente') return cuantos(a.gente.length, 'persona', 'personas')
  return 'Lista'
}
/** Lo que falta para vender, en una línea. */
export function cuantoFalta(a: Arranque): string {
  if (a.practico) return 'Ya puedes abrir.'
  if (!puedeVender(a)) return hecho(a, 'negocio') ? 'Falta la carta para poder vender.' : 'Con el nombre y la carta ya puedes vender.'
  return 'Ya puedes vender. Lo demás, cuando quieras.'
}

/** «45», «45.5», «$1,200» en centavos. `null`: no es un precio. */
export function aCentavos(texto: string): number | null {
  const limpio = texto.replace(/[$,\s]/g, '')
  if (!/^\d{1,6}(\.\d{0,2})?$/.test(limpio)) return null
  const [pesos = '0', centavos = ''] = limpio.split('.')
  const total = Number(pesos) * 100 + Number(centavos.padEnd(2, '0'))
  return total > 0 && total <= TOPE_PRECIO ? total : null
}
export const enPesos = (centavos: number) => (centavos % 100 ? (centavos / 100).toFixed(2) : String(centavos / 100))
export const sumaDe = (a: Arranque, pedido: Readonly<Record<string, number>>) => a.platillos.reduce((s, p) => s + p.centavos * (pedido[p.nombre] ?? 0), 0)

const BILLETES = [5_000, 10_000, 20_000, 50_000, 100_000]
/** Con lo que se suele pagar: justo y los billetes que siguen. */
export const billetes = (total: number): readonly number[] => [...new Set([total, ...BILLETES.map((b) => Math.ceil(total / b) * b)])].sort((x, y) => x - y).slice(0, 4)

export function malPlatillo(nombre: string, hay: readonly Propuesto[]): string | null {
  const n = nombreLimpio(nombre)
  if (n.length < 2) return 'Escribe el nombre.'
  return hay.some((p) => p.nombre.toLocaleLowerCase('es-MX') === n.toLocaleLowerCase('es-MX')) ? 'Ya está en la lista.' : null
}

/** Un PIN que nadie usa. `azar` de 0 a 1. */
export function pinLibre(usados: readonly string[], azar: () => number): string {
  const total = 10 ** LARGO_PIN
  const desde = Math.floor(azar() * total)
  for (let i = 0; i < total; i++) {
    const pin = String((desde + i) % total).padStart(LARGO_PIN, '0')
    // Ni repetido ni de los que cualquiera prueba primero.
    if (!usados.includes(pin) && new Set(pin).size > 2) return pin
  }
  return ''
}

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const lista = <X,>(x: unknown, sirve: (v: unknown) => X | null): readonly X[] => (Array.isArray(x) ? x.map(sirve).filter((v): v is X => v !== null) : [])
const esCentavos = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= TOPE_PRECIO
/** Lo guardado, sólo con lo que sirve. */
export function leerArranque(x: unknown): Arranque {
  if (!esObjeto(x)) return VACIO
  return {
    nombre: typeof x.nombre === 'string' ? x.nombre.slice(0, 60) : '',
    giro: GIRO_IDS.find((g) => g === x.giro) ?? null,
    platillos: lista(x.platillos, (p) => (esObjeto(p) && typeof p.nombre === 'string' && p.nombre.trim() && esCentavos(p.centavos) ? { nombre: p.nombre, categoria: typeof p.categoria === 'string' ? p.categoria : 'Carta', centavos: p.centavos } : null)).slice(0, TOPE_PLATILLOS),
    mesas: Number.isInteger(x.mesas) && (x.mesas as number) >= 0 && (x.mesas as number) <= TOPE_MESAS ? (x.mesas as number) : null,
    gente: lista(x.gente, (g) => (esObjeto(g) && typeof g.id === 'string' && typeof g.nombre === 'string' && typeof g.pin === 'string' && PUESTOS_ARRANQUE.includes(g.rol as Rol) ? { id: g.id, nombre: g.nombre, rol: g.rol as Rol, pin: g.pin } : null)),
    saltados: PASOS_ARRANQUE.filter((p) => Array.isArray(x.saltados) && x.saltados.includes(p)),
    practico: x.practico === true,
  }
}
