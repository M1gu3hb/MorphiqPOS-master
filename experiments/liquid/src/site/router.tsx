import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'

import { ROUTES } from './routes'
import { cached } from './load'

// Un router de una sola página para /liquid y /liquid/<sección> (vercel.json reescribe /liquid/:page a /liquid).
// Navegar precarga primero la sección y luego cambia la página de golpe (sin parpadeo de carga): así también
// `sweepPage` puede cambiarla dentro de su transición, con `commit` y el DOM nuevo en el mismo instante.

export const BASE = '/liquid'

const listeners = new Set<() => void>()
let current = typeof location === 'undefined' ? BASE : location.pathname
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** La ruta actual (pathname). */
export const usePath = () => useSyncExternalStore(subscribe, () => current, () => BASE)

/** La sección de una ruta: '' para /liquid, 'button' para /liquid/button. */
export const keyOf = (path: string) => (path.startsWith(BASE) ? path.slice(BASE.length) : path).replace(/^\/+/, '').split(/[/?#]/)[0] ?? ''

export const hrefOf = (key: string) => (key ? `${BASE}/${key}` : BASE)

/** Carga (o devuelve ya cargado) el módulo de una sección y lo que ésta pida precargar. */
export function preload(key: string) {
  const route = ROUTES[key] ?? ROUTES['404']
  return Promise.all([cached(`route:${route === ROUTES['404'] ? '404' : key}`, route.load), route.preload?.(key)])
}

/** Cambia la página ya (lo que se vaya a mostrar debe estar precargado). Síncrono: el DOM nuevo está al volver. */
export function commit(to: string, { replace = false } = {}) {
  const url = new URL(to, location.href)
  // Un enlace a la misma dirección no apila una entrada repetida: Atrás tendría que pulsarse dos veces. La entrada
  // conserva su estado (la clave con la que site/scroll.ts guarda su punto).
  if (replace || url.href === location.href) history.replaceState(history.state, '', url)
  else history.pushState(null, '', url)
  const changed = url.pathname !== current
  current = url.pathname
  flushSync(emit)
  if (url.hash) document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView()
  else if (changed) window.scrollTo(0, 0)
}

/** Precarga y cambia de página. */
export async function navigate(to: string, opts?: { replace?: boolean }) {
  const url = new URL(to, location.href)
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return void location.assign(url)
  await preload(keyOf(url.pathname)).catch(() => {})
  commit(url.pathname + url.search + url.hash, opts)
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const path = location.pathname
    preload(keyOf(path))
      .catch(() => {})
      .finally(() => {
        current = path
        emit()
      })
  })
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }

/** Un enlace dentro del laboratorio: precarga al acercarse y navega sin recargar. */
export function Link({ to, onClick, onPointerEnter, onFocus, ...rest }: LinkProps) {
  const warm = () => void preload(keyOf(new URL(to, location.href).pathname)).catch(() => {})
  return (
    <a
      href={to}
      {...rest}
      onPointerEnter={(e) => {
        onPointerEnter?.(e)
        warm()
      }}
      onFocus={(e) => {
        onFocus?.(e)
        warm()
      }}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e)
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target === '_blank') return
        e.preventDefault()
        void navigate(to)
      }}
    />
  )
}
