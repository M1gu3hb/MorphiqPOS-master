import { useMemo } from 'react'
import { createRoot } from 'react-dom/client'

import { GlassLayer, type GlassOptics } from '@/components/liquid-glass/glass-layer'

// Morphiq Originals · la gota de vidrio que viaja (`fly` en fx.ts).
//
// Es vidrio real del kit: un GlassLayer transparente montado un momento en una capa fija sobre toda la
// página, con su propia raíz de React. La capa lleva `data-glass-skip`: ninguna foto de la página la
// incluye (ni la de la propia gota, que así dobla lo que hay debajo y no a sí misma). La gota es un
// botón para el motor (`swell`): por cohesión se funde con el vidrio de un botón al tocarlo. No se
// puede jalar (`pull={false}`) ni recibe el puntero.

/** Cómo se ve una gota: diámetro en px, cuánto la tiñe su color (0–1) y el color (cualquier color CSS). */
export type DropletLook = { size: number; tint: number; color: string }

/** Una gota montada: `ready` entrega su anfitrión en cuanto React lo pone en la página; `remove` la quita. */
export type MountedDroplet = { ready: Promise<HTMLElement>; remove: () => void }

/** Una lente: doblez de bisel con un domo completo, un poco de aumento y la luz del borde encendida. */
const LENS: GlassOptics = {
  bendMode: 'bezel',
  bendDepth: 1,
  zoom: 1.28,
  refraction: 2.2,
  dispersion: 0.9,
  rimShine: 0.9,
  shadow: 0.85,
  shadowSoftness: 0.7,
  shadowOffset: 0.55,
  cursorLight: false,
}

function Droplet({ look, onHost }: { look: DropletLook; onHost: (host: HTMLElement | null) => void }) {
  const optics = useMemo<GlassOptics>(() => ({ ...LENS, tintColor: look.color, dark: { tint: look.tint, tintColor: look.color } }), [look.color, look.tint])
  return (
    <span
      ref={onHost}
      data-glass-host=""
      data-fx-droplet=""
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: look.size,
        height: look.size,
        borderRadius: 9999,
        // Fuera de la vista hasta el primer cuadro del vuelo.
        transform: 'translate3d(-400px, -400px, 0)',
        willChange: 'transform',
        // Lo que se ve mientras el vidrio no ha dibujado (el kit lo apaga con data-glass-ready).
        background: `color-mix(in srgb, ${look.color} 34%, transparent)`,
        boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / 0.45), 0 6px 18px rgb(0 0 0 / 0.18)',
      }}
    >
      {/* El vidrio debe ser el primer hijo del anfitrión. */}
      <GlassLayer material="clear" tint={look.tint} swell pull={false} optics={optics} />
    </span>
  )
}

/**
 * Monta una gota de vidrio fuera de la vista, en una capa fija propia por encima de la página (y del
 * campo con el que se inclina). Devuelve `null` sin DOM. Quien la monta la mueve (transform) y la quita.
 * Con `hidden` la capa es transparente: la gota se dibuja sin verse (para prepararla, `warmFly`).
 */
export function mountDroplet(look: DropletLook, { hidden = false }: { hidden?: boolean } = {}): MountedDroplet | null {
  if (typeof document === 'undefined') return null
  const layer = document.createElement('div')
  layer.setAttribute('data-glass-skip', '')
  layer.setAttribute('data-fx-layer', hidden ? 'droplet-warm' : 'droplet')
  layer.setAttribute('aria-hidden', 'true')
  layer.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:2147483001;overflow:hidden;contain:layout paint${hidden ? ';opacity:0' : ''}`
  document.body.appendChild(layer)
  const root = createRoot(layer)
  let resolve: (host: HTMLElement) => void = () => {}
  const ready = new Promise<HTMLElement>((done) => (resolve = done))
  root.render(<Droplet look={look} onHost={(host) => host && resolve(host)} />)
  let removed = false
  return {
    ready,
    remove: () => {
      if (removed) return
      removed = true
      root.unmount()
      layer.remove()
    },
  }
}
