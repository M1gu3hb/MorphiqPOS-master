import { cartaDe, deMuestra, MENU, opcionesDeMuestra } from './menus'
import type { Alergeno, CategoriaDeMenu, GrupoDeMenu } from './menus/tipos'
import { conSuPalabra } from './secciones'

// La carta de ejemplo de MorphiqPOS y la comanda de ejemplo. Precios en pesos mexicanos. Ésta es la de fábrica; las otras que se
// pueden enseñar en la demostración están en data/menus.

/** Las seis partes de la carta de fábrica, que son también los seis dibujos de la casa. */
export type Dibujo = 'entradas' | 'brasa' | 'mar' | 'tacos' | 'postres' | 'bebidas'
export const DIBUJOS: readonly Dibujo[] = ['entradas', 'brasa', 'mar', 'tacos', 'postres', 'bebidas']
export type Categoria = Dibujo | CategoriaDeMenu

const CATEGORIAS_DE_FABRICA: readonly { id: Categoria; nombre: string }[] = [
  { id: 'entradas', nombre: 'Entradas' },
  { id: 'brasa', nombre: 'Brasa' },
  { id: 'mar', nombre: 'Del mar' },
  { id: 'tacos', nombre: 'Tacos' },
  { id: 'postres', nombre: 'Postres' },
  { id: 'bebidas', nombre: 'Bebidas' },
]
export let CATEGORIAS: typeof CATEGORIAS_DE_FABRICA = MENU ? MENU.secciones.map(({ id, nombre }) => ({ id, nombre })) : CATEGORIAS_DE_FABRICA
/** Sólo con el motor: las que de verdad tiene el negocio (site/datos/traducir-orden.ts). */
export const ponerCategorias = (son: typeof CATEGORIAS) => {
  CATEGORIAS = son
}

// ─── Modificadores ──────────────────────────────────────────────────────────

type GrupoDeFabrica = 'termino' | 'picante' | 'guarnicion' | 'extras' | 'sin'
export type GrupoId = GrupoDeFabrica | GrupoDeMenu

export type Grupo = {
  nombre: string
  /** `una`: se elige exactamente una (trae una por defecto). `varias`: las que se quieran, o entre `minimo` y `maximo`. */
  modo: 'una' | 'varias'
  /** Con mínimo y sin nada de fábrica, el platillo no se agrega hasta elegir. */
  minimo?: number
  maximo?: number
  opciones: readonly { id: string; nombre: string; precio?: number }[]
  defecto?: string
  /** Sólo con el motor: de una, o de ninguna. La elegida se quita con otro toque. */
  opcional?: true
  /** Sólo con el motor, donde el id no dice nada: cómo se lee lo que se elige («sin cebolla», «con queso»). */
  seLee?: 'sin' | 'extras' | 'picante'
}

const GRUPOS_DE_FABRICA: Record<GrupoDeFabrica, Grupo> = {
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
  guarnicion: {
    nombre: 'Guarnición',
    modo: 'varias',
    minimo: 1,
    maximo: 2,
    opciones: [
      { id: 'papas', nombre: 'Papas cambray' },
      { id: 'nopales', nombre: 'Nopales' },
      { id: 'arroz', nombre: 'Arroz blanco' },
      { id: 'elote', nombre: 'Elote tatemado', precio: 25 },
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

/** Los de la carta que se enseña. Sólo los que alguno de sus platillos usa: preguntar por otro es un error. */
export const GRUPOS = { ...GRUPOS_DE_FABRICA, ...MENU?.grupos } as Record<GrupoId, Grupo>

// ─── Platillos ──────────────────────────────────────────────────────────────

export type Marca = 'popular' | 'picante' | 'vegetariano' | 'nuevo'

/** Chico, grande, copa, botella. La primera es la de fábrica y no lleva precio: vale lo que vale el platillo, para que nunca digan cosas distintas. */
export type Medida = { id: string; nombre: string; precio?: number }
/** Se cobra lo que pesa: el precio es por kilo o por litro. `sugeridas` son los botones. */
export type PorPeso = { unidad: 'g' | 'ml'; minimo: number; sugeridas: readonly number[] }
/** Cómo va una línea, además de sus opciones. `peso`: gramos o mililitros enteros. */
export type Como = { medida?: string; peso?: number; llevar?: true }

export type Platillo = {
  id: string
  nombre: string
  categoria: Categoria
  precio: number
  nota: string
  marcas?: readonly Marca[]
  /** Lo que trae y a alguien le puede hacer daño. Se lee en la ficha del Portal. */
  alergenos?: readonly Alergeno[]
  grupos?: readonly GrupoId[]
  medidas?: readonly Medida[]
  peso?: PorPeso
  agotado?: boolean
  /** Dado de baja: ya no sale en la carta, pero las cuentas que lo traen lo siguen nombrando. */
  baja?: boolean
  /** Dónde no se ve. Sin esto, se ve en todos lados. */
  oculto?: readonly DondeSeVe[]
  /** Sólo con el motor: la dirección de su foto. Cómo se enseña lo sabe site/fotos-carta.ts. */
  foto?: string
  /** Sólo con el motor: la estación que lo prepara, si no es la de su sección. */
  estacion?: string
  /** Sólo con el motor: lo que el servidor sabe de su receta. El costo, en centavos. */
  cuentas?: CuentasDelPlatillo
}
/** `falta`: qué falta para saber cuánto cuesta. `alcanza`: para cuántos hay; nulo si ninguno de sus insumos lleva cuenta. */
export type CuentasDelPlatillo = { costo: number | null; falta: 'receta' | 'costo' | null; alcanza: number | null }
/** Tomar orden, el menú que la mesa abre con el QR y el de para llevar. */
export type DondeSeVe = 'orden' | 'mesa' | 'llevar'

const CARTA_DE_FABRICA: readonly Platillo[] = [
  { id: 'esquites', nombre: 'Esquites con mayonesa de chicatana', categoria: 'entradas', precio: 118, nota: 'Elote tatemado, epazote y queso cotija', marcas: ['popular', 'vegetariano'], grupos: ['picante', 'sin'] },
  { id: 'guacamole', nombre: 'Guacamole al molcajete', categoria: 'entradas', precio: 142, nota: 'Con chicharrón de la casa y totopos', grupos: ['picante', 'sin'] },
  { id: 'queso', nombre: 'Queso fundido con chistorra', categoria: 'entradas', precio: 165, nota: 'Chihuahua y oaxaca, tortillas de harina', grupos: ['extras'] },
  { id: 'sopa', nombre: 'Sopa de tortilla', categoria: 'entradas', precio: 96, nota: 'Pasilla, aguacate, crema y queso fresco', marcas: ['vegetariano'], grupos: ['sin'] },
  { id: 'betabel', nombre: 'Betabel a las brasas', categoria: 'entradas', precio: 128, nota: 'Jocoque, pistache y miel de agave', marcas: ['vegetariano', 'nuevo'] },

  { id: 'tuetano', nombre: 'Tuétano asado con salsa macha', categoria: 'brasa', precio: 245, nota: 'Dos cañas, tortillas de maíz azul', marcas: ['popular'], grupos: ['extras', 'sin'] },
  { id: 'ribeye', nombre: 'Rib eye a la leña, 400 g', categoria: 'brasa', precio: 620, nota: 'Sal de gusano, cebollitas y chiles toreados', grupos: ['termino', 'extras'] },
  { id: 'arrachera', nombre: 'Arrachera marinada', categoria: 'brasa', precio: 385, nota: 'Nopal asado, frijoles de olla y guacamole', grupos: ['termino', 'extras', 'sin'] },
  { id: 'costilla', nombre: 'Costilla cargada', categoria: 'brasa', precio: 440, nota: 'Doce horas de humo, mole de olla reducido', agotado: true },
  { id: 'pollo', nombre: 'Medio pollo al carbón', categoria: 'brasa', precio: 268, nota: 'Adobo de chile guajillo y cítricos', marcas: ['picante'], grupos: ['guarnicion', 'picante', 'extras'] },

  { id: 'aguachile', nombre: 'Aguachile negro de camarón', categoria: 'mar', precio: 268, nota: 'Recado negro, pepino y cebolla morada', marcas: ['picante', 'popular'], grupos: ['picante', 'sin'] },
  { id: 'pulpo', nombre: 'Pulpo zarandeado', categoria: 'mar', precio: 395, nota: 'A la leña, con papa cambray y alioli de chintextle', grupos: ['extras'] },
  { id: 'tostada', nombre: 'Tostada de atún', categoria: 'mar', precio: 158, nota: 'Mayonesa de chipotle, poro frito y aguacate', grupos: ['sin'] },
  { id: 'pescado', nombre: 'Pesca del día a la talla', categoria: 'mar', precio: 420, nota: 'Mitad adobo rojo, mitad perejil', grupos: ['picante'], peso: { unidad: 'g', minimo: 300, sugeridas: [500, 750, 1000, 1500] } },

  { id: 'taco-ribeye', nombre: 'Tacos de rib eye a la brasa', categoria: 'tacos', precio: 225, nota: 'Tres piezas, costra de queso y salsa tatemada', marcas: ['popular'], grupos: ['extras', 'sin'] },
  { id: 'taco-lechon', nombre: 'Tacos de lechón', categoria: 'tacos', precio: 198, nota: 'Tres piezas, xnipec y frijol colado', marcas: ['picante'], grupos: ['picante', 'sin'] },
  { id: 'taco-hongos', nombre: 'Tacos de hongos al pastor', categoria: 'tacos', precio: 172, nota: 'Tres piezas, piña asada y cilantro criollo', marcas: ['vegetariano'], grupos: ['sin'] },
  { id: 'taco-camaron', nombre: 'Tacos gobernador', categoria: 'tacos', precio: 214, nota: 'Tres piezas de camarón con queso y poblano', grupos: ['extras'] },

  { id: 'flan', nombre: 'Flan de cajeta ahumada', categoria: 'postres', precio: 112, nota: 'Nuez garapiñada y sal de mar', marcas: ['popular'] },
  { id: 'churros', nombre: 'Churros con chocolate de metate', categoria: 'postres', precio: 124, nota: 'Seis piezas, para compartir' },
  { id: 'nieve', nombre: 'Nieve de mamey', categoria: 'postres', precio: 88, nota: 'Con crumble de pinole', marcas: ['vegetariano'] },

  { id: 'jamaica', nombre: 'Agua de jamaica con hierbabuena', categoria: 'bebidas', precio: 58, nota: 'Medio litro, poca azúcar' },
  { id: 'mezcal', nombre: 'Mezcal espadín', categoria: 'bebidas', precio: 145, nota: 'Caballito de 45 ml, naranja y sal de gusano', medidas: [{ id: 'caballito', nombre: 'Caballito' }, { id: 'doble', nombre: 'Doble', precio: 260 }, { id: 'botella', nombre: 'Botella', precio: 1850 }] },
  { id: 'cerveza', nombre: 'Cerveza artesanal', categoria: 'bebidas', precio: 95, nota: 'Lager, IPA o stout de la semana' },
  { id: 'margarita', nombre: 'Margarita de tamarindo', categoria: 'bebidas', precio: 168, nota: 'Tequila blanco, escarchada con chile', marcas: ['picante', 'nuevo'] },
  { id: 'cafe', nombre: 'Café de olla', categoria: 'bebidas', precio: 48, nota: 'Piloncillo y canela' },
]

/** La carta con la que abre el ejemplo. La que se usa en el turno es la viva (más abajo): precios, agotados, altas y bajas. */
export const CARTA_INICIAL: readonly Platillo[] = MENU ? cartaDe(MENU) : CARTA_DE_FABRICA

// La carta viva: lo que la dueña cambia en «Negocio» y lo que cocina agota a media noche. Quien la pinta se
// suscribe en `site/carta.ts`; aquí sólo vive el dato, para que `platillo(id)` lo encuentre desde cualquier lado.
let carta: readonly Platillo[] = CARTA_INICIAL
export const cartaViva = () => carta
export const ponerCarta = (c: readonly Platillo[]) => {
  carta = c
}

/** Las que se quitaron de la carta. Ya no se ofrecen, pero lo que las trae pedidas las sigue diciendo y cobrando. */
const RETIRADAS = new Map<GrupoId, Grupo['opciones']>()
/** Las opciones de los platillos también son de la carta: se cambian una vez y valen para todos los que las usan. */
export const ponerOpciones = (id: GrupoId, g: Grupo) => {
  const sigue = (o: { id: string }) => g.opciones.some((x) => x.id === o.id)
  const antes = GRUPOS[id].opciones
  RETIRADAS.set(id, [...(RETIRADAS.get(id) ?? []).filter((o) => !antes.some((x) => x.id === o.id)), ...antes].filter((o) => !sigue(o)))
  GRUPOS[id] = g
}
/** Sólo con el motor: los grupos de la carta que mandó, cada uno con su id. */
export const ponerGrupos = (son: Readonly<Record<string, Grupo>>) => {
  for (const [id, g] of Object.entries(son) as [GrupoId, Grupo][]) {
    if (GRUPOS[id]) ponerOpciones(id, g)
    else GRUPOS[id] = g
  }
}
/** Las de un grupo y, de las que se quitaron, las que ya estaban pedidas. Sin decir cuáles, todas. */
export const opcionesConRetiradas = (id: GrupoId, pedidas?: readonly string[]): Grupo['opciones'] => [...GRUPOS[id].opciones, ...(RETIRADAS.get(id) ?? []).filter((o) => !pedidas || pedidas.includes(o.id))]
/** Los grupos del platillo y los que se le quitaron cuando ya estaban pedidos. */
export const gruposCon = (p: Platillo, pedidas: Opciones) => [...new Set([...(p.grupos ?? []), ...Object.keys(pedidas).filter((g): g is GrupoId => g in GRUPOS && Boolean(pedidas[g as GrupoId]?.length))])]
/** Lo elegido, grupo por grupo. */
const elegidasDe = (p: Platillo, opciones: Opciones) =>
  gruposCon(p, opciones).flatMap((g) =>
    (opciones[g] ?? []).flatMap((id) => opcionesConRetiradas(g, [id]).filter((o) => o.id === id).map((o) => ({ g, o }))),
  )

export const platillo = (id: string) => carta.find((p) => p.id === id) ?? CARTA_INICIAL.find((p) => p.id === id) ?? CARTA_DE_FABRICA.find((p) => p.id === id)!

export const MARCAS: Record<Marca, string> = { popular: 'Popular', picante: 'Picante', vegetariano: 'Vegetariano', nuevo: 'Nuevo' }

// ─── Comanda ────────────────────────────────────────────────────────────────

export type Opciones = Partial<Record<GrupoId, readonly string[]>>

export type Linea = {
  id: string
  platillo: string
  cantidad: number
  opciones: Opciones
  nota?: string
  medida?: Como['medida']
  peso?: Como['peso']
  /** Para llevar: cocina lo empaca, aunque los demás coman aquí. */
  llevar?: Como['llevar']
  /** Ya salió a cocina: no se edita. */
  enviada: boolean
  /** La ronda (la comanda de cocina) con la que salió: de ahí se sabe si llegó, si la tomaron y si está lista. */
  ronda?: string
  /** «Va después»: no sale con lo demás; espera a que el mesero la mande (el fuerte tras la entrada, el postre al final). */
  despues?: boolean
  /** La pidió la mesa desde sus teléfonos: va en su renglón, aunque el mesero anote otra igual. */
  aparte?: true
  /** Cortesía de la casa: se sirve y no se cobra. Quién la autorizó queda anotado. */
  cortesia?: { motivo: string; autorizo: string }
  /** Lo que costaba una pieza con sus extras al mandarse a cocina o al cobrarse la primera parte, en centavos. Desde ahí ya no cambia con la carta. */
  unitario?: number
  /** Lo que se leía de sus opciones al mandarse a cocina: la cuenta dice lo mismo que leyó cocina. */
  dice?: string
}

/** Cuántas se eligen de un grupo: al menos, y a lo más. */
export const limitesDe = (g: GrupoId) => (GRUPOS[g].modo === 'una' ? { minimo: 1, maximo: 1 } : { minimo: GRUPOS[g].minimo ?? 0, maximo: GRUPOS[g].maximo ?? Infinity })

/** «Elige uno», «Elige de 1 a 2», «Hasta 3», «Los que quieras». */
export function cuantasSeEligen(g: GrupoId) {
  const { minimo, maximo } = limitesDe(g)
  if (minimo === maximo) return minimo === 1 ? 'Elige uno' : `Elige ${minimo}`
  if (minimo > 0) return maximo === Infinity ? `Elige ${minimo} o más` : `Elige de ${minimo} a ${maximo}`
  return maximo === Infinity ? 'Los que quieras' : `Hasta ${maximo}`
}

/** Pone o quita una opción. En «elige uno», cambia; si ya van las que se pueden, la nueva no entra. */
export function alternada(g: GrupoId, opciones: Opciones, id: string): Opciones {
  const tiene = opciones[g] ?? []
  const { maximo } = limitesDe(g)
  if (maximo === 1) return { ...opciones, [g]: GRUPOS[g].opcional && tiene.includes(id) ? [] : [id] }
  if (tiene.includes(id)) return { ...opciones, [g]: tiene.filter((x) => x !== id) }
  return tiene.length < maximo ? { ...opciones, [g]: [...tiene, id] } : opciones
}

/** Lo que todavía hay que decir para poder pedirlo: los grupos obligatorios sin su mínimo, y el peso. */
export const faltaElegir = (p: Platillo, opciones: Opciones, como: Como = {}): (GrupoId | 'peso')[] => [
  ...(p.peso && !(como.peso !== undefined && como.peso >= p.peso.minimo) ? (['peso'] as const) : []),
  ...(p.grupos ?? []).filter((g) => (opciones[g]?.length ?? 0) < limitesDe(g).minimo),
]
/** Lo que dice el botón mientras falta algo: «Elige el peso», «Elige guarnición». */
export const diceQueFalta = (falta: GrupoId | 'peso') => (falta === 'peso' ? 'Elige el peso' : `Elige ${GRUPOS[falta].nombre.toLowerCase()}`)
/** No se agrega de un toque: antes hay que elegir algo que no trae de fábrica. */
export const pideElegir = (p: Platillo) => faltaElegir(p, opcionesDe(p)).length > 0
/** Tiene algo que elegir, aunque de fábrica ya esté resuelto. */
export const seElige = (p: Platillo) => !!(p.grupos?.length || p.medidas?.length || p.peso)

const medidaDe = (p: Platillo, como: Como) => p.medidas?.find((m) => m.id === como.medida)
/** Lo que va después del precio de lo que se vende por peso. */
export const porCuanto = (p: Platillo) => (p.peso ? (p.peso.unidad === 'g' ? ' / kg' : ' / l') : '')
/** «Hay para 3 kg»: lo que se vende por peso no se cuenta en platillos. */
export const kilos = (p: Platillo) => porCuanto(p).replace(' /', '')
/** «750 g», «1.5 kg». */
export const pesoEnTexto = (cuanto: number, unidad: PorPeso['unidad'] = 'g') => (cuanto < 1000 ? `${cuanto} ${unidad}` : `${cuanto / 1000} ${unidad === 'g' ? 'kg' : 'l'}`)

/** Su medida, si no es la de siempre, o su peso. */
function cuantoDe(p: Platillo, como: Como): string[] {
  const medida = medidaDe(p, como)
  return [...(medida && medida !== p.medidas![0] ? [medida.nombre.toLowerCase()] : []), ...(p.peso && como.peso !== undefined ? [pesoEnTexto(como.peso, p.peso.unidad)] : [])]
}
/** «Mezcal espadín, doble»: como se dice en el ticket. */
export const nombreDe = (l: Pick<Linea, 'platillo' | keyof Como>) => [platillo(l.platillo).nombre, ...cuantoDe(platillo(l.platillo), l)].join(', ')

/** Lo que cuesta una pieza con su medida o su peso, y sus extras. Al centavo. */
export function precioDe(p: Platillo, opciones: Opciones, como: Como = {}) {
  const base = medidaDe(p, como)?.precio ?? p.precio
  // En centavos enteros antes de pesar: así el medio centavo sube siempre, igual que en el motor.
  const suya = p.peso && como.peso !== undefined ? Math.round((Math.round(base * 100) * como.peso) / 1000) / 100 : base
  return elegidasDe(p, opciones).reduce((s, { o }) => s + (o.precio ?? 0), suya)
}

/** Lo que dice cuánto cuesta una línea. */
type Cobrable = Pick<Linea, 'platillo' | 'opciones' | 'unitario' | keyof Como>
/**
 * Lo que cuesta una pieza de la línea, en centavos: lo que costaba al fijarse su precio o, si todavía no se fija, lo que dice la
 * carta ahora. Todo lo que cobra, divide, descuenta o cancela pregunta aquí, nunca a la carta.
 */
export const unitarioDe = (l: Cobrable) => l.unitario ?? Math.round(precioDe(platillo(l.platillo), l.opciones, l) * 100)
/** Lo que vale la línea, se cobre o no. */
export const valorDe = (l: Cobrable & Pick<Linea, 'cantidad'>) => (unitarioDe(l) * l.cantidad) / 100
/** Lo que la línea suma a la cuenta: una cortesía vale lo suyo y suma cero. */
export const importeDe = (l: Linea) => (l.cortesia ? 0 : valorDe(l))
export const totalDe = (lineas: readonly Linea[]) => lineas.reduce((s, l) => s + importeDe(l), 0)
export const piezasDe = (lineas: readonly Linea[]) => lineas.reduce((s, l) => s + l.cantidad, 0)

/** Las opciones por defecto de un platillo (lo que se agrega con un solo toque). */
export function opcionesDe(p: Platillo): Opciones {
  const o: Opciones = {}
  for (const g of p.grupos ?? []) if (GRUPOS[g].defecto) o[g] = [GRUPOS[g].defecto!]
  return o
}

/** Lo que le cambió el precio a una pieza, y en cuánto. Ya viene dentro de lo que vale. Sin `precio`, no se sabe cuánto fue. */
export type Extra = Readonly<{ nombre: string; precio?: number }>

const conMayuscula = (t: string) => t && t[0].toUpperCase() + t.slice(1)
export const extraDe = (seLee: string | undefined, nombre: string, precio?: number): Extra => ({ nombre: conMayuscula(conSuPalabra(seLee, nombre)), ...(precio !== undefined && { precio }) })

/** Los extras de la línea. Si la carta cambió desde que se fijó su precio, se dice cuáles y no cuánto. */
export function extrasDe(l: Cobrable): Extra[] {
  const p = platillo(l.platillo)
  const esElDeAhora = unitarioDe(l) === unitarioDe({ ...l, unitario: undefined })
  return elegidasDe(p, l.opciones).flatMap(({ g, o }) => (o.precio ? [extraDe(GRUPOS[g].seLee ?? g, o.nombre, esElDeAhora ? o.precio : undefined)] : []))
}

/** Lo demás que leyó cocina: lo que no cuesta y la nota. El papel del cliente no lo dice. */
export const soloDeCocina = (l: Pick<Linea, 'platillo' | 'opciones' | 'nota'>) =>
  [...elegidasDe(platillo(l.platillo), l.opciones).flatMap(({ g, o }) => (o.precio ? [] : [conSuPalabra(GRUPOS[g].seLee ?? g, o.nombre)])), ...(l.nota ? [`«${l.nota}»`] : [])].join(' · ')

/** «Medio · con queso asado · sin cebolla»: lo que cocina tiene que leer. Lo que es por defecto no se dice. */
export function resumenDe(l: Pick<Linea, 'platillo' | 'opciones' | 'nota' | 'dice' | keyof Como>) {
  if (l.dice !== undefined) return l.dice
  const p = platillo(l.platillo)
  const partes: string[] = [...(l.llevar ? ['para llevar'] : []), ...cuantoDe(p, l)]
  for (const { g, o } of elegidasDe(p, l.opciones)) {
    const dice = GRUPOS[g].seLee ?? g
    if (dice !== 'picante' || o.id !== GRUPOS[g].defecto) partes.push(conSuPalabra(dice, o.nombre))
  }
  if (l.nota) partes.push(`«${l.nota}»`)
  return conMayuscula(partes.join(' · '))
}

/** La mesa del ejemplo: seis personas que ya llevan un rato. */
export const MESA_EJEMPLO = 5

const linea = (id: string, deFabrica: string, cantidad: number, suyas?: Opciones, nota?: string): Linea => {
  const plat = deMuestra(deFabrica)
  const opciones = { ...opcionesDe(platillo(plat)), ...opcionesDeMuestra(platillo(plat), suyas, GRUPOS) }
  return { id, platillo: plat, cantidad, opciones, nota, enviada: true, unitario: unitarioDe({ platillo: plat, opciones }) }
}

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
