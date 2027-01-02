import type { CartaEnPantalla, CartaParaEditar, FichaDePlatillo, GrupoDeBiblioteca } from '@morphiqpos/contracts'

import type { CATEGORIAS, Categoria, DondeSeVe, Grupo, GrupoId, Medida, Platillo } from '~/data/menu'

import type { LoDeLaCarta } from '../carta'
import { enCentavos, enPesos } from './traducir'
import { grupoDe, seccionesDe, traducirCarta } from './traducir-orden'

// LA CARTA QUE SE EDITA, DE IDA Y DE VUELTA: como la manda el motor para Negocio → Carta, y cómo se le pide cada cambio. Nada de
// esto pide ni guarda nada (eso es carta-editada.ts).

/** Lo que la lista no trae y se sabe por la ficha, o por la carta de Orden. */
export type Detalle = Pick<Platillo, 'nota' | 'medidas' | 'peso' | 'marcas' | 'grupos' | 'estacion'>
/** Una medida nueva gasta la receta completa. */
const RECETA_COMPLETA = 10_000

/** Los tres lugares donde se ve un platillo, y cómo les dice el motor. */
const LUGARES = { orden: 'puntoDeVenta', mesa: 'portal', llevar: 'paraLlevar' } as const satisfies Record<DondeSeVe, keyof FichaDePlatillo['seVe']>
export const DONDE = Object.keys(LUGARES) as readonly DondeSeVe[]
const ocultoEn = (seVe: FichaDePlatillo['seVe']) => DONDE.filter((d) => !seVe[LUGARES[d]])
const seVeEn = (oculto: readonly DondeSeVe[] = []) => Object.fromEntries(DONDE.map((d) => [LUGARES[d], !oculto.includes(d)]))
const medidasDe = (son: FichaDePlatillo['medidas']): readonly Medida[] => son.map((m, i) => ({ id: m.id, nombre: m.nombre, ...(i > 0 && { precio: enPesos(m.precioCentavos) }) }))

export const grupoDeBiblioteca = (g: GrupoDeBiblioteca): Grupo => grupoDe({ ...g, tipo: g.maximo === 1 ? 'unica' : 'multiple', obligatorio: g.minimo > 0 })
/** Y de regreso. Lo que gasta cada opción no se ve en la pantalla: se conserva. */
export function grupoParaElMotor(g: Grupo, hay: GrupoDeBiblioteca | null) {
  return {
    nombre: g.nombre,
    minimo: g.modo === 'una' ? 1 : (g.minimo ?? 0),
    maximo: g.modo === 'una' ? 1 : (g.maximo ?? null),
    opciones: g.opciones.map((o) => ({ id: o.id, nombre: o.nombre, precioCentavos: enCentavos(o.precio ?? 0), gasta: hay?.opciones.find((x) => x.id === o.id)?.gasta ?? [] })),
  }
}

export type CartaEditable = Readonly<{ categorias: typeof CATEGORIAS; grupos: Readonly<Record<string, Grupo>>; platillos: readonly Platillo[]; lo: LoDeLaCarta; /** Cómo se llama en el motor cada sección. */ seccion: ReadonlyMap<Categoria, string> }>

/** `ya`: la que se estaba viendo; sus secciones conservan su color. */
export function traducirParaEditar(c: CartaParaEditar, detalles: ReadonlyMap<string, Detalle>, ya?: CartaEditable | null): CartaEditable {
  const ids = seccionesDe(c.secciones, new Map([...(ya?.seccion ?? [])].map(([una, id]) => [id, una])))
  const grupos = Object.fromEntries(c.grupos.map((g) => [g.id, grupoDeBiblioteca(g)]))
  /** Los que lleva, en el orden en que se preguntan si ya se vio su ficha. */
  const susGrupos = (id: string) => {
    const lleva = c.grupos.filter((g) => g.loUsan.some((p) => p.id === id)).map((g) => g.id as GrupoId)
    const enOrden = (detalles.get(id)?.grupos ?? []).filter((g) => lleva.includes(g))
    return [...enOrden, ...lleva.filter((g) => !enOrden.includes(g))]
  }
  const platillos = c.secciones.flatMap((s, i) =>
    s.platillos.map((p): Platillo => {
      const { grupos: _, ...sabido } = detalles.get(p.id) ?? { nota: '' }
      const [lleva, oculto] = [susGrupos(p.id), ocultoEn(p.seVe)]
      return {
        ...sabido,
        id: p.id,
        nombre: p.nombre,
        categoria: ids[i],
        precio: enPesos(p.precioCentavos),
        ...(lleva.length && { grupos: lleva }),
        ...(oculto.length && { oculto }),
        ...(p.agotado && { agotado: true }),
        ...(p.foto && { foto: p.foto }),
        cuentas: { costo: p.costoCentavos, falta: p.falta, alcanza: p.alcanzaPara },
      }
    }),
  )
  // El que acaba de salir conserva lo que ya se sabía de él: su ficha puede seguir abierta, y si vuelve no llega en blanco.
  const archivados = c.archivados.map((p): Platillo => ({
    ...(ya?.platillos.find((x) => x.id === p.id) ?? { nota: '' }),
    id: p.id,
    nombre: p.nombre,
    categoria: ids[c.secciones.findIndex((s) => s.nombre === p.seccion)] ?? ids[0] ?? 'entradas',
    precio: enPesos(p.precioCentavos),
    baja: true,
  }))
  return {
    categorias: c.secciones.map((s, i) => ({ id: ids[i], nombre: s.nombre })),
    grupos,
    platillos: [...platillos, ...archivados],
    lo: { llego: true, grupos: c.grupos.map((g) => g.id as GrupoId), estaciones: c.estaciones, de: Object.fromEntries(c.secciones.map((s, i) => [ids[i], s.estacionId])), quitadas: { secciones: c.seccionesQuitadas, grupos: c.gruposQuitados } },
    seccion: new Map(c.secciones.map((s, i) => [ids[i], s.id])),
  }
}

const detalle = ({ nota, medidas, peso, marcas, grupos, estacion }: Detalle): Detalle => ({ nota, ...(medidas?.length && { medidas }), ...(peso && { peso }), ...(marcas?.length && { marcas }), ...(grupos?.length && { grupos }), ...(estacion && { estacion }) })
/** Lo que ya dice la carta de Orden: qué lleva, sus medidas y si se vende por peso. */
export const detallesDeOrden = (c: CartaEnPantalla): ReadonlyMap<string, Detalle> => new Map(traducirCarta(c).platillos.map((p) => [p.id, detalle(p)]))
/** La ficha, con las mismas palabras de la pantalla: así se sabe si sigue como la veía quien la cambió. */
export function detalleDeFicha(f: FichaDePlatillo): Detalle {
  const peso = f.vende.tipo === 'peso' ? { unidad: f.vende.unidad, minimo: Number(f.vende.minimo), sugeridas: f.vende.sugeridas.map(Number) } : undefined
  return detalle({ nota: f.descripcion ?? '', medidas: medidasDe(f.medidas), peso, marcas: f.marcas, grupos: f.grupoIds as readonly GrupoId[], estacion: f.estacionId ?? undefined })
}
export const platilloDeFicha = (f: FichaDePlatillo, seccion: CartaEditable['seccion']): Partial<Platillo> => ({
  ...detalleDeFicha(f),
  id: f.id,
  nombre: f.nombre,
  categoria: [...seccion].find(([, id]) => id === f.seccionId)?.[0],
  precio: enPesos(f.precioCentavos),
  oculto: ocultoEn(f.seVe),
})

const vacio = (v: unknown) => v === undefined || v === '' || (Array.isArray(v) && v.length === 0)
export const igual = (a: unknown, b: unknown) => (vacio(a) && vacio(b)) || JSON.stringify(a) === JSON.stringify(b)

/** Sólo lo que cambió. Con medidas, el precio del platillo es el de la primera y se manda con ellas. */
export function cambioParaElMotor(c: Partial<Platillo>, f: FichaDePlatillo, seccion: CartaEditable['seccion']) {
  const precio = c.precio === undefined ? undefined : enCentavos(c.precio)
  const medidas =
    'medidas' in c
      ? (c.medidas ?? []).map((m, i) => ({ id: m.id, nombre: m.nombre, precioCentavos: i ? enCentavos(m.precio ?? 0) : (precio ?? f.precioCentavos), recetaPb: f.medidas.find((x) => x.id === m.id)?.recetaPb ?? RECETA_COMPLETA }))
      : precio !== undefined && f.medidas.length
        ? f.medidas.map((m, i) => (i ? m : { ...m, precioCentavos: precio }))
        : undefined
  return {
    ...(c.nombre !== undefined && { nombre: c.nombre }),
    ...('nota' in c && { descripcion: c.nota || null }),
    ...(precio !== undefined && !medidas?.length && { precioCentavos: precio }),
    ...(medidas && { medidas }),
    ...(c.categoria && { seccionId: seccion.get(c.categoria) }),
    ...('estacion' in c && { estacionId: c.estacion ?? null }),
    ...('grupos' in c && { grupoIds: c.grupos ?? [] }),
    ...('oculto' in c && { seVe: seVeEn(c.oculto) }),
  }
}
