import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { GlassCard } from '@/components/liquid-glass'
import { clamp, getGlassEngine, stepSpring, type Spring } from '@/components/liquid-glass/engine'
import { GlassLayer, followGlass, type GlassOptics } from '@/components/liquid-glass/glass-layer'
import { cx } from '@/site/ui'

import { prefersReducedMotion, sink, type SinkControl } from './fx'

// Morphiq Originals · extras de vidrio que el motor hace bien en POS, CRM y apps.
//
// · Loupe: una lupa de vidrio real (doblez de bisel con aumento) que se arrastra sobre un ticket, una
//   factura o una tabla densa. Lo que hay debajo debe ser DOM plano y opaco (texto, bordes, fondos
//   lisos): el motor lo fotografía y lo dobla.
// · GlassLock: el candado. La página se hunde hacia el centro mientras un velo esmerilado la cubre y
//   un panel de vidrio queda al frente (para el PIN del cajero). Al abrir, la página sube de nuevo.
// · La fusión por cohesión no necesita pieza propia: `fly` hacia un botón de vidrio (GlassButton) hace
//   que la gota y el botón se fundan al tocarse (ver fx.ts).

// ─── Loupe ──────────────────────────────────────────────────────────────────

// Una lente de lectura, a partir de la lente de Glisse que trae el kit (glass-tuner): un bisel en la
// orilla (no un domo: con `bendDepth: 1` todo el vidrio dobla y el centro aumenta tanto que sólo
// queda papel en blanco), el centro nítido y aumentado, poca separación de colores para leer
// cifras, y sin luz ni reflejo encima que agrisen el papel.
const LOUPE: GlassOptics = {
  bendMode: 'bezel',
  bendDepth: 0.42,
  refraction: 1.4,
  dispersion: 0.45,
  rimShine: 0.9,
  saturation: 1,
  tintColor: '#ffffff',
  borderColor: '#000000',
  borderAlpha: 0.1,
  borderWidth: 0.5,
  clearBlur: 0,
  clearBlurEdge: 1.2,
  light: 0,
  mirror: 0,
  shadow: 0.55,
  shadowSoftness: 1,
  shadowOffset: 0.6,
  cursorLight: false,
  dark: { tintColor: '#ffffff' },
}

/**
 * Una lupa de vidrio que se arrastra (o se mueve con las flechas) dentro de su contenedor, que debe
 * estar posicionado (`relative`). `zoom` es cuánto aumenta el centro; `at` dónde empieza, como
 * fracción del contenedor. Toma la foto con holgura (`slack`): mientras no se salga de ella no vuelve
 * a fotografiar la página, así que se mueve ligera. Sin WebGL2 queda un círculo con borde, sin aumento.
 */
export function Loupe({
  size = 124,
  zoom = 1.6,
  at = { x: 0.62, y: 0.42 },
  label = 'Lupa: arrástrala o muévela con las flechas',
  className = '',
}: {
  size?: number
  zoom?: number
  at?: { x: number; y: number }
  label?: string
  className?: string
}) {
  const host = useRef<HTMLSpanElement>(null)
  const optics = useMemo<GlassOptics>(() => ({ ...LOUPE, zoom }), [zoom])
  const s = useRef({
    x: { x: 0, v: 0 } as Spring,
    y: { x: 0, v: 0 } as Spring,
    tx: 0,
    ty: 0,
    grab: null as null | { id: number; dx: number; dy: number },
    stop: null as null | (() => void),
  })

  const place = () => {
    const el = host.current
    if (!el) return
    el.style.transform = `translate3d(${s.current.x.x.toFixed(2)}px, ${s.current.y.x.toFixed(2)}px, 0)`
    el.dispatchEvent(new Event('glass-measure'))
  }
  const bounds = () => {
    const parent = host.current?.parentElement
    return { w: Math.max(0, (parent?.clientWidth ?? size) - size), h: Math.max(0, (parent?.clientHeight ?? size) - size) }
  }
  const goTo = (x: number, y: number) => {
    const { w, h } = bounds()
    const st = s.current
    st.tx = clamp(x, 0, w)
    st.ty = clamp(y, 0, h)
    if (prefersReducedMotion()) {
      st.x = { x: st.tx, v: 0 }
      st.y = { x: st.ty, v: 0 }
      place()
      return
    }
    if (st.stop) return
    const engine = getGlassEngine()
    const step = (dt: number) => {
      const a = stepSpring(st.x, st.tx, { omega: 26, zeta: 0.86 }, dt)
      const b = stepSpring(st.y, st.ty, { omega: 26, zeta: 0.86 }, dt)
      place()
      if (a || b || st.grab) return true
      st.stop = null
      return false
    }
    if (engine) st.stop = engine.drive(step)
    else {
      st.x = { x: st.tx, v: 0 }
      st.y = { x: st.ty, v: 0 }
      place()
    }
  }

  useLayoutEffect(() => {
    const { w, h } = bounds()
    const st = s.current
    st.x = { x: clamp(at.x * (w + size) - size / 2, 0, w), v: 0 }
    st.y = { x: clamp(at.y * (h + size) - size / 2, 0, h), v: 0 }
    st.tx = st.x.x
    st.ty = st.y.x
    place()
    return () => st.stop?.()
    // Sólo al montar: después manda el usuario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const down = (e: PointerEvent<HTMLSpanElement>) => {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    s.current.grab = { id: e.pointerId, dx: e.clientX - s.current.x.x, dy: e.clientY - s.current.y.x }
  }
  const move = (e: PointerEvent<HTMLSpanElement>) => {
    const grab = s.current.grab
    if (!grab || grab.id !== e.pointerId) return
    goTo(e.clientX - grab.dx, e.clientY - grab.dy)
  }
  const up = (e: PointerEvent<HTMLSpanElement>) => {
    if (s.current.grab?.id === e.pointerId) s.current.grab = null
  }
  const key = (e: KeyboardEvent<HTMLSpanElement>) => {
    const step = e.shiftKey ? 40 : 12
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d) return
    e.preventDefault()
    goTo(s.current.tx + d[0], s.current.ty + d[1])
  }

  return (
    <span
      ref={host}
      data-glass-host=""
      role="img"
      aria-label={label}
      aria-roledescription="lupa"
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
      className={cx(
        'absolute top-0 left-0 z-10 cursor-grab touch-none rounded-full border border-white/60 bg-white/10 select-none active:cursor-grabbing',
        'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
        className,
      )}
      style={{ width: size, height: size }}
    >
      <GlassLayer material="clear" tint={0.02} swell={false} pull={false} slack={Math.round(size * 1.4)} optics={optics} />
    </span>
  )
}

// ─── GlassLock ──────────────────────────────────────────────────────────────

/**
 * El candado: con `open`, la página se hunde hacia el centro mientras un velo esmerilado la cubre, y
 * `children` (tu panel: PIN, huella, «Caja bloqueada») queda al frente en una tarjeta de vidrio. El
 * resto de la app queda `inert` y el foco entra al panel; al cerrar, la página sube y el foco regresa.
 * Mientras está cerrado, el motor descansa (la página queda plana bajo el velo, donde no se nota).
 * Sin movimiento o sin WebGL2, el velo sólo aparece y desaparece.
 */
export function GlassLock({ open, children, label = 'Pantalla bloqueada', className = '' }: { open: boolean; children: ReactNode; label?: string; className?: string }) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  const sunk = useRef<SinkControl | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (open) {
      returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setMounted(true)
      sunk.current = sink(undefined, { depth: 0.95 })
      const frame = requestAnimationFrame(() => setShown(true))
      // Ya cubierta, la página queda plana bajo el velo y el motor descansa.
      const rest = window.setTimeout(() => sunk.current?.rest(), 950)
      return () => {
        cancelAnimationFrame(frame)
        window.clearTimeout(rest)
      }
    }
    if (!mounted) return
    setShown(false)
    sunk.current?.rest()
    sunk.current = sink(undefined, { depth: 0, from: 0.95 })
    const gone = window.setTimeout(() => setMounted(false), 380)
    return () => window.clearTimeout(gone)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // El panel crece al aparecer: su vidrio se mide en cada cuadro mientras se mueve.
  useEffect(() => {
    if (panel.current) followGlass(panel.current)
  }, [shown])

  // La rueda y el dedo no desplazan la página debajo del velo (escuchas no pasivas).
  useEffect(() => {
    const el = veil.current
    if (!mounted || !el) return
    const stop = (e: Event) => {
      if (e.target === el) e.preventDefault()
    }
    el.addEventListener('wheel', stop, { passive: false })
    el.addEventListener('touchmove', stop, { passive: false })
    return () => {
      el.removeEventListener('wheel', stop)
      el.removeEventListener('touchmove', stop)
    }
  }, [mounted])

  // El resto de la app no se alcanza con teclado ni lector mientras está bloqueado.
  useEffect(() => {
    if (!open) return
    const app = document.getElementById('app')
    app?.setAttribute('inert', '')
    const focus = window.setTimeout(() => panel.current?.querySelector<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])')?.focus({ preventScroll: true }), 60)
    return () => {
      window.clearTimeout(focus)
      app?.removeAttribute('inert')
      if (returnTo.current?.isConnected) returnTo.current.focus({ preventScroll: true })
    }
  }, [open])

  if (!mounted || typeof document === 'undefined') return null
  return createPortal(
    <div
      ref={veil}
      data-glass-skip=""
      data-fx-layer="lock"
      className={cx(
        'fixed inset-0 z-[2147483002] grid place-items-center overflow-y-auto bg-background/45 p-5 backdrop-blur-[18px] backdrop-saturate-150 transition-opacity duration-300 ease-(--ease-out)',
        shown ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} className={cx('w-full max-w-[360px] transition-transform duration-500 ease-(--ease-out) motion-reduce:transition-none', shown ? 'scale-100' : 'scale-[0.96]', className)}>
        <GlassCard blur={18} className="rounded-[32px] p-6 sm:p-7">
          {children}
        </GlassCard>
      </div>
    </div>,
    document.body,
  )
}
