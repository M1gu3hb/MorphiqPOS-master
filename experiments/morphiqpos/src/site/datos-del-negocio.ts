import { useSyncExternalStore } from 'react'

import { CLIENTES_EJEMPLO } from '~/data/clientes'
import { cartaViva, CATEGORIAS } from '~/data/menu'
import { equipo } from '~/data/personal'
import { SEMANA } from '~/data/restaurante'
import { enArchivo, llano, revisa, type Archivo, type Cosa, type Traida } from '~/data/tablas'

import { darDeAlta, darDeBaja, enCarta, ponerPrecio } from './carta'
import { mapa } from './mapa'
import { negocio } from './negocio-vivo'

// LOS DATOS DEL NEGOCIO, DE EJEMPLO (P12): sacarlos, traer una carta y empezar en ceros. Con el motor contesta
// datos/datos-vivos.ts, con los mismos nombres. Aquí, dejar en ceros sólo se cuenta: no borra nada del turno de ejemplo.

export type { Archivo, Cosa } from '~/data/tablas'
export type Cuantos = Readonly<{ ventas: number; abiertas: number; cortes: number; carta: number; mesas: number; equipo: number; clientes: number }>
export type DatosVivos = Readonly<{
  hay: Cuantos
  enCeros: boolean
  /** El número que sigue, según «Ticket y folios». */
  siguiente: number
  /** Desde qué día vende de verdad. Con esto, dejar en ceros ya no se ofrece. */
  desde: string | null
  puedeDeshacer: boolean
}>
export type No = Readonly<{ ok: false; porque: string }>
export type Hecho = Readonly<{ ok: true }> | No
/** Para dejar en ceros se escribe el nombre del negocio, con o sin acentos y mayúsculas. */
export const elNombre = () => negocio().nombre
export const esElNombre = (t: string) => llano(t) === llano(elNombre())
const DE_PRUEBA = { ventas: 214, abiertas: 3, cortes: 12 }
const CLAVE = 'morphiqpos-ceros'
let guardado: boolean | undefined
/** Se lee hasta que alguien lo pregunta. */
function estaEnCeros() {
  if (guardado !== undefined) return guardado
  try {
    guardado = localStorage.getItem(CLAVE) === 'si'
  } catch {
    guardado = false // Sin dónde guardarlo: empieza como de fábrica.
  }
  return guardado
}
let regresa: (() => void) | null = null
let foto: DatosVivos | null = null
const oyentes = new Set<() => void>()
const avisa = () => {
  foto = null
  oyentes.forEach((o) => o())
}
export function datosVivos(): DatosVivos | null {
  const quedan = { carta: enCarta(cartaViva()).length, mesas: mapa().mesas.length, equipo: equipo().length, clientes: CLIENTES_EJEMPLO.length }
  // La carta, el mapa y el equipo cambian en su pantalla.
  if (foto && (Object.keys(quedan) as (keyof typeof quedan)[]).every((k) => foto?.hay[k] === quedan[k])) return foto
  const enCeros = estaEnCeros()
  foto = { hay: { ...(enCeros ? { ventas: 0, abiertas: 0, cortes: 0 } : DE_PRUEBA), ...quedan }, enCeros, siguiente: 1, desde: null, puedeDeshacer: regresa !== null }
  return foto
}
/** Nulo: todavía no llegan. */
export const useDatosDelNegocio = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => oyentes.delete(o)
  }, datosVivos)
/** Por qué no llegan. Los de ejemplo ya están aquí. */
export const usePorQueFaltan = () => ''

const seccion = (id: string) => CATEGORIAS.find((c) => c.id === id)?.nombre ?? id
const TABLAS = {
  carta: () => [['Nombre', 'Sección', 'Precio', 'Descripción'], ...enCarta(cartaViva()).map((p) => [p.nombre, seccion(p.categoria), p.precio.toFixed(2), p.nota])],
  clientes: () => [['Nombre', 'Teléfono', 'Visitas', 'Ha gastado'], ...CLIENTES_EJEMPLO.map((c) => [c.nombre, c.telefono, c.visitas, c.gasto.toFixed(2)])],
  ventas: () => [['Día', 'Venta'], ...(estaEnCeros() ? [] : SEMANA.map((d) => [d.nombre, d.venta.toFixed(2)]))],
}
const LAS_TRES = ['carta', 'clientes', 'ventas'] as const
export async function archivoDe(cosa: Cosa): Promise<(Readonly<{ ok: true }> & Archivo) | No> {
  return { ok: true, ...enArchivo(cosa, Object.fromEntries((cosa === 'todo' ? LAS_TRES : [cosa]).map((una) => [una, TABLAS[una]()]))) }
}
export const revisarCarta = (texto: string): Traida | No => revisa(texto, enCarta(cartaViva()))

/** Pone lo revisado. Lo que ya no está en el archivo se queda como estaba. */
export async function traerCarta({ nuevos, cambian }: Traida): Promise<Hecho> {
  const altas = nuevos.map((p) => darDeAlta({ ...p, nota: '' }))
  cambian.forEach((p) => ponerPrecio(p.id, p.precio))
  regresa = () => {
    altas.forEach((id) => typeof id === 'string' && darDeBaja(id, true))
    cambian.forEach((p) => ponerPrecio(p.id, p.antes))
  }
  avisa()
  return { ok: true }
}
export async function deshacerTraida(): Promise<Hecho> {
  if (!regresa) return { ok: false, porque: 'No hay nada que deshacer.' }
  regresa()
  regresa = null
  avisa()
  return { ok: true }
}
/** Antes guarda un respaldo. No se deshace. */
export async function dejarEnCeros({ nombre, pin }: { nombre: string; pin: string }): Promise<Readonly<{ ok: true; autorizo: string }> | No> {
  if (!esElNombre(nombre)) return { ok: false, porque: `Escribe «${elNombre()}».` }
  const quien = equipo().find((p) => p.rol === 'duena' && p.pin === pin)
  if (!quien) return { ok: false, porque: 'Ese PIN no es de administración.' }
  guardado = true
  regresa = null
  try {
    localStorage.setItem(CLAVE, 'si')
  } catch {
    // Se queda en ceros hasta cerrar.
  }
  avisa()
  return { ok: true, autorizo: quien.corto }
}
