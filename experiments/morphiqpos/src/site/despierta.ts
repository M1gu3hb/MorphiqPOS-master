import { useEffect, useSyncExternalStore } from 'react'

// La pantalla encendida (Wake Lock). Cocina la pide mientras está abierta y, si el panel dice «Todo el turno», la pide
// el marco en todas las pantallas (panel → «Este aparato» → «Pantalla encendida»).
//
// El sistema suelta el candado cada vez que la página se oculta (otra app, la pantalla bloqueada): al volver se pide
// otra vez (`visibilitychange`), mientras alguien lo siga queriendo. Varios pueden quererlo a la vez (Cocina y el
// marco); hay un solo candado y se suelta cuando ya nadie lo quiere.

type Candado = { released: boolean; release(): Promise<void>; addEventListener(t: 'release', f: () => void): void }
type ConCandado = { wakeLock?: { request(tipo: 'screen'): Promise<Candado> } }

const quienes = new Set<symbol>()
let candado: Candado | null = null
let pidiendo = false
let escuchando = false
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((o) => o())

export const pantallaSePuedeMantener = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator

async function ajustar() {
  const quiere = quienes.size > 0 && document.visibilityState === 'visible'
  if (!quiere) {
    const c = candado
    candado = null
    if (c && !c.released) await c.release().catch(() => {})
    avisar()
    return
  }
  if ((candado && !candado.released) || pidiendo) return
  const wl = (navigator as ConCandado).wakeLock
  if (!wl) return
  pidiendo = true
  try {
    const c = await wl.request('screen')
    candado = c
    c.addEventListener('release', () => {
      if (candado === c) candado = null
      avisar()
    })
    // Si en lo que llegaba ya nadie lo quería, se suelta.
    if (quienes.size === 0) void ajustar()
  } catch {
    // Sin permiso (política de la página, batería baja o la página sin foco): se vuelve a intentar al volver a ella.
  } finally {
    pidiendo = false
    avisar()
  }
}

function escuchar() {
  if (escuchando) return
  escuchando = true
  document.addEventListener('visibilitychange', () => void ajustar())
  // Safari a veces no la da si la página no tiene foco todavía: el primer toque lo vuelve a intentar.
  window.addEventListener('pointerdown', () => void ajustar(), { passive: true })
}

/** Mantiene la pantalla encendida mientras `activa` y el componente sigan aquí. */
export function usePantallaEncendida(activa: boolean) {
  useEffect(() => {
    if (!activa || !pantallaSePuedeMantener()) return
    const yo = Symbol('pantalla')
    quienes.add(yo)
    escuchar()
    void ajustar()
    return () => {
      quienes.delete(yo)
      void ajustar()
    }
  }, [activa])
}

const encendida = () => candado !== null && !candado.released
const suscribir = (f: () => void) => {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

/** ¿Ahora mismo hay candado? (Para el panel.) */
export function usePantallaSostenida(): boolean {
  return useSyncExternalStore(suscribir, encendida, () => false)
}
