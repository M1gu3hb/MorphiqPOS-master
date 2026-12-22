import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { GlassLayer, GlassLens } from '@/components/liquid-glass'
import { getGlassEngine } from '@/components/liquid-glass/engine'
import { cx, Ico, type IconoDe } from '~/ui/base'

// La cápsula: la pieza suelta de la barra flotante, para la vitrina de Piezas (la navegación del POS, con sus dos
// formas, es site/navegacion.tsx). Una cápsula de vidrio líquido del kit (experimento 002) suspendida sobre el
// gradiente. Con `live`, el vidrio mira la página en cada cuadro: refracta la malla que respira y las
// tarjetas que pasan por debajo al desplazarse. La marca oscura viaja con resorte hasta la pantalla elegida.
// Antes de que el vidrio dibuje, y sin WebGL2, la cápsula es cristal lechoso del POS (su aspecto CSS).
// El vidrio se enciende cuando la pantalla ya se armó, para no retrasar la primera pintura.
//
// «Indicador líquido» (animación `indicador`): la marca deja de ser una píldora de CSS y pasa a ser la lente del
// segmentado «Hoy / Ayer» (`GlassLens` del kit): se estira, se agranda y se asienta en la parada elegida. La lente
// encuentra su parada por el elemento `data-glass-highlight` que va DENTRO de la parada elegida; las paradas siguen
// siendo enlaces/botones con `aria-current`/`aria-pressed`, sin roles de pestaña. Sin la animación (o en «calma», o
// sin WebGL2, o con la barra en cristal) es la píldora de CSS de siempre.

export type Parada<T extends string> = { id: T; nombre: string; icono: IconoDe }

export function Capsula<T extends string>({
  paradas,
  actual,
  vivo = true,
  vidrio = true,
  pinta,
  lente = false,
  className,
}: {
  paradas: readonly Parada<T>[]
  actual: T
  /** El vidrio vuelve a mirar la página en cada cuadro. */
  vivo?: boolean
  /** `false`: sólo el cristal lechoso de CSS, sin vidrio del kit. */
  vidrio?: boolean
  /** Cómo se pinta cada parada: un enlace o un botón, con estas clases y este contenido. */
  pinta: (p: Parada<T>, clases: string, contenido: ReactNode, guarda: (el: HTMLElement | null) => void) => ReactNode
  /** El indicador es la lente líquida del kit en vez de la píldora de CSS. Sin WebGL2 se queda en la píldora. */
  lente?: boolean
  className?: string
}) {
  // Con muchas paradas, en el teléfono van todas en icono y más juntas; en tableta sólo la elegida lleva nombre.
  // Seis ya son muchas: a 390 px, seis paradas con el nombre de la elegida no caben (4 px de más en la muestra de Componentes).
  const muchas = paradas.length > 5
  const [motor] = useState(() => !!getGlassEngine())
  const conLente = lente && motor
  const nodos = useRef(new Map<T, HTMLElement>())
  const [marca, setMarca] = useState<{ x: number; w: number; lista: boolean }>({ x: 0, w: 0, lista: false })

  useLayoutEffect(() => {
    if (conLente) return
    const medir = () => {
      const el = nodos.current.get(actual)
      if (el) setMarca((m) => ({ x: el.offsetLeft, w: el.offsetWidth, lista: m.w > 0 }))
    }
    medir()
    // La marca aparece en su sitio; sólo los cambios siguientes viajan.
    const id = requestAnimationFrame(() => setMarca((m) => ({ ...m, lista: true })))
    const el = nodos.current.get(actual)?.parentElement
    const ro = el ? new ResizeObserver(medir) : null
    if (el) ro!.observe(el)
    return () => {
      cancelAnimationFrame(id)
      ro?.disconnect()
    }
  }, [actual, paradas.length, conLente])

  return (
    <div data-glass-host="" data-vidrio={vidrio ? '' : undefined} className={cx('a-flotante relative inline-flex items-center gap-0.5 rounded-full p-1.5', muchas && 'max-sm:gap-0 max-sm:p-1', className)}>
      {vidrio && <GlassLayer material="clear" live={vivo} blur={7} tint={0.22} swell={false} pull={false} />}
      {conLente ? (
        <GlassLens value={actual} orientation="horizontal" />
      ) : (
        <span aria-hidden className="a-barra-marca" style={{ transform: `translateX(${marca.x}px)`, width: marca.w, transition: marca.lista ? undefined : 'none' }} />
      )}
      {paradas.map((p) => {
        const aqui = p.id === actual
        return pinta(
          p,
          cx(
            'relative z-10 flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full px-3.5 text-[0.875rem] font-medium whitespace-nowrap outline-offset-2 transition-colors duration-300 select-none sm:px-4',
            muchas && 'max-sm:min-w-10 max-sm:px-0',
            aqui ? 'text-papel' : 'text-tinta',
            // Con la lente, la parada elegida se pinta como las demás mientras la lente viaja: así se lee a través del vidrio.
            conLente && aqui && '[[data-glass-traveling]_&]:text-tinta [[data-glass-moving]_&]:transition-none',
          ),
          <>
            {conLente && aqui && <span aria-hidden data-glass-highlight="" className="a-barra-lente absolute inset-0 rounded-full [[data-glass-moving]_&]:opacity-0" />}
            <span className="relative z-20 flex items-center gap-2">
              <Ico icon={p.icono} size={19} />
              {/* Con la lente el nombre se oculta con display:none (la lente pinta lo que ve): el enlace lleva su `aria-label`. */}
              <span className={cx(conLente ? (muchas ? (aqui ? 'max-sm:hidden' : 'max-lg:hidden') : !aqui && 'max-sm:hidden') : muchas ? (aqui ? 'max-sm:sr-only' : 'max-lg:sr-only') : !aqui && 'max-sm:sr-only')}>{p.nombre}</span>
            </span>
          </>,
          (el) => {
            if (el) nodos.current.set(p.id, el)
            else nodos.current.delete(p.id)
          },
        )
      })}
    </div>
  )
}
