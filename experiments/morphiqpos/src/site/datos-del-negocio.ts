import { useSyncExternalStore } from 'react'

import { CLIENTES_EJEMPLO } from '~/data/clientes'
import { cartaViva, CATEGORIAS } from '~/data/menu'
import { equipo } from '~/data/personal'
import { SEMANA } from '~/data/restaurante'
import { escribeTabla, leeCarta, type Traida } from '~/data/tablas'

import { darDeAlta, darDeBaja, enCarta, ponerPrecio } from './carta'
import { mapa } from './mapa'
import { negocio } from './negocio-vivo'

// LOS DATOS DEL NEGOCIO, DE EJEMPLO (P12): sacarlos, traer una carta y empezar en ceros. «Motor» lo sustituye con los mismos
// nombres. Aquí, dejar en ceros sólo se cuenta: no borra nada del turno de ejemplo.

export type Cosa = 'carta' | 'clientes' | 'ventas' | 'todo'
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
export type Archivo = Readonly<{ nombre: string; texto: string; tipo: string }>
/** Para dejar en ceros se escribe el nombre del negocio, con o sin acentos y mayúsculas. */
export const elNombre = () => negocio().nombre
const llano = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase()
export const esElNombre = (t: string) => llano(t) === llano(elNombre())
/** Lo más que pesa un archivo que se trae. */
const PESO = 2_000_000

const DE_PRUEBA = { ventas: 214, abiertas: 3, cortes: 12 }
const CLAVE = 'morphiqpos-ceros'
let enCeros = false
try {
  enCeros = localStorage.getItem(CLAVE) === 'si'
} catch {
  // Sin dónde guardarlo: empieza como de fábrica.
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
  foto = { hay: { ...(enCeros ? { ventas: 0, abiertas: 0, cortes: 0 } : DE_PRUEBA), ...quedan }, enCeros, siguiente: 1, desde: null, puedeDeshacer: regresa !== null }
  return foto
}
/** Nulo: todavía no llegan. */
export const useDatosDelNegocio = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => oyentes.delete(o)
  }, datosVivos)

const seccion = (id: string) => CATEGORIAS.find((c) => c.id === id)?.nombre ?? id
const TABLAS = {
  carta: () => [['Nombre', 'Sección', 'Precio', 'Descripción'], ...enCarta(cartaViva()).map((p) => [p.nombre, seccion(p.categoria), p.precio.toFixed(2), p.nota])],
  clientes: () => [['Nombre', 'Teléfono', 'Visitas', 'Ha gastado'], ...CLIENTES_EJEMPLO.map((c) => [c.nombre, c.telefono, c.visitas, c.gasto.toFixed(2)])],
  ventas: () => [['Día', 'Venta'], ...(enCeros ? [] : SEMANA.map((d) => [d.nombre, d.venta.toFixed(2)]))],
}
const hoy = () => new Date().toLocaleDateString('en-CA')
/** Lo que se descarga: una tabla para Excel, o el respaldo con todas. */
export async function archivoDe(cosa: Cosa): Promise<(Readonly<{ ok: true }> & Archivo) | No> {
  if (cosa !== 'todo') return { ok: true, nombre: `${cosa}-${hoy()}.csv`, texto: escribeTabla(TABLAS[cosa]()), tipo: 'text/csv;charset=utf-8' }
  const todo = Object.fromEntries(Object.entries(TABLAS).map(([de, tabla]) => [de, tabla()]))
  return { ok: true, nombre: `respaldo-${hoy()}.json`, texto: JSON.stringify({ hecho: 'morphiqpos', version: 1, ...todo }, null, 1), tipo: 'application/json' }
}

/** De un respaldo se trae su carta. */
function tablaDe(texto: string): string {
  if (!texto.trimStart().startsWith('{')) return texto
  try {
    const r = JSON.parse(texto) as { hecho?: unknown; carta?: unknown }
    if (r.hecho === 'morphiqpos' && Array.isArray(r.carta)) return escribeTabla(r.carta.filter(Array.isArray).map((f) => f.map(String)))
  } catch {
    // No es un respaldo: se lee como tabla y ahí se dice qué falta.
  }
  return texto
}
export const revisarCarta = (texto: string): Traida | No => (texto.length > PESO ? { ok: false, porque: 'Pesa demasiado. Pártelo en dos.' } : leeCarta(tablaDe(texto), enCarta(cartaViva())))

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
  enCeros = true
  regresa = null
  try {
    localStorage.setItem(CLAVE, 'si')
  } catch {
    // Se queda en ceros hasta cerrar.
  }
  avisa()
  return { ok: true, autorizo: quien.corto }
}
