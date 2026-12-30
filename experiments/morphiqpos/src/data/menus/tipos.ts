import type { Envase } from '../almacen'
import type { Dibujo, Grupo, GrupoId, Platillo } from '../menu'

// LOS OTROS MENÚS DE LA DEMOSTRACIÓN: qué trae cada uno. Son datos y nada más; el de fábrica sigue siendo el de data/menu.ts.

export type MenuId = 'taqueria' | 'trattoria' | 'nikkei'

export type CategoriaDeMenu =
  | 'quesos' | 'tortas' | 'antojitos' | 'centro' | 'caldos' | 'desayunos' | 'aguas' | 'cerveza' | 'agave' | 'cocteleria'
  | 'antipasti' | 'ensaladas' | 'sopas' | 'pasta' | 'risotti' | 'pizza-roja' | 'pizza-blanca' | 'segundos' | 'cafeteria' | 'vinos'
  | 'barra-fria' | 'aguachiles' | 'tostadas' | 'tiraditos' | 'rollos' | 'calientes' | 'arroces' | 'carbon' | 'sake'

export type GrupoDeMenu = 'tortilla' | 'salsa' | 'carne' | 'relleno' | 'huevos' | 'sabor' | 'escarchado' | 'estilo' | 'pasta' | 'masa' | 'aderezo' | 'leche' | 'proteina' | 'cubierta' | 'soya' | 'coccion'

export const ALERGENOS = {
  gluten: 'gluten', lacteos: 'lácteos', huevo: 'huevo', pescado: 'pescado', crustaceos: 'crustáceos', moluscos: 'moluscos',
  cacahuate: 'cacahuate', nueces: 'nueces', soya: 'soya', ajonjoli: 'ajonjolí', mostaza: 'mostaza', sulfitos: 'sulfitos',
} as const
export type Alergeno = keyof typeof ALERGENOS

/** Las tres de siempre, con el nombre que les toca en esta cocina. Los ids no cambian: cada aparato recuerda cuál es la suya. */
export type EstacionDeMenu = 'brasa' | 'linea' | 'barra'
/** `parece`: cuál de los seis dibujos de la casa le va, en qué se empaca y cuánto suele tardar. */
export type SeccionDeMenu = Readonly<{ id: Dibujo | CategoriaDeMenu; nombre: string; estacion: EstacionDeMenu; parece: Dibujo }>
/** `estacion`: sólo si no lo prepara la de su sección. */
export type PlatilloDeMenu = Omit<Platillo, 'categoria' | 'estacion' | 'cuentas' | 'baja' | 'oculto'> & Readonly<{ estacion?: EstacionDeMenu }>

/** Un insumo que el almacén de muestra no tiene: quién lo trae, dónde se guarda y lo demás, como en data/almacen-muestra.ts. */
export type InsumoDeMenu = readonly [proveedor: string, lugar: 'refri' | 'secos' | 'barra', id: string, nombre: string, unidad: 'g' | 'ml' | 'pieza', presentacion: string, trae: number, pesos: number, envase: Envase, color: string]

export type MenuDeMuestra = Readonly<{
  id: MenuId
  nombre: string
  /** Lo que se lee al elegirlo. */
  nota: string
  estaciones: Readonly<Record<EstacionDeMenu, string>>
  secciones: readonly SeccionDeMenu[]
  grupos: Readonly<Partial<Record<GrupoId, Grupo>>>
  /** Por sección, en su orden. */
  platillos: Readonly<Partial<Record<Dibujo | CategoriaDeMenu, readonly PlatilloDeMenu[]>>>
  /**
   * Qué platillo de éste toma el lugar de cada uno del de fábrica en lo que ya viene pedido, vendido o en cocina. Cuestan lo
   * mismo: así las ventas, el corte y los reportes de ejemplo cuadran al centavo con cualquier menú.
   */
  equivale: Readonly<Record<string, string>>
  /** Lo que se lee en el pase de «Cocina», por dibujo. */
  pase: Readonly<Record<Dibujo, { corto: string; dicho?: string }>>
  /** Unas cuantas con su receta, para que inventario y margen tengan qué enseñar: cuántas salen al día y qué llevan (data/almacen-muestra.ts). */
  recetas: Readonly<Record<string, readonly [alDia: number, lleva: string]>>
  insumos: readonly InsumoDeMenu[]
}>
