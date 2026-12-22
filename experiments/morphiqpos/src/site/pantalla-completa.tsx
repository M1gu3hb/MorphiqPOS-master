import { FullScreenIcon, MinimizeScreenIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { Ico } from '~/ui/base'

// Pantalla completa de la página entera (Fullscreen API sobre <html>), con los prefijos de Safari.
//
// Por qué F11 no cuadra con esto: F11 es la pantalla completa del NAVEGADOR (quita la interfaz de la
// ventana), no la de la API. En ese modo `document.fullscreenElement` sigue en null, no se dispara
// `fullscreenchange` y `exitFullscreen()` no hace nada (rechaza con «Document not active»/TypeError): sólo el
// usuario sale, con F11 otra vez. Un botón que mire sólo la API diría «Pantalla completa» estando ya en
// pantalla completa, y al pulsarlo `requestFullscreen()` entraría a la de la API encima de la de F11.
// Cómo detectarlo (SIN VERIFICAR en un navegador real): `matchMedia('(display-mode: fullscreen)')` es true con la
// API y en aplicaciones instaladas, y quizá también con F11 en algunos navegadores; como red se compara el área
// de la ventana con la de la pantalla (`innerWidth/innerHeight` contra `screen.width/height`), que puede dar
// falsos positivos (ventana sin marco, kiosco).

type DocWebkit = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => Promise<void> | void }
type ElWebkit = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }

const doc = () => document as DocWebkit

const permitida = () => typeof document !== 'undefined' && !!(doc().fullscreenEnabled || doc().webkitFullscreenEnabled)
const porApi = () => !!(doc().fullscreenElement || doc().webkitFullscreenElement)
/** La ventana cubre la pantalla sin que la API esté activa: F11 (o el modo kiosco). Sólo con puntero fino: en el teléfono la ventana ya mide el ancho de la pantalla. */
const porNavegador = () => {
  if (porApi()) return false
  if (matchMedia('(display-mode: fullscreen)').matches) return true
  if (!matchMedia('(pointer: fine)').matches) return false
  return Math.abs(window.innerWidth - screen.width) <= 1 && Math.abs(window.innerHeight - screen.height) <= 1
}

export type EstadoPantallaCompleta = {
  /** El navegador deja usar la API (en el iPhone no). */
  disponible: boolean
  /** Pantalla completa, venga de donde venga. */
  activa: boolean
  /** Activa por F11: la página no puede salir de ahí. */
  porF11: boolean
  alternar: () => void
}

export function usePantallaCompleta(): EstadoPantallaCompleta {
  const [disponible, setDisponible] = useState(false)
  const [api, setApi] = useState(false)
  const [f11, setF11] = useState(false)

  useEffect(() => {
    const leer = () => {
      setDisponible(permitida())
      setApi(porApi())
      setF11(porNavegador())
    }
    leer()
    const eventos = ['fullscreenchange', 'webkitfullscreenchange', 'resize'] as const
    for (const e of eventos) (e === 'resize' ? window : document).addEventListener(e, leer)
    return () => {
      for (const e of eventos) (e === 'resize' ? window : document).removeEventListener(e, leer)
    }
  }, [])

  const alternar = () => {
    if (f11) return // la API no puede sacar de F11
    if (porApi()) {
      const salir = doc().exitFullscreen?.bind(document) ?? doc().webkitExitFullscreen?.bind(document)
      Promise.resolve(salir?.()).catch(() => {})
    } else {
      const el = document.documentElement as ElWebkit
      const entrar = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el)
      Promise.resolve(entrar?.()).catch(() => {})
    }
  }

  return { disponible, activa: api || f11, porF11: f11, alternar }
}

/** El botón de la cabecera: se oculta donde el navegador no deja. */
export function BotonPantallaCompleta() {
  const { disponible, activa, porF11, alternar } = usePantallaCompleta()
  if (!disponible) return null
  return (
    <button
      type="button"
      className="a-redondo"
      data-viaja="completa"
      aria-label={activa ? 'Salir de pantalla completa' : 'Pantalla completa'}
      title={porF11 ? 'Sal con F11' : activa ? 'Salir de pantalla completa' : 'Pantalla completa'}
      aria-disabled={porF11 || undefined}
      onClick={alternar}
    >
      <Ico icon={activa ? MinimizeScreenIcon : FullScreenIcon} size={18} />
    </button>
  )
}
