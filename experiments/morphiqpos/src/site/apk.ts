import { Download04Icon } from '@hugeicons/core-free-icons'
import { useSyncExternalStore } from 'react'

import { avisar } from '~/ui/aviso'

import { esAndroid } from './capacidades'
import { puente, type Plataforma } from './puente'

// LA APP DE ANDROID (.apk) DE MORPHIQPOS: cuál es la más nueva y de dónde se baja.
//
// Hay dos orígenes y gana la versión más alta:
// · El canal de actualización del repositorio de las apps (morphiq-pos-apps → GitHub Releases, etiqueta
//   `canal-morphiqpos`): el mismo lugar del que las apps ya instaladas se actualizan solas. Se le pregunta a la API
//   pública de GitHub qué `.apk` es el más nuevo, para ofrecerlo con su versión y su tamaño.
// · Mientras el canal no exista (o no tenga una versión más alta), la APK firmada que vive en el Lab
//   (assets/app/), tras el mismo candado que la de /pet. Así el botón siempre baja algo que sí existe.
//
// · Sólo un Android que NO corre ya dentro de la app: la del Lab se ofrece de inmediato, sin esperar a la red; el canal
//   se pregunta una vez por visita y se recuerda la respuesta seis horas.
// · Canal sin versión más alta (404, sin respuesta o sin `.apk`): se queda la del Lab. Nunca se ofrece nada que no baja.
// · La dirección de descarga sólo se acepta si es la del Lab o de ese canal de ese repositorio.
// · Dentro del .apk o del .exe no se ofrece nada: se dice la versión instalada (`useAppNativa`).
//
// La CSP de /morphiqpos deja hablar con api.github.com sólo para esto (vercel.json).

const REPO = 'M1gu3hb/morphiq-pos-apps'
const CANAL = 'canal-morphiqpos'
const API = `https://api.github.com/repos/${REPO}/releases/tags/${CANAL}`
const DESCARGA = `https://github.com/${REPO}/releases/download/${CANAL}/`
/** La APK firmada que se sirve desde el Lab (experiments/morphiqpos/assets/app/). */
const DEL_LAB: Apk = { version: '1.0.2', bytes: 3504412, url: '/morphiqpos/assets/app/Morphiq-POS-1.0.2.apk' }
/** `Morphiq-POS-1.0.2.apk`: la versión va justo antes de `.apk` (la de depuración termina en `-depuracion.apk`). */
const CON_VERSION = /-(\d+)\.(\d+)\.(\d+)\.apk$/
const CLAVE = 'morphiqpos:apk'
const VIGENCIA = 6 * 60 * 60 * 1000
/** La app pide Android 6 (`minSdk 23` en morphiq-pos-apps). */
export const ANDROID_MINIMO = 'Android 6 o más nuevo'

export type Apk = { readonly version: string; readonly bytes: number; readonly url: string }
export type AppNativa = { readonly plataforma: Plataforma; readonly version: string }

type Guardado = { apk: Apk; vista: number }

let apk: Apk | null = null
let nativa: AppNativa | null = null
let preguntada = false
let mirando = false
const oyentes = new Set<() => void>()
const decir = () => oyentes.forEach((o) => o())
const suscribir = (cb: () => void) => {
  oyentes.add(cb)
  return () => void oyentes.delete(cb)
}

const esApk = (v: unknown): v is Apk => {
  const a = v as Apk | null
  return !!a && typeof a.version === 'string' && typeof a.bytes === 'number' && typeof a.url === 'string' && (a.url === DEL_LAB.url || a.url.startsWith(DESCARGA))
}

function guardado(): Guardado | null {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Guardado | null
    return g && esApk(g.apk) && typeof g.vista === 'number' ? g : null
  } catch {
    return null
  }
}

function recordar(nueva: Apk | null) {
  try {
    if (nueva) localStorage.setItem(CLAVE, JSON.stringify({ apk: nueva, vista: Date.now() } satisfies Guardado))
    else localStorage.removeItem(CLAVE)
  } catch {
    // Sin almacenamiento (modo privado): se pregunta en cada visita.
  }
}

function poner(nueva: Apk | null) {
  if (nueva?.url === apk?.url && nueva?.bytes === apk?.bytes) return
  apk = nueva
  decir()
}

const masAlta = (a: number[], b: number[]) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}
const orden = (v: string) => v.split('.').map(Number)
/** Entre lo del canal y la del Lab, la de versión más alta (a igual versión, la del Lab). */
const elegir = (canal: Apk | null): Apk => (canal && masAlta(orden(canal.version), orden(DEL_LAB.version)) ? canal : DEL_LAB)

/** El `.apk` con la versión más alta entre los archivos del canal. */
export function laMasNueva(archivos: unknown): Apk | null {
  if (!Array.isArray(archivos)) return null
  let mejor: { apk: Apk; orden: number[] } | null = null
  for (const a of archivos as { name?: unknown; size?: unknown; state?: unknown; browser_download_url?: unknown }[]) {
    const partes = typeof a?.name === 'string' ? CON_VERSION.exec(a.name) : null
    if (!partes || a.state !== 'uploaded' || typeof a.size !== 'number' || a.size <= 0) continue
    const url = `${DESCARGA}${encodeURIComponent(a.name as string)}`
    if (a.browser_download_url !== url) continue
    const orden = partes.slice(1).map(Number)
    if (!mejor || masAlta(orden, mejor.orden)) mejor = { apk: { version: orden.join('.'), bytes: a.size, url }, orden }
  }
  return mejor?.apk ?? null
}

/** Se llama una vez, con la página ya cargada: en un Android fuera de la app, mira el canal. */
export async function buscarApk() {
  if (preguntada || typeof window === 'undefined' || !esAndroid() || puente()) return
  preguntada = true
  poner(DEL_LAB)
  const g = guardado()
  if (g) poner(elegir(g.apk))
  if (g && Date.now() - g.vista < VIGENCIA) return
  try {
    const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } })
    if (r.status === 404) {
      // El canal todavía no existe (o ya no): se queda la del Lab.
      recordar(null)
      return poner(DEL_LAB)
    }
    if (!r.ok) return
    const nueva = laMasNueva(((await r.json()) as { assets?: unknown }).assets)
    recordar(nueva)
    poner(elegir(nueva))
  } catch {
    // Sin red o sin permiso de la página: se queda lo último que supo.
  }
}

/** Dentro del .exe o del .apk: qué app es y qué versión tiene instalada. (El puente de Android puede llegar tarde.) */
export function mirarNativa() {
  const b = puente()
  if (!b || nativa || mirando) return
  mirando = true
  Promise.all([b.plataforma(), b.version()])
    .then(([plataforma, version]) => {
      nativa = { plataforma, version }
      decir()
    })
    .catch(() => {})
    .finally(() => (mirando = false))
}

/** La APK que se puede bajar ahora, o `null` (no es Android o ya corre dentro de la app). */
export const useApk = () => useSyncExternalStore(suscribir, () => apk, () => null)
/** La app en la que corre la página, con su versión; `null` en el navegador. */
export const useAppNativa = () => useSyncExternalStore(suscribir, () => nativa, () => null)

/** «3.6 MB». */
export const pesoDe = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`
export const nombreDeApp = (p: Plataforma) => (p === 'windows' ? 'Windows' : 'Android')

/** Lo que pasa después de tocar «Descargar»: Android baja el archivo y luego pide permiso para instalarlo. */
export function avisarDescarga(a: Apk) {
  avisar({ titulo: `Bajando MorphiqPOS ${a.version}`, detalle: 'Al terminar, ábrela desde el aviso de descargas. Android te pedirá permiso para instalarla.', icono: Download04Icon })
}

/** `Morphiq-POS-1.0.2.apk`: el nombre con el que se guarda el archivo. */
export const nombreDelArchivo = (a: Apk) => decodeURIComponent(a.url.slice(a.url.lastIndexOf('/') + 1))

/** Baja la APK desde un menú (donde no hay enlace que tocar). */
export function bajarApk(a: Apk) {
  avisarDescarga(a)
  // `download` con el nombre del archivo: en el mismo origen baja sin salir de la página.
  const enlace = document.createElement('a')
  enlace.href = a.url
  enlace.download = nombreDelArchivo(a)
  enlace.rel = 'noopener'
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
}
