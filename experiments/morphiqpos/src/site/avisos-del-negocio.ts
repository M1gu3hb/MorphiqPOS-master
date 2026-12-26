import { useSyncExternalStore } from 'react'

import { AVISOS, type Aviso, type Entera } from '~/data/quien-se-entera'
import type { MomentoId } from '~/momentos'
import { esMomento, limpiarAMano } from '~/sonido/a-mano'
import { esReceta, type Receta } from '~/sonido/biblioteca'
import { FAMILIA_IDS, type Familia, type SonidosAMano } from '~/sonido/mapa'

import { alCambiarPrefs, prefs, setPersonal } from './prefs'

// QUÉ SE AVISA Y A QUIÉN, DE EJEMPLO (P11): vive en este aparato. Con el motor lo sustituye datos/avisos-vivos.ts, con los mismos
// nombres (datos/avisos.ts escoge). Qué tan fuerte suena es de cada aparato y ya existe (site/prefs.ts).

export type Regla = Readonly<{ a: Entera; /** Minutos sin que nadie vaya para que suba a gerencia. Cero: no sube. */ sube: number }>
export type Reglas = Readonly<Record<Aviso, Regla>>
/** Con qué suena en todos los aparatos: la familia y, encima, lo elegido a mano. Y si suena en el celular de quien pide por el portal. */
export type Voz = Readonly<{ familia: Familia; aMano: SonidosAMano; portal: boolean }>
export type AvisosVivos = Readonly<{ reglas: Reglas; voz: Voz; puedeDeshacer: boolean; guardado: boolean; /** Va en camino al servidor. Aquí se guarda al instante. */ guardando?: boolean }>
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
/** La familia y lo elegido a mano ya los guarda site/prefs.ts, de donde los lee el sonido: aquí no se guardan dos veces. */
type Suyo = Readonly<{ reglas: Reglas; portal: boolean }>
type Todo = Readonly<{ reglas: Reglas; voz: Voz }>
function leer(): Suyo {
  try {
    const suyas = localStorage.getItem(CLAVE)
    if (suyas) {
      const s = JSON.parse(suyas) as Partial<Todo>
      return { reglas: { ...DE_FABRICA, ...s.reglas }, portal: s.voz?.portal === true }
    }
  } catch {
    // Lo que no se puede leer no cuenta.
  }
  return { reglas: DE_FABRICA, portal: false }
}
let puestas = /* @__PURE__ */ leer()
let guardado = true
/** Lo de antes de cada cambio: se eligen sesenta sonidos de corrido, y cada uno se puede deshacer. */
const CUANTOS_ATRAS = 100
let antes: readonly Todo[] = []
let foto: AvisosVivos | null = null
const oyentes = new Set<() => void>()
const todo = (): Todo => ({ reglas: puestas.reglas, voz: { familia: prefs().familia, aMano: prefs().aMano, portal: puestas.portal } })
export const avisosVivos = (): AvisosVivos | null => (foto ??= { ...todo(), puedeDeshacer: antes.length > 0, guardado })
const avisar = () => {
  foto = null
  oyentes.forEach((o) => o())
}
// Desde el panel de la demostración también se cambian.
if (typeof __MOTOR__ === 'undefined' || !__MOTOR__) alCambiarPrefs(() => {
  const { familia, aMano } = prefs()
  if (foto && (foto.voz.familia !== familia || foto.voz.aMano !== aMano)) avisar()
})
/** Nulo: todavía no llegan. */
export const useAvisosDelNegocio = () =>
  useSyncExternalStore((o) => {
    oyentes.add(o)
    return () => oyentes.delete(o)
  }, avisosVivos)

/** Por qué no llegan: aquí siempre están. */
export const usePorQueNoLlegan = (): string | null => null
/** A quién se le avisa de eso. Nulo: como siempre; en el ejemplo la regla sólo se enseña. */
export const aQuienSeAvisa = (_cual: Aviso): Entera | null => null

function guardar({ reglas, voz }: Todo) {
  puestas = { reglas, portal: voz.portal }
  guardado = true
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ reglas, voz: { portal: voz.portal } }))
  } catch {
    guardado = false
  }
  if (prefs().familia !== voz.familia) setPersonal('familia', voz.familia)
  if (prefs().aMano !== voz.aMano) setPersonal('aMano', voz.aMano)
  avisar()
}
function cambiar(luego: Todo) {
  antes = [...antes.slice(1 - CUANTOS_ATRAS), todo()]
  guardar(luego)
}
const BIEN = { ok: true } as const
export function ponerRegla(cual: Aviso, que: Partial<Regla>): Hecho {
  const { [cual]: ahora } = puestas.reglas
  const luego = { ...ahora, ...que }
  if (!AVISOS[cual].quienes.includes(luego.a)) return { ok: false, porque: 'A ese puesto no le toca.' }
  if (luego.a === ahora.a && luego.sube === ahora.sube) return BIEN
  cambiar({ ...todo(), reglas: { ...puestas.reglas, [cual]: luego } })
  return BIEN
}
const iguales = (a: SonidosAMano, b: SonidosAMano) => {
  const de = Object.entries(a)
  return de.length === Object.keys(b).length && de.every(([id, r]) => b[id as MomentoId] === r)
}
/** La voz es la misma en todos los aparatos del negocio. */
export function ponerVoz(que: Partial<Voz>): Hecho {
  const { voz: ahora } = todo()
  const voz = { ...ahora, ...que, aMano: limpiarAMano(que.aMano ?? ahora.aMano) ?? {} }
  if (!FAMILIA_IDS.includes(voz.familia)) return { ok: false, porque: 'Esa voz no existe.' }
  if (voz.familia === ahora.familia && voz.portal === ahora.portal && iguales(voz.aMano, ahora.aMano)) return BIEN
  cambiar({ ...todo(), voz })
  return BIEN
}
/** Qué suena en un momento. Nulo: como estaba, lo de la familia. */
export function ponerSonido(id: MomentoId, r: Receta | null): Hecho {
  if (!esMomento(id) || (r !== null && !esReceta(r))) return { ok: false, porque: 'Ese sonido no existe.' }
  const { [id]: _, ...resto } = prefs().aMano
  return ponerVoz({ aMano: r ? { ...resto, [id]: r } : resto })
}
/** El último cambio; otra vez, el de antes. */
export function deshacerAvisos(): Hecho {
  const vuelve = antes.at(-1)
  if (!vuelve) return { ok: false, porque: 'No hay nada que deshacer.' }
  antes = antes.slice(0, -1)
  guardar(vuelve)
  return BIEN
}
export function reintentarAvisos(): Hecho {
  // Lo elegido a mano pudo quedarse sin guardar por lo mismo.
  setPersonal('aMano', { ...prefs().aMano })
  guardar(todo())
  return guardado ? BIEN : { ok: false, porque: 'Este aparato no dejó guardarlo. Libera espacio e inténtalo otra vez.' }
}
