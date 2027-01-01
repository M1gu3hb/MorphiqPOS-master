import { TOPE } from '~/data/aguante'

// EL TELÉFONO Y SU CONEXIÓN CON EL SERVIDOR. Quién es este teléfono lo dice una cookie que la página no puede leer: aquí nunca
// se guarda ni se manda una llave.

type Caja = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type Accion = 'sentarse' | 'mesa-del-comensal' | 'carta-del-comensal' | 'gesto-del-comensal'
/** `SIN_RESPUESTA`: no se sabe si llegó. `SERVIDOR`: llegó y tronó. Lo demás es un «no» del servidor, con su nombre. */
export type Contesta<T> = { ok: true; datos: T } | { ok: false; codigo: string; /** Cuántos segundos hay que esperar. */ espera?: number }
/** En las pruebas es de mentira. */
export type Telefono = {
  /** `tope`: cuánto se le espera (ms). */
  pide: <T>(accion: Accion, cuerpo: object, tope?: number) => Promise<Contesta<T>>
  /** Lo comparten las pestañas de este teléfono; `propio` es sólo de ésta. */
  disco: Caja
  propio: Caja
  hayRed: () => boolean
  oyeRed: (f: () => void) => () => void
  seVe: () => boolean
  oyeVista: (f: () => void) => () => void
  /** Alguien tocó la página. */
  oyeToque: (f: () => void) => () => void
  ahora: () => number
  luego: (f: () => void, ms: number) => () => void
  id: () => string
  /** La misma pestaña se recargó o regresó: no es alguien que acaba de leer el código. */
  recargada: () => boolean
}

async function pide<T>(accion: Accion, cuerpo: object, tope = TOPE): Promise<Contesta<T>> {
  const corta = new AbortController()
  const reloj = setTimeout(() => corta.abort(), tope)
  try {
    const r = await fetch(`/api/motor/${accion}`, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'content-type': 'application/json', 'x-morphiqpos-request': '1' }, body: JSON.stringify(cuerpo), signal: corta.signal })
    const c = (await r.json()) as { ok?: boolean; datos?: T; error?: { codigo?: string; datos?: { esperaSegundos?: unknown } } }
    if (r.ok && c.ok) return { ok: true, datos: c.datos as T }
    if (r.status >= 500 || !c.error?.codigo) return { ok: false, codigo: 'SERVIDOR' }
    const espera = c.error.datos?.esperaSegundos
    return { ok: false, codigo: c.error.codigo, ...(typeof espera === 'number' && { espera }) }
  } catch {
    return { ok: false, codigo: 'SIN_RESPUESTA' }
  } finally {
    clearTimeout(reloj)
  }
}

/** El navegador puede no dejar guardar (modo privado, sin espacio): entonces lo recuerda la página mientras viva. */
function caja(de: () => Storage): Caja {
  const m = new Map<string, string>()
  const intenta = <T>(f: () => T, siNo: () => T) => {
    try {
      return f()
    } catch {
      return siNo()
    }
  }
  return {
    getItem: (k) => m.get(k) ?? intenta(() => de().getItem(k), () => null),
    setItem: (k, v) => intenta(() => (de().setItem(k, v), void m.delete(k)), () => void m.set(k, v)),
    removeItem: (k) => (m.delete(k), intenta(() => de().removeItem(k), () => {})),
  }
}
const oye = (donde: EventTarget, cuales: readonly string[], f: () => void) => {
  cuales.forEach((c) => donde.addEventListener(c, f))
  return () => cuales.forEach((c) => donde.removeEventListener(c, f))
}

export const telefonoReal = (): Telefono => ({
  pide,
  disco: caja(() => localStorage),
  propio: caja(() => sessionStorage),
  hayRed: () => navigator.onLine,
  oyeRed: (f) => oye(window, ['online', 'offline'], f),
  seVe: () => document.visibilityState !== 'hidden',
  oyeVista: (f) => oye(document, ['visibilitychange'], f),
  oyeToque: (f) => oye(document, ['pointerdown', 'keydown'], f),
  ahora: Date.now,
  luego(f, ms) {
    const r = setTimeout(f, ms)
    return () => clearTimeout(r)
  },
  id: () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`,
  recargada: () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type !== 'navigate',
})
