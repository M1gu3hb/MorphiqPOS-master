import { useSyncExternalStore } from 'react'

import { ARCHIVOS_DE_SONIDO, ESTANTES, receta } from '~/sonido/biblioteca'
import { imagenMaqueta } from '~/tokens'
import { ARCHIVOS_LOGO, hayLogo } from '~/ui/logo'

import { buscarApk, mirarNativa } from './apk'
import { esIos } from './capacidades'
import { prefs } from './prefs'
import { puente } from './puente'
import { mesaDelCodigo, pedirMesa } from './qr'
import { claveDe, navegar, precargar } from './router'
import { RUTAS, type RutaId } from './routes'

// MorphiqPOS como app instalable (PWA). Ver PLAN-APP.md, paso 1.
//
// · Sabe si corre instalada (pantalla de inicio, ventana propia) o dentro del .exe y del .apk (`window.MorphiqApp`).
// · Guarda el aviso de instalación de Chrome para ofrecer «Instalar app» desde el POS (y no la barrita del navegador).
// · Registra el service worker (src/standalone/sw.js → /morphiqpos/js/sw.js) después de cargar, y NUNCA dentro del
//   .exe o del .apk: ahí el modo sin internet es de la app, y dos dueños se pelearían. Ahí sólo se bajan, en los
//   ratos libres, las pantallas y los sonidos, que el servidor marca como inmutables y la app conserva.
// · Ya cuidada por el service worker, baja el código de todas las pantallas y los sonidos de las cuatro familias en los
//   ratos libres (salvo con «ahorro de datos»): así, si se va el internet con el POS abierto, se puede ir a cualquier
//   pantalla, no sólo a las ya vistas, y todo sigue sonando.
// · Lo que bajó antes de que el service worker la cuidara (la primera visita) se lo pasa para que lo guarde.
// · Un aviso del sistema que se toca (site/avisos-fuera.ts) trae el POS al frente y aquí se va a su pantalla.
// · En Android hay además una app de verdad (.apk): cuál se ofrece y qué versión corre lo lleva site/apk.ts.

export type EstadoApp = {
  /** Abierta como app (desde la pantalla de inicio o en su propia ventana): sin barra del navegador. */
  readonly instalada: boolean
  /** Dentro del .exe o del .apk. */
  readonly enPuente: boolean
  /** Chrome guardó su aviso: «Instalar app» lo abre. */
  readonly puedeInstalar: boolean
  /** iPhone o iPad sin instalar: se instala a mano (Compartir → Agregar a inicio). */
  readonly instalarAMano: boolean
  /** El service worker ya cuida la página: lo abierto sigue funcionando sin internet. */
  readonly cuidada: boolean
  readonly enLinea: boolean
}

type AvisoDeInstalacion = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const SW = '/morphiqpos/js/sw.js'
const ALCANCE = '/morphiqpos'
const MODOS = ['(display-mode: standalone)', '(display-mode: fullscreen)', '(display-mode: minimal-ui)', '(display-mode: window-controls-overlay)']

let aviso: AvisoDeInstalacion | null = null
let cuidada = false
let iniciada = false
const oyentes = new Set<() => void>()

/** ¿Abierta como app? (Safari en iPhone lo dice con `navigator.standalone`.) */
export function corriendoInstalada(): boolean {
  if (typeof window === 'undefined') return false
  if ((navigator as { standalone?: boolean }).standalone === true) return true
  return MODOS.some((m) => window.matchMedia?.(m).matches)
}

function leer(): EstadoApp {
  const instalada = corriendoInstalada()
  const enPuente = puente() !== null
  return {
    instalada,
    enPuente,
    puedeInstalar: !instalada && !enPuente && aviso !== null,
    instalarAMano: !instalada && !enPuente && esIos(),
    cuidada,
    enLinea: typeof navigator === 'undefined' ? true : navigator.onLine,
  }
}

let estado: EstadoApp = leer()
const igual = (a: EstadoApp, b: EstadoApp) => (Object.keys(a) as (keyof EstadoApp)[]).every((k) => a[k] === b[k])

function actualizar() {
  const nuevo = leer()
  if (igual(nuevo, estado)) return
  estado = nuevo
  document.documentElement.toggleAttribute('data-instalada', nuevo.instalada)
  oyentes.forEach((o) => o())
}

const suscribir = (cb: () => void) => {
  oyentes.add(cb)
  return () => void oyentes.delete(cb)
}

export function useApp(): EstadoApp {
  return useSyncExternalStore(suscribir, () => estado, () => estado)
}

export const estadoApp = () => estado

/** Abre el aviso de instalación de Chrome. `null` si no hay aviso (ya instalada, iPhone, u otro navegador). */
export async function instalar(): Promise<'aceptada' | 'rechazada' | null> {
  const a = aviso
  if (!a) return null
  aviso = null
  actualizar()
  try {
    await a.prompt()
    return (await a.userChoice).outcome === 'accepted' ? 'aceptada' : 'rechazada'
  } catch {
    return null
  }
}

/**
 * Baja el código de todas las pantallas, una por una y en los ratos libres (con red). Después, de seis en seis, lo
 * del ticket (el logo y su letra: sin red el papel tiene que salir completo) y los sonidos de las cuatro familias: la
 * que está puesta ya la bajó el gestor, y así las otras también suenan y se pueden elegir sin internet.
 */
function calentar(sw: ServiceWorker | null) {
  const libre: (cb: () => void) => void = 'requestIdleCallback' in window ? (cb) => requestIdleCallback(cb, { timeout: 900 }) : (cb) => setTimeout(cb, 300)
  const faltan = Object.keys(RUTAS) as RutaId[]
  const { paleta } = prefs()
  const archivos = [ARCHIVOS_LOGO.carpeta + ARCHIVOS_LOGO.ticket('stack'), '/fonts/geist-mono.woff2', imagenMaqueta(paleta, 'light'), imagenMaqueta(paleta, 'dark'), ...ARCHIVOS_DE_SONIDO]
  // Estos no son archivos sueltos: van en trozos de código, chiquitos.
  const recetas = [...ESTANTES.soundLab, ...ESTANTES.lanzamiento]
  const siguiente = () => {
    // Sin red se espera a que vuelva, y sigue donde iba.
    if (!navigator.onLine) return void window.addEventListener('online', siguiente, { once: true })
    const k = faltan.shift()
    if (k !== undefined) return libre(() => void precargar(k).then(siguiente))
    const tanda = archivos.splice(0, 6)
    if (!tanda.length) {
      const otras = recetas.splice(0, 6)
      if (otras.length) libre(() => void Promise.allSettled(otras.map(receta)).then(siguiente))
      return
    }
    libre(() => {
      // Dentro del .exe o del .apk no hay service worker: se piden y quedan en el guardado de la propia app (el
      // servidor los marca como inmutables, igual que los trozos de código).
      if (sw) sw.postMessage({ tipo: 'guardar', urls: tanda })
      else for (const u of tanda) void fetch(u).catch(() => undefined)
      setTimeout(siguiente, 600)
    })
  }
  siguiente()
}

/** Dentro del .exe o del .apk no hay service worker: si alguna vez quedó uno registrado (o el puente llegó tarde), se quita. */
async function quitarRegistros() {
  if (!('serviceWorker' in navigator)) return
  for (const r of await navigator.serviceWorker.getRegistrations().catch(() => [])) if (new URL(r.scope).pathname.startsWith(ALCANCE)) void r.unregister()
}

async function registrar() {
  const ahorro = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true
  if (puente()) {
    if (!ahorro) calentar(null)
    return quitarRegistros()
  }
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return
  try {
    await navigator.serviceWorker.register(SW, { scope: ALCANCE, updateViaCache: 'none' })
  } catch {
    return
  }
  const reg = await navigator.serviceWorker.ready
  cuidada = Boolean(navigator.serviceWorker.controller) || cuidada
  actualizar()
  // Lo de esta primera carga pasó por la red sin el service worker: que lo guarde ahora (sólo toma lo suyo).
  // Y el logo blanco, que esta visita quizá no pidió: es el de la carga y el de «Sin internet» (standalone/sw.js).
  const urls = performance.getEntriesByType('resource').map((e) => e.name)
  const blanco = ARCHIVOS_LOGO.ui('stack', 'sobre-color')
  if (hayLogo(blanco)) urls.push(ARCHIVOS_LOGO.carpeta + blanco)
  reg.active?.postMessage({ tipo: 'guardar', urls })
  if (!ahorro) calentar(reg.active)
}

/** Lleva a la pantalla de una dirección del POS (la de un aviso tocado), y abre su mesa si trae `?mesa=`. */
function ir(direccion: string) {
  let url: URL
  try {
    url = new URL(direccion, location.origin)
  } catch {
    return
  }
  if (url.origin !== location.origin) return
  const n = url.searchParams.has('mesa') ? mesaDelCodigo(url.href) : null
  if (n !== null) pedirMesa(n)
  navegar(claveDe(url.pathname))
}

/** Se llama una vez, al arrancar la página. */
export function iniciarApp() {
  if (iniciada || typeof window === 'undefined') return
  iniciada = true
  document.documentElement.toggleAttribute('data-instalada', estado.instalada)
  window.addEventListener('beforeinstallprompt', (e) => {
    // Sin la barrita de Chrome: «Instalar app» vive en el POS (ajustes rápidos y el panel).
    e.preventDefault()
    aviso = e as AvisoDeInstalacion
    actualizar()
  })
  window.addEventListener('appinstalled', () => {
    aviso = null
    actualizar()
  })
  window.addEventListener('online', actualizar)
  window.addEventListener('offline', actualizar)
  for (const m of MODOS) window.matchMedia?.(m).addEventListener?.('change', actualizar)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      cuidada = true
      actualizar()
    })
    navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ tipo?: string; url?: string }>) => {
      if (e.data?.tipo === 'ir' && typeof e.data.url === 'string') ir(e.data.url)
    })
  }
  // En Android el puente puede llegar después de cargar (su plan B): se vuelve a mirar, como el POS de producción.
  for (const ms of [300, 1200, 4000])
    window.setTimeout(() => {
      actualizar()
      mirarNativa()
      if (puente()) void quitarRegistros()
    }, ms)
  mirarNativa()
  // Después de cargar y con un respiro: el puente del .apk puede llegar al terminar la página (su plan B), y el
  // service worker no compite con lo que se pinta primero. Ahí también se mira si hay una app de Android para bajar.
  const luego = () =>
    window.setTimeout(() => {
      void registrar()
      void buscarApk()
    }, 1500)
  if (document.readyState === 'complete') luego()
  else window.addEventListener('load', luego, { once: true })
}
