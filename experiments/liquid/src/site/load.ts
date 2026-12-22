// Cargas que React puede leer con `use()` sin parpadeo: una promesa por clave, marcada como cumplida en
// cuanto llega. Si ya estaba cargada (precargada al pasar sobre un enlace o antes de cambiar de página),
// `use()` la lee al momento y no suspende.

type Tracked<T> = Promise<T> & {
  status?: 'pending' | 'fulfilled' | 'rejected'
  value?: T
  reason?: unknown
  /** Cuándo falló (performance.now()). */
  failed?: number
}

const cache = new Map<string, Tracked<unknown>>()

/**
 * Lo que falla se queda así un momento: React lo lee rechazado y la página muestra su error (el de la demo, o el de la
 * sección con «Recargar»). Si se borrara al fallar, el render que React hace en ese instante la pediría de nuevo, y
 * otra vez: cientos de intentos por segundo sin que el error se viera nunca (sin red, o un archivo que ya no existe
 * tras publicar otra versión). Pasado ese momento, quien la pida otra vez (volver a la página, precargarla) la vuelve
 * a intentar: una red que falló un momento.
 */
const RETRY = 3000

/** Cuántas cargas siguen en camino: mientras llegue alguna, la página aún puede crecer. */
let pending = 0
let idle = () => {}

/** Si alguna carga sigue en camino (una sección, una demostración, una precarga). */
export const loading = () => pending > 0

/** Lo que corre al terminar la última carga en camino (site/scroll.ts revisa entonces el punto que sostiene). */
export function onIdle(fn: () => void) {
  idle = fn
}

export function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  let p = cache.get(key) as Tracked<T> | undefined
  if (p?.status === 'rejected' && performance.now() - (p.failed ?? 0) >= RETRY) p = undefined
  if (!p) {
    p = load() as Tracked<T>
    p.status = 'pending'
    pending++
    const done = () => {
      pending--
      if (pending === 0) idle()
    }
    p.then(
      (v) => {
        p!.status = 'fulfilled'
        p!.value = v
        done()
      },
      (e) => {
        p!.status = 'rejected'
        p!.reason = e
        p!.failed = performance.now()
        done()
      },
    )
    cache.set(key, p)
  }
  return p
}

/** El valor si ya llegó (sin suspender), o undefined. */
export function ready<T>(key: string): T | undefined {
  const p = cache.get(key) as Tracked<T> | undefined
  return p?.status === 'fulfilled' ? p.value : undefined
}
