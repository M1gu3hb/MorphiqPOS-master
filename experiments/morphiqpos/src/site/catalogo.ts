import { useSyncExternalStore } from 'react'

import { MOTIVOS_CANCELAR, MOTIVOS_CORTESIA, MOTIVOS_DESCUENTO } from '~/data/caja'
import type { UnidadBase } from '~/data/medidas'

// CATÁLOGO E INSUMOS, DE EJEMPLO (P09): cómo se compra cada cosa, los motivos y cuándo avisar. Vive en este aparato. «Motor» lo
// sustituye con los mismos nombres.

export type Compra = Readonly<{ id: string; insumoId: string; insumo: string; empaque: string; trae: string; unidad: UnidadBase; gastoDiario: string | null }>
export type ParaQue = 'merma' | 'cancelar' | 'descuento' | 'cortesia'
export type MotivoDelNegocio = Readonly<{ id: string; nombre: string; veces: number }>
type Catalogo = Readonly<{
  compras: readonly Compra[]
  motivos: Readonly<Record<ParaQue, readonly MotivoDelNegocio[]>>
  avisos: Readonly<{ dias: number; apagaLaCarta: boolean }>
}>
export type CatalogoVivo = Catalogo & Readonly<{ puedeDeshacer: boolean; guardado: boolean }>
type No = Readonly<{ ok: false; porque: string }>
export type Hecho<Mas = unknown> = (Readonly<{ ok: true }> & Mas) | No

const compra = (insumo: string, empaque: string, trae: string, unidad: UnidadBase, gastoDiario: string | null): Compra => ({ id: `${insumo}-${empaque}`.toLowerCase(), insumoId: insumo.toLowerCase(), insumo, empaque, trae, unidad, gastoDiario })
const motivos = (nombres: readonly string[], veces: readonly number[]) => nombres.map((nombre, i): MotivoDelNegocio => ({ id: nombre.toLowerCase(), nombre, veces: veces[i] ?? 0 })).sort((a, b) => b.veces - a.veces)
const DE_FABRICA: Catalogo = {
  compras: [
    compra('Jitomate', 'Caja', '12000', 'g', '3000'),
    compra('Arroz', 'Costal', '25000', 'g', '2500'),
    compra('Aceite', 'Garrafa', '5000', 'ml', '900'),
    compra('Crema', 'Cubeta', '4000', 'ml', '1100'),
    compra('Arrachera', 'Paquete', '2500', 'g', '4200'),
    compra('Queso Oaxaca', 'Barra', '3000', 'g', '1800'),
    compra('Tortilla', 'Paquete', '80', 'pieza', '320'),
    compra('Refresco', 'Caja', '24', 'pieza', '46'),
  ],
  motivos: {
    merma: motivos(['Se echó a perder', 'Se cayó o se rompió', 'Salió mal de cocina', 'Degustación'], [11, 6, 4, 2]),
    cancelar: motivos(MOTIVOS_CANCELAR, [6, 8, 3, 2]),
    descuento: motivos(MOTIVOS_DESCUENTO, [6, 9, 5, 3, 0]),
    cortesia: motivos(MOTIVOS_CORTESIA, [7, 3, 4, 0]),
  },
  avisos: { dias: 2, apagaLaCarta: true },
}
export const CLAVE_DE_CATALOGO = 'morphiqpos-catalogo'
function leer(): Catalogo {
  try {
    const suyo = localStorage.getItem(CLAVE_DE_CATALOGO)
    if (suyo) return { ...DE_FABRICA, ...(JSON.parse(suyo) as Partial<Catalogo>) }
  } catch {
    // Lo que no se puede leer no cuenta.
  }
  return DE_FABRICA
}
let puesto = leer()
let guardado = true
let antes: Catalogo | null = null
let foto: CatalogoVivo | null = null
const oyentes = new Set<() => void>()

export const catalogoVivo = (): CatalogoVivo | null => (foto ??= { ...puesto, puedeDeshacer: antes !== null, guardado })
/** Nulo: todavía no llega. */
export const useCatalogo = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => oyentes.delete(o)
  }, catalogoVivo)
/** Los que se ofrecen al cancelar, descontar o invitar: los más usados, primero. */
export const useMotivos = (para: ParaQue): readonly string[] => useCatalogo()?.motivos[para].map((m) => m.nombre) ?? []

function guardar(c: Catalogo) {
  puesto = c
  guardado = true
  try {
    localStorage.setItem(CLAVE_DE_CATALOGO, JSON.stringify(c))
  } catch {
    guardado = false
  }
  foto = null
  oyentes.forEach((o) => o())
}
const no = (porque: string): No => ({ ok: false, porque })
const BIEN = { ok: true } as const
function hacer(luego: Partial<Catalogo>) {
  antes = puesto
  guardar({ ...puesto, ...luego })
  return BIEN
}
const igual = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0

export function ponerTrae(id: string, trae: string, unidad: UnidadBase): Hecho {
  const suya = puesto.compras.find((c) => c.id === id)
  if (!suya) return no('Ya no está en la lista.')
  if (suya.unidad !== unidad) return no(`${suya.insumo} se cuenta en ${{ g: 'kilos', ml: 'litros', pieza: 'piezas' }[suya.unidad]}.`)
  return suya.trae === trae ? BIEN : hacer({ compras: puesto.compras.map((c) => (c.id === id ? { ...c, trae } : c)) })
}
export function anadirCompra(que: { insumo: string; empaque: string; trae: string; unidad: UnidadBase }): Hecho<{ id: string }> {
  const ya = puesto.compras.find((c) => igual(c.insumo, que.insumo))
  if (ya && ya.unidad !== que.unidad) return no(`${ya.insumo} se cuenta en ${{ g: 'kilos', ml: 'litros', pieza: 'piezas' }[ya.unidad]}.`)
  if (puesto.compras.some((c) => igual(c.insumo, que.insumo) && igual(c.empaque, que.empaque))) return no(`${que.empaque} de ${que.insumo.toLowerCase()} ya está.`)
  const nueva = compra(ya?.insumo ?? que.insumo, que.empaque, que.trae, que.unidad, ya?.gastoDiario ?? null)
  hacer({ compras: [nueva, ...puesto.compras] })
  return { ok: true, id: nueva.id }
}
export const quitarCompra = (id: string): Hecho => hacer({ compras: puesto.compras.filter((c) => c.id !== id) })

const conMotivos = (para: ParaQue, suyos: readonly MotivoDelNegocio[]) => hacer({ motivos: { ...puesto.motivos, [para]: suyos } })
function sirve(para: ParaQue, nombre: string, menos?: string): No | null {
  if (!nombre) return no('Escribe el motivo.')
  return puesto.motivos[para].some((m) => m.id !== menos && igual(m.nombre, nombre)) ? no('Ese ya está.') : null
}
export function anadirMotivo(para: ParaQue, escrito: string): Hecho<{ id: string }> {
  const nombre = escrito.trim()
  const mal = sirve(para, nombre)
  if (mal) return mal
  const id = `${nombre.toLowerCase()}-${Date.now().toString(36)}`
  conMotivos(para, [...puesto.motivos[para], { id, nombre, veces: 0 }])
  return { ok: true, id }
}
export function ponerMotivo(para: ParaQue, id: string, escrito: string): Hecho {
  const nombre = escrito.trim()
  if (puesto.motivos[para].some((m) => m.id === id && m.nombre === nombre)) return BIEN
  return sirve(para, nombre, id) ?? conMotivos(para, puesto.motivos[para].map((m) => (m.id === id ? { ...m, nombre } : m)))
}
export function quitarMotivo(para: ParaQue, id: string): Hecho {
  const quedan = puesto.motivos[para].filter((m) => m.id !== id)
  return quedan.length ? conMotivos(para, quedan) : no('Tiene que quedar uno.')
}
export const ponerDiasDeAviso = (dias: number): Hecho => (puesto.avisos.dias === dias ? BIEN : hacer({ avisos: { ...puesto.avisos, dias } }))
export const ponerApagaLaCarta = (apagaLaCarta: boolean): Hecho => hacer({ avisos: { ...puesto.avisos, apagaLaCarta } })

/** El último cambio, uno solo. */
export function deshacerCatalogo(): Hecho {
  if (!antes) return no('No hay nada que deshacer.')
  const vuelve = antes
  antes = null
  guardar(vuelve)
  return BIEN
}
export function reintentarCatalogo(): Hecho {
  guardar(puesto)
  return guardado ? BIEN : no('Este aparato no dejó guardarlo. Libera espacio e inténtalo otra vez.')
}
