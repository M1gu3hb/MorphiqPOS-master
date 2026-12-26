import { ArrowExpand01Icon, ArrowShrink01Icon } from '@hugeicons/core-free-icons'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

import { GlassLayer, type GlassOptics } from '@/components/liquid-glass'

import { JALAR } from '~/tokens'

import { cx, Ico, Orden, vars } from './base'
import { useSeccion } from './cambia'
import { useConstruye } from './construir'

// La tarjeta de cristal lechoso. Dos capas: el «hueco» (su lugar en la retícula, que nunca se anima al
// entrar y es el que vuela cuando la tarjeta se despega) y el cristal (el material, que entra escalonado).
//
// Momento «héroe»: una tarjeta con `despega` trae un botón que la separa de la retícula y la deja flotando
// sola sobre el gradiente; todo lo demás se desenfoca y se apaga. Esc, tocar fuera o el mismo botón la regresan.

type Heroe = { activo: string | null; alternar: (id: string, hueco: HTMLElement | null) => void }
const HeroeCtx = createContext<Heroe>({ activo: null, alternar: () => {} })

/** Envuelve una pantalla cuyas tarjetas pueden despegarse. */
export function Heroes({ children }: { children: ReactNode }) {
  const [activo, setActivo] = useState<string | null>(null)
  const hueco = useRef<HTMLElement | null>(null)
  // Lo que se apaga detrás también deja de recibir foco y toques: el Tab se queda en la tarjeta que flota.
  const apagados = useRef<HTMLElement[]>([])

  const cerrar = useCallback(() => {
    apagados.current.forEach((x) => (x.inert = false))
    apagados.current = []
    hueco.current?.removeAttribute('data-flota')
    hueco.current = null
    document.documentElement.removeAttribute('data-heroe')
    setActivo(null)
  }, [])

  const alternar = useCallback(
    (id: string, el: HTMLElement | null) => {
      if (hueco.current) return cerrar()
      if (!el) return
      // A dónde vuela: al centro de la ventana, tan grande como quepa sin pasar de 1.16.
      const r = el.getBoundingClientRect()
      const vw = window.innerWidth
      const vh = window.innerHeight
      const s = Math.max(0.7, Math.min(1.16, (vw - 40) / r.width, (vh - 170) / r.height))
      el.style.setProperty('--hx', `${Math.round(vw / 2 - (r.left + r.width / 2))}px`)
      el.style.setProperty('--hy', `${Math.round((vh - 40) / 2 - (r.top + r.height / 2))}px`)
      el.style.setProperty('--hs', s.toFixed(3))
      el.setAttribute('data-flota', '')
      document.documentElement.setAttribute('data-heroe', '')
      apagados.current = [...document.querySelectorAll<HTMLElement>('.a-hueco, .a-suelta, .a-nav')].filter((x) => x !== el && !x.contains(el) && !el.contains(x) && !x.inert)
      apagados.current.forEach((x) => (x.inert = true))
      hueco.current = el
      setActivo(id)
    },
    [cerrar],
  )

  useEffect(() => {
    if (!activo) return
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    // La tarjeta vuela respecto a su sitio: si la página se moviera, se iría con ella. Con el dedo no se detiene la página:
    // deslizar hacia arriba o hacia abajo la regresa a su lugar y se sigue de largo.
    const quieto = (e: Event) => e.preventDefault()
    let baja: Touch | undefined
    const pone = (e: TouchEvent) => (baja = e.touches[0])
    const desliza = (e: TouchEvent) => {
      const t = e.touches[0]
      if (!baja || !t) return
      const dy = Math.abs(t.clientY - baja.clientY)
      if (dy > JALAR.holgura && dy > Math.abs(t.clientX - baja.clientX)) cerrar()
    }
    window.addEventListener('keydown', tecla)
    window.addEventListener('wheel', quieto, { passive: false })
    window.addEventListener('touchstart', pone, { passive: true })
    window.addEventListener('touchmove', desliza, { passive: true })
    window.addEventListener('resize', cerrar)
    return () => {
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('wheel', quieto)
      window.removeEventListener('touchstart', pone)
      window.removeEventListener('touchmove', desliza)
      window.removeEventListener('resize', cerrar)
    }
  }, [activo, cerrar])
  // Al salir de la pantalla no se queda nada flotando.
  useEffect(() => cerrar, [cerrar])

  return (
    <HeroeCtx.Provider value={{ activo, alternar }}>
      {children}
      {activo && (
        <>
          <button type="button" aria-label="Regresar la tarjeta a su lugar" onClick={cerrar} className="fixed inset-0 z-50 cursor-zoom-out" tabIndex={-1} />
          <p className="a-heroe-pie a-etiqueta px-6">Toca fuera o presiona Esc para regresarla</p>
        </>
      )}
    </HeroeCtx.Provider>
  )
}

export type TarjetaProps = {
  /** Su lugar en el orden de entrada de la pantalla (0, 1, 2…; los que comparten número llegan juntos). */
  i?: number
  /** Clases del hueco: dónde va en la retícula. */
  hueco?: string
  /** Clases del cristal: relleno y lo de adentro. */
  className?: string
  talla?: 'tarjeta' | 'ficha'
  material?: 'cristal' | 'solido'
  /** Si la primera carga dibuja su silueta antes de que llegue (el «esqueleto blanco»). */
  silueta?: boolean
  /** Un nombre único: la tarjeta puede despegarse y flotar sola. */
  despega?: string
  /** Tarjeta protagonista: lleva `data-destacada`, que es lo que toman los bordes y el relleno «destacadas» del panel. Por defecto lo es la que despega. */
  destacada?: boolean
  /** Cómo se llama la tarjeta, para el botón de despegar. */
  nombre?: string
  /**
   * Cuerpo de vidrio líquido del kit (WebGL): la tarjeta refracta el fondo con un bisel y un velo lechoso para que
   * el texto se lea. Antes de que el vidrio despierte, y sin WebGL2, es el cristal lechoso de siempre.
   */
  vidrio?: boolean
  children: ReactNode
}

export function Tarjeta({ i = 0, hueco, className, talla = 'tarjeta', material = 'cristal', silueta = true, despega, destacada = Boolean(despega), nombre, vidrio = false, children }: TarjetaProps) {
  const ref = useRef<HTMLDivElement>(null)
  useSeccion(ref)
  const { activo, alternar } = useContext(HeroeCtx)
  const flota = despega !== undefined && activo === despega
  // «Pantalla por secciones»: el cristal llega y luego se revela lo de adentro (ver ui/construir.ts).
  const construye = useConstruye()
  return (
    <div ref={ref} className={cx('a-hueco', hueco)} data-construye={construye ? '' : undefined} data-silueta={silueta ? '' : undefined} data-despegable={despega ? '' : undefined} style={vars({ '--i': i })}>
      <Orden.Provider value={i}>
        <section
          className={cx('a-cristal a-entra', className)}
          data-talla={talla}
          data-material={material}
          data-destacada={destacada ? '' : undefined}
          data-glass-host={vidrio ? '' : undefined}
          data-liquida={vidrio ? '' : undefined}
          data-brillo={vidrio ? 'no' : undefined}
          data-borde={vidrio ? 'no' : undefined}
        >
          {vidrio && <VidrioTarjeta />}
          {/* Donde la gota deja su onda (ui/gota.tsx). Fijo: el kit vuelve a leer el vidrio cada vez que cambian los
              hijos de su anfitrión, y en un vidrio de este tamaño eso es un cuadro caro. */}
          {vidrio && <span className="a-onda-cupo" aria-hidden="true" />}
          {children}
          {despega && (
            <button
              type="button"
              className="a-redondo a-despega"
              aria-pressed={flota}
              aria-label={flota ? `Regresar ${nombre ?? 'la tarjeta'} a su lugar` : `Despegar ${nombre ?? 'la tarjeta'}`}
              onClick={() => alternar(despega, ref.current)}
            >
              <Ico icon={flota ? ArrowShrink01Icon : ArrowExpand01Icon} size={17} />
            </button>
          )}
        </section>
      </Orden.Provider>
    </div>
  )
}

/**
 * Óptica de una tarjeta grande de vidrio (la comanda). Bisel angosto con dispersión y un hilo de luz en el filo; el
 * centro queda plano, con un velo lechoso y desenfoque, porque encima van listas y cifras que se tienen que leer.
 */
const OPTICA_TARJETA: GlassOptics = {
  bendMode: 'bezel',
  bendDepth: 0.16,
  refraction: 2.4,
  dispersion: 0.7,
  rimShine: 0.85,
  saturation: 1.35,
  frostMix: 1,
  frostEdge: 0.35,
  light: 1,
  shadow: 0,
  cursorLight: false,
  borderColor: '#ffffff',
  borderAlpha: 0.45,
  borderWidth: 1,
  dark: { tint: 0.5, tintColor: '#17110d', borderAlpha: 0.3 },
}

/** El vidrio de una tarjeta: se monta con su pantalla (la tarjeta se deja ver cuando ya dibujó, ui/vidrio-listo.ts) y no se mueve con el puntero. */
function VidrioTarjeta() {
  return <GlassLayer material="clear" blur={7} tint={0.32} swell={false} pull={false} optics={OPTICA_TARJETA} />
}

/** Algo suelto sobre el gradiente (un título, una fila de controles) que entra en el mismo orden que las tarjetas. */
export function Suelta({ i = 0, className, children }: { i?: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useSeccion(ref)
  const construye = useConstruye()
  return (
    <div ref={ref} className={cx('a-suelta a-entra', className)} data-construye={construye ? '' : undefined} style={vars({ '--i': i })}>
      <Orden.Provider value={i}>{children}</Orden.Provider>
    </div>
  )
}
