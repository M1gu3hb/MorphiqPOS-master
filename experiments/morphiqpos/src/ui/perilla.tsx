import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

import { cx, vars } from './base'

// La perilla: un disco que sobresale, con su muesca, rodeado de un anillo que se enciende hasta el valor.
// El centro no gira: es el visor. Se gira arrastrando alrededor (o con las flechas). Dos anillos: de marcas
// (la de siempre) y de puntos (disco grande con la cifra en matriz, como un molino de café). El dial de
// temperatura (ui/dial.tsx) comparte el mismo gesto: `useArco`.

/** Grados de un punto respecto al centro: 0 arriba, positivo en el sentido del reloj. */
const gradosDe = (x: number, y: number) => (Math.atan2(x, -y) * 180) / Math.PI

/**
 * El gesto de un control que gira sobre un arco abierto por abajo: arrastrar alrededor, flechas, Re Pág,
 * Av Pág, Inicio y Fin. Tiene tope en los dos extremos (no se cruza por el hueco).
 */
export function useArco({ valor, alCambiar, min, max, paso, arco, deshabilitado }: { valor: number; alCambiar: (v: number) => void; min: number; max: number; paso: number; arco: number; deshabilitado?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [arrastra, setArrastra] = useState(false)
  const inicio = -arco / 2
  const parte = (valor - min) / (max - min)
  const giro = inicio + parte * arco

  const poner = (v: number) => {
    const justo = Math.max(min, Math.min(max, Math.round((v - min) / paso) * paso + min))
    if (justo !== valor) alCambiar(justo)
  }
  const desde = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    let g = gradosDe(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2))
    // En el hueco de abajo se queda en el extremo que le queda más cerca al valor actual.
    if (Math.abs(g) > arco / 2) g = giro >= 0 ? arco / 2 : -arco / 2
    // Cruzar de un extremo al otro por abajo no cuenta: la perilla tiene tope.
    if (Math.abs(g - giro) > arco * 0.75) return
    poner(min + ((g - inicio) / arco) * (max - min))
  }
  const tecla = (e: KeyboardEvent) => {
    if (deshabilitado) return
    const tramo = Math.max(paso, Math.round((max - min) / 10 / paso) * paso)
    const a: Record<string, number> = { ArrowUp: valor + paso, ArrowRight: valor + paso, ArrowDown: valor - paso, ArrowLeft: valor - paso, PageUp: valor + tramo, PageDown: valor - tramo, Home: min, End: max }
    if (!(e.key in a)) return
    e.preventDefault()
    poner(a[e.key])
  }
  const gesto = {
    onKeyDown: tecla,
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || deshabilitado) return
      e.currentTarget.setPointerCapture(e.pointerId)
      setArrastra(true)
      desde(e)
    },
    onPointerMove: (e: PointerEvent) => arrastra && desde(e),
    onPointerUp: () => setArrastra(false),
    onPointerCancel: () => setArrastra(false),
  }
  return { ref, arrastra, parte, giro, inicio, poner, gesto }
}

export function Perilla({
  valor,
  alCambiar,
  min,
  max,
  paso = 1,
  etiqueta,
  texto,
  tamano = 208,
  marcas = 37,
  variante = 'marcas',
  deshabilitado,
  forzar,
  className,
  children,
}: {
  valor: number
  alCambiar: (v: number) => void
  min: number
  max: number
  paso?: number
  etiqueta: string
  /** Cómo se lee el valor en voz alta: «2,000 pesos». */
  texto?: string
  /** Diámetro en px. */
  tamano?: number
  /** Cuántas marcas (o puntos) lleva el anillo. */
  marcas?: number
  /** `marcas`: rayitas y visor hundido. `puntos`: anillo punteado y disco grande, con la cifra sobre él. */
  variante?: 'marcas' | 'puntos'
  deshabilitado?: boolean
  /** Para la muestra: enseña «encima» o «presionado» sin cursor. */
  forzar?: 'encima' | 'presionado'
  className?: string
  /** El visor del centro. */
  children?: ReactNode
}) {
  const arco = variante === 'puntos' ? 280 : 270
  const { ref, arrastra, parte, giro, inicio, gesto } = useArco({ valor, alCambiar, min, max, paso, arco, deshabilitado })

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={deshabilitado ? -1 : 0}
      aria-label={etiqueta}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={valor}
      aria-valuetext={texto}
      aria-orientation="vertical"
      aria-disabled={deshabilitado || undefined}
      data-arrastra={arrastra ? '' : undefined}
      data-variante={variante}
      data-forzar={forzar}
      className={cx('a-perilla', className)}
      style={vars({ '--tam': `${tamano}px` })}
      {...gesto}
    >
      <svg aria-hidden viewBox="-100 -100 200 200" className="a-perilla-anillo">
        {Array.from({ length: marcas }, (_, k) => {
          const p = k / (marcas - 1)
          const enciende = p <= parte + 1e-6
          const ultima = enciende && (k + 1) / (marcas - 1) > parte + 1e-6
          const giroK = `rotate(${inicio + p * arco})`
          return variante === 'puntos' ? (
            <circle key={k} cx="0" cy="-93" r={ultima ? 3.3 : 2.3} transform={giroK} data-enciende={enciende ? '' : undefined} data-aqui={ultima ? '' : undefined} />
          ) : (
            <line key={k} x1="0" y1={ultima ? -98 : -96} x2="0" y2="-88" transform={giroK} data-enciende={enciende ? '' : undefined} data-aqui={ultima ? '' : undefined} />
          )
        })}
      </svg>
      <div aria-hidden className="a-perilla-cuerpo">
        <span className="a-perilla-giro" style={{ transform: `rotate(${giro}deg)` }}>
          <span className="a-perilla-muesca" />
        </span>
        <span className="a-perilla-visor">{children}</span>
      </div>
    </div>
  )
}
