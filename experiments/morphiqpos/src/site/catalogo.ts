import { useSyncExternalStore } from 'react'

import type { UnidadBase } from '~/data/medidas'
import { MOTIVOS_DE_SIEMPRE, type MotivoDelNegocio, type ParaQue } from '~/data/motivos'

import { catalogoDelMotor as delMotor } from './datos/catalogo-vivo'

// CATÁLOGO E INSUMOS (P09): cómo se compra cada cosa, los motivos y cuándo avisar. Aquí se revisa lo que se escribe y se dice por qué no.
// En la demostración es de ejemplo y vive en este aparato; con el motor es del negocio y lo guarda el servidor (datos/catalogo-vivo.ts).

export type Compra = Readonly<{ id: string; insumoId: string; insumo: string; empaque: string; trae: string; unidad: UnidadBase; gastoDiario: string | null }>
export type { MotivoDelNegocio, ParaQue } from '~/data/motivos'
type Catalogo = Readonly<{
  compras: readonly Compra[]
  motivos: Readonly<Record<ParaQue, readonly MotivoDelNegocio[]>>
  avisos: Readonly<{ dias: number; apagaLaCarta: boolean }>
}>
export type CatalogoVivo = Catalogo &
  Readonly<{
    puedeDeshacer: boolean
    guardado: boolean
    /** Las listas que aquí sólo se ven. */
    fijos?: readonly ParaQue[]
    /** El plan del negocio no trae inventario: sólo los motivos de la venta. */
    sinAlmacen?: true
  }>
type No = Readonly<{ ok: false; porque: string }>
/** `va`: sólo con el motor, cuando el servidor ya lo guardó. `false`: después se cambió otra cosa y va con ésa. */
export type Hecho<Mas = unknown> = (Readonly<{ ok: true; va?: Promise<boolean> }> & Mas) | No

const compra = (insumo: string, empaque: string, trae: string, unidad: UnidadBase, gastoDiario: string | null): Compra => ({ id: `${insumo}-${empaque}`.toLowerCase(), insumoId: insumo.toLowerCase(), insumo, empaque, trae, unidad, gastoDiario })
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
  motivos: MOTIVOS_DE_SIEMPRE,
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

const deEjemplo = (): CatalogoVivo | null => (foto ??= { ...puesto, puedeDeshacer: antes !== null, guardado })
export const catalogoVivo = delMotor?.catalogoVivo ?? deEjemplo
const useDeEjemplo = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => oyentes.delete(o)
  }, deEjemplo)
/** Nulo: todavía no llega. */
export const useCatalogo: () => CatalogoVivo | null = delMotor?.useCatalogo ?? useDeEjemplo
/** Por qué no llega. En la demostración no pasa. */
export const usePorQue: () => string | undefined = delMotor?.usePorQue ?? (() => undefined)
export const reintentarLlegar = () => delMotor?.reintentarLlegar()
/** Los que se ofrecen al cancelar, descontar o invitar: los más usados, primero. Con el motor, en el orden en que los puso el negocio. */
export const useMotivos: (para: ParaQue) => readonly string[] = delMotor?.useMotivos ?? ((para) => useDeEjemplo()?.motivos[para].map((m) => m.nombre) ?? [])
/** Lo que se ve ahora. Vacío: no ha llegado. */
const compras = () => catalogoVivo()?.compras ?? []
const motivosDe = (para: ParaQue) => catalogoVivo()?.motivos[para] ?? []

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
  const suya = compras().find((c) => c.id === id)
  if (!suya) return no('Ya no está en la lista.')
  if (suya.unidad !== unidad) return no(`${suya.insumo} se cuenta en ${{ g: 'kilos', ml: 'litros', pieza: 'piezas' }[suya.unidad]}.`)
  if (Number(suya.trae) === Number(trae)) return BIEN
  return delMotor ? delMotor.trae(suya, trae) : hacer({ compras: puesto.compras.map((c) => (c.id === id ? { ...c, trae } : c)) })
}
export function anadirCompra(que: { insumo: string; empaque: string; trae: string; unidad: UnidadBase }): Hecho<{ id: string }> {
  const ya = compras().find((c) => igual(c.insumo, que.insumo))
  if (ya && ya.unidad !== que.unidad) return no(`${ya.insumo} se cuenta en ${{ g: 'kilos', ml: 'litros', pieza: 'piezas' }[ya.unidad]}.`)
  if (compras().some((c) => igual(c.insumo, que.insumo) && igual(c.empaque, que.empaque))) return no(`${que.empaque} de ${que.insumo.toLowerCase()} ya está.`)
  if (delMotor) return delMotor.anade(que)
  const nueva = compra(ya?.insumo ?? que.insumo, que.empaque, que.trae, que.unidad, ya?.gastoDiario ?? null)
  hacer({ compras: [nueva, ...puesto.compras] })
  return { ok: true, id: nueva.id }
}
export function quitarCompra(id: string): Hecho {
  if (!delMotor) return hacer({ compras: puesto.compras.filter((c) => c.id !== id) })
  const suya = compras().find((c) => c.id === id)
  return suya ? delMotor.quita(suya) : BIEN
}

const conMotivos = (para: ParaQue, suyos: readonly MotivoDelNegocio[]): Hecho => (delMotor ? delMotor.motivos(para, suyos) : hacer({ motivos: { ...puesto.motivos, [para]: suyos } }))
function sirve(para: ParaQue, nombre: string, menos?: string): No | null {
  if (!nombre) return no('Escribe el motivo.')
  return motivosDe(para).some((m) => m.id !== menos && igual(m.nombre, nombre)) ? no('Ese ya está.') : null
}
export function anadirMotivo(para: ParaQue, escrito: string): Hecho<{ id: string }> {
  const nombre = escrito.trim()
  const mal = sirve(para, nombre)
  if (mal) return mal
  const id = `${nombre.toLowerCase()}-${Date.now().toString(36)}`
  const h = conMotivos(para, [...motivosDe(para), { id, nombre, veces: 0 }])
  return h.ok ? { ...h, id } : h
}
export function ponerMotivo(para: ParaQue, id: string, escrito: string): Hecho {
  const nombre = escrito.trim()
  if (motivosDe(para).some((m) => m.id === id && m.nombre === nombre)) return BIEN
  return sirve(para, nombre, id) ?? conMotivos(para, motivosDe(para).map((m) => (m.id === id ? { ...m, nombre } : m)))
}
export function quitarMotivo(para: ParaQue, id: string): Hecho {
  const quedan = motivosDe(para).filter((m) => m.id !== id)
  return quedan.length ? conMotivos(para, quedan) : no('Tiene que quedar uno.')
}
export const ponerDiasDeAviso = (dias: number): Hecho => (puesto.avisos.dias === dias ? BIEN : hacer({ avisos: { ...puesto.avisos, dias } }))
export const ponerApagaLaCarta = (apagaLaCarta: boolean): Hecho => hacer({ avisos: { ...puesto.avisos, apagaLaCarta } })

/** El último cambio, uno solo. */
export function deshacerCatalogo(): Hecho {
  if (delMotor) return delMotor.deshacer()
  if (!antes) return no('No hay nada que deshacer.')
  const vuelve = antes
  antes = null
  guardar(vuelve)
  return BIEN
}
export function reintentarCatalogo(): Hecho {
  if (delMotor) return delMotor.reintentar()
  guardar(puesto)
  return guardado ? BIEN : no('Este aparato no dejó guardarlo. Libera espacio e inténtalo otra vez.')
}
