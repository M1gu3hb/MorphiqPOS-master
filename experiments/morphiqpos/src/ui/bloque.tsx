import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import { cx, vars } from './base'

// El deslizador de bloque: un pozo grande que se llena hasta el valor, con la cifra adentro («Temperatura del
// aceite · 180 °C»). La cifra va dos veces: una en tinta sobre el pozo y otra, en la tinta del relleno, dentro
// de una capa que se recorta con `clip-path`; así cada letra cambia de color justo donde pasa el borde y se lee
// bien a cualquier valor. Arrastrar, tocar o flechas (Inicio, Fin, Re Pág, Av Pág).

export function Bloque({
  valor,
  alCambiar,
  min,
  max,
  paso = 1,
  etiqueta,
  unidad = '°C',
  texto,
  deshabilitado,
  forzar,
  className,
}: {
  valor: number
  alCambiar: (v: number) => void
  min: number
  max: number
  paso?: number
  etiqueta: string
  unidad?: string
  /** Cómo se lee el valor en voz alta: «180 grados». */
  texto?: string
  deshabilitado?: boolean
  forzar?: 'encima' | 'presionado'
  className?: string
}) {
  const pozo = useRef<HTMLDivElement>(null)
  const [arrastra, setArrastra] = useState(false)
  const parte = (valor - min) / (max - min)

  const poner = (v: number) => {
    const justo = Math.max(min, Math.min(max, Math.round((v - min) / paso) * paso + min))
    if (justo !== valor) alCambiar(justo)
  }
  const desde = (e: PointerEvent) => {
    const r = pozo.current!.getBoundingClientRect()
    poner(min + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (max - min))
  }
  const tecla = (e: KeyboardEvent) => {
    const tramo = Math.max(paso, Math.round((max - min) / 10 / paso) * paso)
    const a: Record<string, number> = { ArrowUp: valor + paso, ArrowRight: valor + paso, ArrowDown: valor - paso, ArrowLeft: valor - paso, PageUp: valor + tramo, PageDown: valor - tramo, Home: min, End: max }
    if (!(e.key in a)) return
    e.preventDefault()
    poner(a[e.key])
  }
  const cifra = (
    <>
      <span className="a-bloque-etiqueta">{etiqueta}</span>
      <span className="a-bloque-cifra">
        {valor}
        <small>{unidad}</small>
      </span>
    </>
  )
  return (
    <div
      ref={pozo}
      role="slider"
      tabIndex={deshabilitado ? -1 : 0}
      aria-label={etiqueta}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={valor}
      aria-valuetext={texto ?? `${valor} ${unidad}`}
      aria-disabled={deshabilitado || undefined}
      data-arrastra={arrastra ? '' : undefined}
      data-forzar={forzar}
      className={cx('a-bloque', className)}
      style={vars({ '--p': parte })}
      onKeyDown={deshabilitado ? undefined : tecla}
      onPointerDown={(e) => {
        if (e.button !== 0 || deshabilitado) return
        e.currentTarget.setPointerCapture(e.pointerId)
        setArrastra(true)
        desde(e)
      }}
      onPointerMove={(e) => arrastra && desde(e)}
      onPointerUp={() => setArrastra(false)}
      onPointerCancel={() => setArrastra(false)}
    >
      <div aria-hidden className="a-bloque-capa">
        {cifra}
      </div>
      <div aria-hidden className="a-bloque-relleno">
        <div className="a-bloque-capa">{cifra}</div>
      </div>
    </div>
  )
}
