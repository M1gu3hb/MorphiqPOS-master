import { leerEstado } from './esquema'
import type { Estado } from './tipos'

// Dónde vive cada cuenta en la demostración: guardada en este aparato, y todas sus pestañas la comparten. Quien la cambia la
// lee otra vez con el candado puesto, así dos que tocan al mismo tiempo no se pisan. Cuál le toca a cada código: `codigos.ts`.

type Caja = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
/** Lo que se usa del navegador. En las pruebas es de mentira. */
export type Entorno = {
  /** Lo comparten todas las pestañas; `propio` es sólo de ésta. */
  disco: Caja
  propio: Caja
  /** Otra pestaña guardó algo. */
  oye: (f: (clave: string | null) => void) => () => void
  hayRed: () => boolean
  oyeRed: (f: () => void) => () => void
  ahora: () => number
  candado: <T>(nombre: string, hacer: () => T | Promise<T>) => Promise<T>
  /** Los candados que alguna pestaña abierta tiene tomados: quién sigue aquí. */
  tomados: () => Promise<ReadonlySet<string>>
  retiene: (nombre: string) => void
  id: () => string
}

export const claveDeCuenta = (visita: string) => `morphiqpos-portal-cuenta-${visita}`
/** Lo que el negocio eligió para su portal: cómo se ve, sus colores y qué se puede (`{ guardado, colores, puede }`). */
export const CLAVE_CONFIG = 'morphiqpos-portal'
/** Lo tiene el punto de venta mientras está abierto en este aparato. */
export const CANDADO_POS = 'morphiqpos-portal-pos'
/** Lo tiene cada quien mientras su teléfono sigue abierto. */
export const candadoDe = (persona: string) => `morphiqpos-portal-persona-${persona}`

export function leeJson(caja: Caja, clave: string): unknown {
  try {
    return JSON.parse(caja.getItem(clave) ?? 'null')
  } catch {
    return null
  }
}
/** La cuenta como está guardada; si se juntó con otra, la otra. `null`: ya no está o no se entiende. */
export function leeCuenta(t: Pick<Entorno, 'disco'>, visita: string): Estado | null {
  let e = leerEstado(leeJson(t.disco, claveDeCuenta(visita)))
  for (let k = 0; e?.sigue && k < 9; k++) e = leerEstado(leeJson(t.disco, claveDeCuenta(e.sigue)))
  return e && !e.sigue ? e : null
}
export const guardaCuenta = (t: Entorno, e: Estado) => t.disco.setItem(claveDeCuenta(e.visita), JSON.stringify(e))
/** Cambia la cuenta. Si no cambió nada, no se guarda. `null`: ya no está. Si no se pudo guardar, lanza. */
export async function cambiaCuenta(t: Entorno, visita: string, cambio: (e: Estado) => Estado): Promise<Estado | null> {
  const antes = leeCuenta(t, visita)
  if (!antes) return null
  const queda = await t.candado(claveDeCuenta(antes.visita), () => {
    const e = leeCuenta(t, antes.visita)
    // Se juntó con otra mientras esperaba el candado: se cambia la que sigue, con el suyo.
    if (!e || e.visita !== antes.visita) return e
    const nueva = cambio(e)
    if (nueva !== e) guardaCuenta(t, nueva)
    return nueva
  })
  return queda && queda.visita !== antes.visita ? cambiaCuenta(t, queda.visita, cambio) : queda
}

/** El navegador de verdad. */
export function entornoReal(): Entorno {
  const candados = navigator.locks
  return {
    disco: localStorage,
    propio: sessionStorage,
    oye(f) {
      const o = (e: StorageEvent) => f(e.key)
      addEventListener('storage', o)
      return () => removeEventListener('storage', o)
    },
    hayRed: () => navigator.onLine,
    oyeRed(f) {
      addEventListener('online', f)
      addEventListener('offline', f)
      return () => (removeEventListener('online', f), removeEventListener('offline', f))
    },
    ahora: Date.now,
    // Sin candados (un navegador viejo), leer y guardar va de corrido: es lo más junto que se puede.
    candado: async (nombre, hacer) => (candados ? ((await candados.request(nombre, async () => hacer())) as Awaited<ReturnType<typeof hacer>>) : hacer()),
    tomados: async () => new Set((await candados?.query())?.held?.flatMap((l) => l.name ?? []) ?? []),
    retiene: (nombre) => void candados?.request(nombre, { mode: 'shared' }, () => new Promise(() => {})).catch(() => {}),
    id: () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
  }
}
