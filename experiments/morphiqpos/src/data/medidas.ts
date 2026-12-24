// CÓMO SE COMPRA Y CÓMO SE GASTA (P09). Se compra por caja, costal o garrafa; la receta gasta gramos, mililitros o piezas. Aquí
// vive la vuelta de lo uno a lo otro. La cantidad viaja como texto entero en su unidad base: «12 kg» es '12000'.

export type UnidadBase = 'g' | 'ml' | 'pieza'
export type Medida = 'kg' | 'g' | 'l' | 'ml' | 'pz'
/** Cómo viene. De ahí sale también su dibujo. */
export type Empaque = 'caja' | 'costal' | 'garrafa' | 'cubeta' | 'paquete'

const POR: Readonly<Record<Medida, { base: UnidadBase; veces: number }>> = { kg: { base: 'g', veces: 1000 }, g: { base: 'g', veces: 1 }, l: { base: 'ml', veces: 1000 }, ml: { base: 'ml', veces: 1 }, pz: { base: 'pieza', veces: 1 } }
const GRANDE: Readonly<Record<UnidadBase, Medida>> = { g: 'kg', ml: 'l', pieza: 'pz' }
const CHICA: Readonly<Record<UnidadBase, Medida>> = { g: 'g', ml: 'ml', pieza: 'pz' }
const DICHAS: readonly (readonly [RegExp, Medida])[] = [
  [/^(kg|kgs|kilo|kilos|k)$/, 'kg'],
  [/^(g|gr|grs|gramo|gramos)$/, 'g'],
  [/^(l|lt|lts|litro|litros)$/, 'l'],
  [/^(ml|mililitro|mililitros)$/, 'ml'],
  [/^(pz|pza|pzas|pzs|pieza|piezas|unidad|unidades)$/, 'pz'],
]
const EMPAQUES: Readonly<Record<string, Empaque>> = { caja: 'caja', cono: 'caja', reja: 'caja', charola: 'caja', costal: 'costal', bulto: 'costal', saco: 'costal', garrafa: 'garrafa', galon: 'garrafa', botella: 'garrafa', bidon: 'garrafa', cubeta: 'cubeta', lata: 'cubeta', bote: 'cubeta', frasco: 'cubeta', paquete: 'paquete', bolsa: 'paquete', barra: 'paquete', manojo: 'paquete', kilo: 'paquete' }
/** Lo más que trae algo que se compra: una tonelada, mil litros, un millón de piezas. */
const TOPE = 1_000_000

const sinAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const conMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
export const empaqueDe = (nombre: string): Empaque => EMPAQUES[sinAcentos(nombre)] ?? 'paquete'

/** «Lo que trae» como se dice: '12000' en gramos es 12 kg; '80' es 80 g. */
export function comoSeDice(cantidad: string, base: UnidadBase): { numero: string; medida: Medida } {
  const n = Number(cantidad)
  const grande = GRANDE[base]
  return n >= POR[grande].veces ? { numero: (n / POR[grande].veces).toLocaleString('es-MX', { maximumFractionDigits: 3 }), medida: grande } : { numero: n.toLocaleString('es-MX'), medida: CHICA[base] }
}
export const enCorto = (cantidad: string, base: UnidadBase) => {
  const { numero, medida } = comoSeDice(cantidad, base)
  return `${numero} ${medida}`
}
/** Lo que marca la báscula: siempre en lo que gasta la receta. */
export const loQueMarca = (cantidad: string, base: UnidadBase) => ({ numero: Number(cantidad).toLocaleString('es-MX'), medida: CHICA[base] })

type No = Readonly<{ ok: false; porque: string }>
export type Entendida = Readonly<{ ok: true; cantidad: string; base: UnidadBase }>
const no = (porque: string): No => ({ ok: false, porque })
const NUMERO = /(\d+(?:[.,]\d+)*)\s*(\p{L}+)?/u
/** «12 kg», «12», «1,500 g», «2.5». Sin medida, la de antes. */
export function entiendeCantidad(escrita: string, antes: Medida): Entendida | No {
  const [, numero, letras] = NUMERO.exec(sinAcentos(escrita)) ?? []
  if (!numero) return no('Escribe cuánto trae: 12 kg.')
  const medida = letras ? DICHAS.find(([es]) => es.test(letras))?.[1] : antes
  if (!medida) return no('Escríbelo en kg, g, l, ml o pz.')
  // La coma separa miles, como en los precios. «2,5» es dos y medio.
  const limpio = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(numero) ? numero.replaceAll(',', '') : numero.replace(',', '.')
  const { base, veces } = POR[medida]
  const cantidad = Number(limpio) * veces
  if (!Number.isFinite(cantidad) || cantidad <= 0) return no('Tiene que traer algo.')
  if (Math.abs(cantidad - Math.round(cantidad)) > 1e-6) return no(base === 'pieza' ? 'Las piezas van enteras.' : `Es menos de un ${base === 'g' ? 'gramo' : 'mililitro'}.`)
  if (cantidad > TOPE) return no('Es demasiado para un solo empaque.')
  return { ok: true, cantidad: String(Math.round(cantidad)), base }
}

/** Una compra dicha de corrido: «caja de jitomate 12 kg», «aceite garrafa 5 litros». */
export function entiendeCompra(dicha: string): (Entendida & Readonly<{ insumo: string; empaque: string }>) | No {
  const m = NUMERO.exec(dicha)
  const palabras = (m ? dicha.slice(0, m.index) + ' ' + dicha.slice(m.index + m[0].length) : dicha).split(/\s+/).filter(Boolean)
  const cual = palabras.findIndex((p) => sinAcentos(p) in EMPAQUES)
  const suyas = palabras.filter((p, i) => i !== cual && !(/^(de|del|con|trae|una?)$/i.test(p) && (i === 0 || i === cual + 1 || i === palabras.length - 1 || i === cual - 1)))
  if (!suyas.length) return no('Escribe qué compras: caja de jitomate 12 kg.')
  if (!m?.[2]) return no(m ? 'Falta en qué: kg, l o pz.' : 'Falta cuánto trae: 12 kg.')
  const c = entiendeCantidad(m[0], 'pz')
  if (!c.ok) return c
  const empaque = cual >= 0 ? palabras[cual]!.toLowerCase() : c.base === 'ml' ? 'botella' : 'paquete'
  return { ...c, insumo: conMayuscula(suyas.join(' ')), empaque: conMayuscula(empaque) }
}
