// La carta de ejemplo de MorphiqPOS y la comanda de ejemplo. Precios en pesos mexicanos, con IVA incluido.

export type Categoria = 'entradas' | 'brasa' | 'mar' | 'tacos' | 'postres' | 'bebidas'

export const CATEGORIAS: readonly { id: Categoria; nombre: string }[] = [
  { id: 'entradas', nombre: 'Entradas' },
  { id: 'brasa', nombre: 'Brasa' },
  { id: 'mar', nombre: 'Del mar' },
  { id: 'tacos', nombre: 'Tacos' },
  { id: 'postres', nombre: 'Postres' },
  { id: 'bebidas', nombre: 'Bebidas' },
]

// ─── Modificadores ──────────────────────────────────────────────────────────

export type GrupoId = 'termino' | 'picante' | 'extras' | 'sin'

export type Grupo = {
  nombre: string
  /** `una`: se elige exactamente una (trae una por defecto). `varias`: las que se quieran. */
  modo: 'una' | 'varias'
  opciones: readonly { id: string; nombre: string; precio?: number }[]
  defecto?: string
}

export const GRUPOS: Record<GrupoId, Grupo> = {
  termino: {
    nombre: 'Término',
    modo: 'una',
    defecto: 'medio',
    opciones: [
      { id: 'rojo', nombre: 'Rojo' },
      { id: 'medio', nombre: 'Medio' },
      { id: 'tres', nombre: 'Tres cuartos' },
      { id: 'bien', nombre: 'Bien cocido' },
    ],
  },
  picante: {
    nombre: 'Picante',
    modo: 'una',
    defecto: 'medio',
    opciones: [
      { id: 'suave', nombre: 'Suave' },
      { id: 'medio', nombre: 'Medio' },
      { id: 'bravo', nombre: 'Bravo' },
    ],
  },
  extras: {
    nombre: 'Extras',
    modo: 'varias',
    opciones: [
      { id: 'queso', nombre: 'Queso asado', precio: 35 },
      { id: 'aguacate', nombre: 'Aguacate', precio: 30 },
      { id: 'macha', nombre: 'Salsa macha', precio: 25 },
      { id: 'tortillas', nombre: 'Tortillas extra', precio: 20 },
    ],
  },
  sin: {
    nombre: 'Sin',
    modo: 'varias',
    opciones: [
      { id: 'cebolla', nombre: 'Cebolla' },
      { id: 'cilantro', nombre: 'Cilantro' },
      { id: 'lacteos', nombre: 'Lácteos' },
    ],
  },
}

// ─── Platillos ──────────────────────────────────────────────────────────────

export type Marca = 'popular' | 'picante' | 'vegetariano' | 'nuevo'

export type Platillo = {
  id: string
  nombre: string
  categoria: Categoria
  precio: number
  nota: string
  marcas?: readonly Marca[]
  grupos?: readonly GrupoId[]
  agotado?: boolean
  /** Dado de baja: ya no sale en la carta, pero las cuentas que lo traen lo siguen nombrando. */
  baja?: boolean
}

/** La carta con la que abre el ejemplo. La que se usa en el turno es la viva (más abajo): precios, agotados, altas y bajas. */
export const CARTA_INICIAL: readonly Platillo[] = [
  { id: 'esquites', nombre: 'Esquites con mayonesa de chicatana', categoria: 'entradas', precio: 118, nota: 'Elote tatemado, epazote y queso cotija', marcas: ['popular', 'vegetariano'], grupos: ['picante', 'sin'] },
  { id: 'guacamole', nombre: 'Guacamole al molcajete', categoria: 'entradas', precio: 142, nota: 'Con chicharrón de la casa y totopos', grupos: ['picante', 'sin'] },
  { id: 'queso', nombre: 'Queso fundido con chistorra', categoria: 'entradas', precio: 165, nota: 'Chihuahua y oaxaca, tortillas de harina', grupos: ['extras'] },
  { id: 'sopa', nombre: 'Sopa de tortilla', categoria: 'entradas', precio: 96, nota: 'Pasilla, aguacate, crema y queso fresco', marcas: ['vegetariano'], grupos: ['sin'] },
  { id: 'betabel', nombre: 'Betabel a las brasas', categoria: 'entradas', precio: 128, nota: 'Jocoque, pistache y miel de agave', marcas: ['vegetariano', 'nuevo'] },

  { id: 'tuetano', nombre: 'Tuétano asado con salsa macha', categoria: 'brasa', precio: 245, nota: 'Dos cañas, tortillas de maíz azul', marcas: ['popular'], grupos: ['extras', 'sin'] },
  { id: 'ribeye', nombre: 'Rib eye a la leña, 400 g', categoria: 'brasa', precio: 620, nota: 'Sal de gusano, cebollitas y chiles toreados', grupos: ['termino', 'extras'] },
  { id: 'arrachera', nombre: 'Arrachera marinada', categoria: 'brasa', precio: 385, nota: 'Nopal asado, frijoles de olla y guacamole', grupos: ['termino', 'extras', 'sin'] },
  { id: 'costilla', nombre: 'Costilla cargada', categoria: 'brasa', precio: 440, nota: 'Doce horas de humo, mole de olla reducido', agotado: true },
  { id: 'pollo', nombre: 'Medio pollo al carbón', categoria: 'brasa', precio: 268, nota: 'Adobo de chile guajillo y cítricos', marcas: ['picante'], grupos: ['picante', 'extras'] },

  { id: 'aguachile', nombre: 'Aguachile negro de camarón', categoria: 'mar', precio: 268, nota: 'Recado negro, pepino y cebolla morada', marcas: ['picante', 'popular'], grupos: ['picante', 'sin'] },
  { id: 'pulpo', nombre: 'Pulpo zarandeado', categoria: 'mar', precio: 395, nota: 'A la leña, con papa cambray y alioli de chintextle', grupos: ['extras'] },
  { id: 'tostada', nombre: 'Tostada de atún', categoria: 'mar', precio: 158, nota: 'Mayonesa de chipotle, poro frito y aguacate', grupos: ['sin'] },
  { id: 'pescado', nombre: 'Pesca del día a la talla', categoria: 'mar', precio: 420, nota: 'Mitad adobo rojo, mitad perejil', grupos: ['picante'] },

  { id: 'taco-ribeye', nombre: 'Tacos de rib eye a la brasa', categoria: 'tacos', precio: 225, nota: 'Tres piezas, costra de queso y salsa tatemada', marcas: ['popular'], grupos: ['extras', 'sin'] },
  { id: 'taco-lechon', nombre: 'Tacos de lechón', categoria: 'tacos', precio: 198, nota: 'Tres piezas, xnipec y frijol colado', marcas: ['picante'], grupos: ['picante', 'sin'] },
  { id: 'taco-hongos', nombre: 'Tacos de hongos al pastor', categoria: 'tacos', precio: 172, nota: 'Tres piezas, piña asada y cilantro criollo', marcas: ['vegetariano'], grupos: ['sin'] },
  { id: 'taco-camaron', nombre: 'Tacos gobernador', categoria: 'tacos', precio: 214, nota: 'Tres piezas de camarón con queso y poblano', grupos: ['extras'] },

  { id: 'flan', nombre: 'Flan de cajeta ahumada', categoria: 'postres', precio: 112, nota: 'Nuez garapiñada y sal de mar', marcas: ['popular'] },
  { id: 'churros', nombre: 'Churros con chocolate de metate', categoria: 'postres', precio: 124, nota: 'Seis piezas, para compartir' },
  { id: 'nieve', nombre: 'Nieve de mamey', categoria: 'postres', precio: 88, nota: 'Con crumble de pinole', marcas: ['vegetariano'] },

  { id: 'jamaica', nombre: 'Agua de jamaica con hierbabuena', categoria: 'bebidas', precio: 58, nota: 'Medio litro, poca azúcar' },
  { id: 'mezcal', nombre: 'Mezcal espadín', categoria: 'bebidas', precio: 145, nota: 'Caballito de 45 ml, naranja y sal de gusano' },
  { id: 'cerveza', nombre: 'Cerveza artesanal', categoria: 'bebidas', precio: 95, nota: 'Lager, IPA o stout de la semana' },
  { id: 'margarita', nombre: 'Margarita de tamarindo', categoria: 'bebidas', precio: 168, nota: 'Tequila blanco, escarchada con chile', marcas: ['picante', 'nuevo'] },
  { id: 'cafe', nombre: 'Café de olla', categoria: 'bebidas', precio: 48, nota: 'Piloncillo y canela' },
]

// La carta viva: lo que la dueña cambia en «Negocio» y lo que cocina agota a media noche. Quien la pinta se
// suscribe en `site/carta.ts`; aquí sólo vive el dato, para que `platillo(id)` lo encuentre desde cualquier lado.
let carta: readonly Platillo[] = CARTA_INICIAL
export const cartaViva = () => carta
export const ponerCarta = (c: readonly Platillo[]) => {
  carta = c
}

export const platillo = (id: string) => carta.find((p) => p.id === id) ?? CARTA_INICIAL.find((p) => p.id === id)!

export const MARCAS: Record<Marca, string> = { popular: 'Popular', picante: 'Picante', vegetariano: 'Vegetariano', nuevo: 'Nuevo' }

// ─── Comanda ────────────────────────────────────────────────────────────────

export type Opciones = Partial<Record<GrupoId, readonly string[]>>

export type Linea = {
  id: string
  platillo: string
  cantidad: number
  opciones: Opciones
  nota?: string
  /** Ya salió a cocina: no se edita. */
  enviada: boolean
  /** La ronda (la comanda de cocina) con la que salió: de ahí se sabe si llegó, si la tomaron y si está lista. */
  ronda?: string
  /** «Va después»: no sale con lo demás; espera a que el mesero la mande (el fuerte tras la entrada, el postre al final). */
  despues?: boolean
  /** Cortesía de la casa: se sirve y no se cobra. Quién la autorizó queda anotado. */
  cortesia?: { motivo: string; autorizo: string }
}

/** Lo que cuesta una pieza con sus extras. */
export function precioDe(p: Platillo, opciones: Opciones) {
  let extra = 0
  for (const g of p.grupos ?? []) for (const o of GRUPOS[g].opciones) if (o.precio && opciones[g]?.includes(o.id)) extra += o.precio
  return p.precio + extra
}

/** Lo que vale la línea en la carta, se cobre o no. */
export const valorDe = (l: Linea) => precioDe(platillo(l.platillo), l.opciones) * l.cantidad
/** Lo que la línea suma a la cuenta: una cortesía vale lo suyo y suma cero. */
export const importeDe = (l: Linea) => (l.cortesia ? 0 : valorDe(l))
export const totalDe = (lineas: readonly Linea[]) => lineas.reduce((s, l) => s + importeDe(l), 0)
export const piezasDe = (lineas: readonly Linea[]) => lineas.reduce((s, l) => s + l.cantidad, 0)

/** El IVA ya va dentro del precio: aquí se desglosa. */
export const IVA = 0.16
export const sinIva = (total: number) => total / (1 + IVA)

/** Las opciones por defecto de un platillo (lo que se agrega con un solo toque). */
export function opcionesDe(p: Platillo): Opciones {
  const o: Opciones = {}
  for (const g of p.grupos ?? []) if (GRUPOS[g].defecto) o[g] = [GRUPOS[g].defecto!]
  return o
}

/** «Medio · con queso asado · sin cebolla»: lo que cocina tiene que leer. Lo que es por defecto no se dice. */
export function resumenDe(l: Pick<Linea, 'platillo' | 'opciones' | 'nota'>) {
  const p = platillo(l.platillo)
  const partes: string[] = []
  for (const g of p.grupos ?? []) {
    const grupo = GRUPOS[g]
    for (const id of l.opciones[g] ?? []) {
      const o = grupo.opciones.find((x) => x.id === id)
      if (!o) continue
      if (g === 'sin') partes.push(`sin ${o.nombre.toLowerCase()}`)
      else if (g === 'extras') partes.push(`con ${o.nombre.toLowerCase()}`)
      else if (g === 'picante') id !== grupo.defecto && partes.push(`picante ${o.nombre.toLowerCase()}`)
      else partes.push(o.nombre.toLowerCase())
    }
  }
  if (l.nota) partes.push(`«${l.nota}»`)
  const texto = partes.join(' · ')
  return texto ? texto[0].toUpperCase() + texto.slice(1) : ''
}

/** La mesa del ejemplo: seis personas que ya llevan un rato. */
export const MESA_EJEMPLO = 5

const linea = (id: string, plat: string, cantidad: number, opciones: Opciones = {}, nota?: string): Linea => ({ id, platillo: plat, cantidad, opciones: { ...opcionesDe(platillo(plat)), ...opciones }, nota, enviada: true })

export const COMANDA_EJEMPLO: readonly Linea[] = [
  linea('e1', 'esquites', 2),
  linea('e2', 'tuetano', 1, { extras: ['tortillas'] }),
  linea('e3', 'taco-ribeye', 3, { sin: ['cebolla'] }),
  linea('e4', 'aguachile', 1, { picante: ['bravo'] }),
  linea('e5', 'ribeye', 2, { termino: ['medio'] }),
  linea('e6', 'jamaica', 4),
  linea('e7', 'mezcal', 2),
  linea('e8', 'cerveza', 3),
]
