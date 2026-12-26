import { CLAVE_FRECUENTES } from '~/site/frecuentes'

import { leerCara, type Guardado } from '../cara/estilos'

import { muestra } from './muestra'
import { leerPrograma } from './programa'
import type { Estado } from './tipos'

// DÓNDE VIVE EN LA DEMOSTRACIÓN: en este aparato, y todas sus pestañas la comparten. Quien la cambia la lee otra vez con el candado puesto,
// así dos que tocan a la vez no se pisan. La primera vez trae al negocio de ejemplo.

export type Entorno = {
  disco: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  /** Otra pestaña guardó algo. */
  oye: (f: (clave: string | null) => void) => () => void
  hayRed: () => boolean
  ahora: () => number
  id: () => string
  candado: <T>(nombre: string, hacer: () => T | Promise<T>) => Promise<T>
}
export const CLAVE = 'morphiqpos-frecuentes'
/** `sesiones`: el teléfono que ya comprobó este aparato. En el servidor es la cookie. */
export type Todo = Readonly<{ estado: Estado; cara: Guardado; sesion: string | null }>
export type Almacen = Readonly<{ foto: () => Todo; oye: (f: () => void) => () => void; cambia: <T>(f: (t: Todo) => readonly [Todo, T] | Promise<readonly [Todo, T]>) => Promise<T>; entorno: Entorno }>

const objeto = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const listas = { tarjetas: ['id', 'llave', 'nombre', 'telefono'], movimientos: ['id', 'tarjeta', 'que', 'quien'], cuentas: ['folio', 'mesa', 'pase'], lecturas: ['id', 'tarjeta', 'quien'], hechos: ['clave'] } as const
function leer(texto: string | null): Todo | null {
  try {
    const x = objeto(JSON.parse(texto ?? 'null'))
    const e = objeto(x?.estado)
    if (x?.v !== 1 || !e) return null
    // Un renglón torcido y no se confía en ninguno: es dinero.
    for (const [k, campos] of Object.entries(listas)) if (!Array.isArray(e[k]) || !(e[k] as unknown[]).every((r) => campos.every((c) => typeof objeto(r)?.[c] === 'string'))) return null
    if (!(e.movimientos as Record<string, unknown>[]).every((r) => Number.isSafeInteger(r.cuanto) && Number.isFinite(r.cuando))) return null
    return { estado: { ...(e as unknown as Estado), programa: leerPrograma(e.programa) }, cara: leerCara(x.cara), sesion: typeof x.sesion === 'string' ? x.sesion : null }
  } catch {
    return null
  }
}

export function creaAlmacen(t: Entorno): Almacen {
  const oyen = new Set<() => void>()
  let texto: string | null = null
  let ahora: Todo | null = null
  const foto = () => {
    let hay: string | null = null
    try {
      hay = t.disco.getItem(CLAVE)
    } catch {}
    if (!ahora || hay !== texto) {
      texto = hay
      ahora = leer(hay) ?? { estado: muestra(t.ahora()), cara: leerCara(null), sesion: null }
    }
    return ahora
  }
  let quita: (() => void) | null = null
  return {
    foto,
    entorno: t,
    oye(f) {
      oyen.add(f)
      quita ??= t.oye((clave) => (clave === CLAVE || clave === null) && oyen.forEach((g) => g()))
      return () => {
        oyen.delete(f)
        if (oyen.size) return
        quita?.()
        quita = null
      }
    },
    cambia: (f) =>
      t.candado(CLAVE, async () => {
        const antes = foto()
        const [queda, sale] = await f(antes)
        if (queda !== antes) {
          const nuevo = JSON.stringify({ v: 1, ...queda })
          t.disco.setItem(CLAVE, nuevo)
          const { encendido, enCobrar } = queda.estado.programa
          t.disco.setItem(CLAVE_FRECUENTES, JSON.stringify({ si: encendido, enCobrar: encendido && enCobrar }))
          texto = nuevo
          ahora = queda
          oyen.forEach((g) => g())
        }
        return sale
      }),
  }
}

/** El navegador de verdad. Sin candados (uno viejo), leer y guardar va de corrido: es lo más junto que se puede. */
export const entornoReal = (): Entorno => ({
  disco: localStorage,
  oye(f) {
    const o = (e: StorageEvent) => f(e.key)
    addEventListener('storage', o)
    return () => removeEventListener('storage', o)
  },
  hayRed: () => navigator.onLine,
  ahora: Date.now,
  id: () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
  candado: async (nombre, hacer) => (navigator.locks ? ((await navigator.locks.request(nombre, async () => hacer())) as Awaited<ReturnType<typeof hacer>>) : hacer()),
})
let elDeAqui: Almacen | null = null
export const almacen = () => (elDeAqui ??= creaAlmacen(entornoReal()))
