import { useSyncExternalStore } from 'react'

import { AVISOS, type Aviso, type Entera } from '~/data/quien-se-entera'
import { FAMILIA_IDS, type Familia } from '~/sonido/mapa'

import { prefs, setPersonal } from './prefs'

// QUÉ SE AVISA Y A QUIÉN, DE EJEMPLO (P11): vive en este aparato. «Motor» lo sustituye con los mismos nombres. Qué tan
// fuerte suena es de cada aparato y ya existe (site/prefs.ts).

export type Regla = Readonly<{ a: Entera; /** Minutos sin que nadie vaya para que suba a gerencia. Cero: no sube. */ sube: number }>
export type Reglas = Readonly<Record<Aviso, Regla>>
/** Con qué suena en todos los aparatos, y si suena en el celular de quien pide por el portal. */
export type Voz = Readonly<{ familia: Familia; portal: boolean }>
export type AvisosVivos = Readonly<{ reglas: Reglas; voz: Voz; puedeDeshacer: boolean; guardado: boolean }>
export type Hecho = Readonly<{ ok: true }> | Readonly<{ ok: false; porque: string }>

export const DE_FABRICA: Reglas = {
  llama: { a: 'mesero', sube: 2 },
  cuenta: { a: 'mesero', sube: 5 },
  lista: { a: 'mesero', sube: 5 },
  comanda: { a: 'cocina', sube: 0 },
  acaba: { a: 'gerencia', sube: 0 },
  corte: { a: 'duena', sube: 0 },
}
const CLAVE = 'morphiqpos-avisos'
type Todo = Readonly<{ reglas: Reglas; voz: Voz }>
function leer(): Todo {
  const voz: Voz = { familia: prefs().familia, portal: false }
  try {
    const suyas = localStorage.getItem(CLAVE)
    if (suyas) {
      const s = JSON.parse(suyas) as Partial<Todo>
      return { reglas: { ...DE_FABRICA, ...s.reglas }, voz: { ...voz, portal: s.voz?.portal === true } }
    }
  } catch {
    // Lo que no se puede leer no cuenta.
  }
  return { reglas: DE_FABRICA, voz }
}
let puestas = leer()
let guardado = true
let antes: Todo | null = null
let foto: AvisosVivos | null = null
const oyentes = new Set<() => void>()
export const avisosVivos = (): AvisosVivos | null => (foto ??= { ...puestas, puedeDeshacer: antes !== null, guardado })
/** Nulo: todavía no llegan. */
export const useAvisosDelNegocio = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => oyentes.delete(o)
  }, avisosVivos)

function guardar(r: Todo) {
  puestas = r
  guardado = true
  try {
    localStorage.setItem(CLAVE, JSON.stringify(r))
  } catch {
    guardado = false
  }
  foto = null
  oyentes.forEach((o) => o())
}
const BIEN = { ok: true } as const
export function ponerRegla(cual: Aviso, que: Partial<Regla>): Hecho {
  const { [cual]: ahora } = puestas.reglas
  const luego = { ...ahora, ...que }
  if (!AVISOS[cual].quienes.includes(luego.a)) return { ok: false, porque: 'A ese puesto no le toca.' }
  if (luego.a === ahora.a && luego.sube === ahora.sube) return BIEN
  antes = puestas
  guardar({ ...puestas, reglas: { ...puestas.reglas, [cual]: luego } })
  return BIEN
}
/** La voz es la misma en todos los aparatos del negocio. */
export function ponerVoz(que: Partial<Voz>): Hecho {
  const voz = { ...puestas.voz, ...que }
  if (!FAMILIA_IDS.includes(voz.familia)) return { ok: false, porque: 'Esa voz no existe.' }
  if (voz.familia === puestas.voz.familia && voz.portal === puestas.voz.portal) return BIEN
  antes = puestas
  setPersonal('familia', voz.familia)
  guardar({ ...puestas, voz })
  return BIEN
}
/** El último cambio, uno solo. */
export function deshacerAvisos(): Hecho {
  if (!antes) return { ok: false, porque: 'No hay nada que deshacer.' }
  const vuelve = antes
  antes = null
  setPersonal('familia', vuelve.voz.familia)
  guardar(vuelve)
  return BIEN
}
export function reintentarAvisos(): Hecho {
  guardar(puestas)
  return guardado ? BIEN : { ok: false, porque: 'Este aparato no dejó guardarlo. Libera espacio e inténtalo otra vez.' }
}
