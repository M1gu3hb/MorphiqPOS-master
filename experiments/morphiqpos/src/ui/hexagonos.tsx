import { useId, useState, type KeyboardEvent } from 'react'

import { cx, vars } from './base'
import { Esqueleto, useEntrada, Vacia } from './graficas'

// Mapa de calor en panal: cada celda es un hexágono. Aquí, la ocupación del salón por zona (filas) y hora (columnas).
// La escala es secuencial de un solo tono (el acento de la paleta sobre el papel del tema) en cinco pasos, y el valor
// también se lee en el TAMAÑO de la celda: no depende sólo del color. Para el lector de pantalla hay un resumen y
// cada celda dice su valor («Salón, 20 h: 100 %, muy alta»); con teclado es una sola parada y las flechas recorren el panal.

const R = 21
const W = Math.sqrt(3) * R
const FILA = R * 1.5
const MARGEN_X = 62
const MARGEN_Y = 8
const PASOS = [
  { hasta: 20, nombre: 'muy baja', rango: '0–20 %' },
  { hasta: 40, nombre: 'baja', rango: '21–40 %' },
  { hasta: 60, nombre: 'media', rango: '41–60 %' },
  { hasta: 80, nombre: 'alta', rango: '61–80 %' },
  { hasta: 100, nombre: 'muy alta', rango: '81–100 %' },
] as const
const paso = (v: number) => PASOS.findIndex((p) => v <= p.hasta)

function puntos(cx0: number, cy0: number, r: number) {
  return Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 180) * (60 * k - 30)
    return `${(cx0 + r * Math.cos(a)).toFixed(1)},${(cy0 + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')
}

export function Panal({
  filas,
  columnas,
  valores,
  etiqueta,
  unidad = '%',
  cargando,
  vacia,
  className,
}: {
  filas: readonly string[]
  columnas: readonly (string | number)[]
  valores: readonly (readonly number[])[]
  etiqueta: string
  unidad?: string
  cargando?: boolean
  vacia?: string
  className?: string
}) {
  const e = useEntrada<SVGSVGElement>()
  const id = useId()
  const [foco, setFoco] = useState<[number, number]>([0, 0])
  const [activa, setActiva] = useState<[number, number] | null>(null)
  const [conTeclado, setConTeclado] = useState(false)

  const alto = Math.max(1, filas.length)
  const ancho = columnas.length
  if (cargando) return <Esqueleto forma="calor" alto={170} className={className} />
  if (!alto || !ancho || !valores.length) return <Vacia texto={vacia ?? 'Todavía no hay datos de ocupación.'} alto={170} className={className} />

  const vw = MARGEN_X + ancho * W + W / 2 + 4
  const vh = MARGEN_Y * 2 + (alto - 1) * FILA + 2 * R + 22
  const cx0 = (f: number, c: number) => MARGEN_X + W / 2 + c * W + (f % 2) * (W / 2)
  const cy0 = (f: number) => MARGEN_Y + R + f * FILA

  let max = { f: 0, c: 0, v: -1 }
  let min = { f: 0, c: 0, v: 101 }
  valores.forEach((fila, f) =>
    fila.forEach((v, c) => {
      if (v > max.v) max = { f, c, v }
      if (v < min.v) min = { f, c, v }
    }),
  )
  const lectura = (f: number, c: number) => `${filas[f]}, ${columnas[c]} h: ${valores[f][c]} ${unidad}, ${PASOS[paso(valores[f][c])].nombre}`
  const resumen = `${etiqueta}. Va de ${min.v} a ${max.v} ${unidad}. Lo más lleno: ${filas[max.f]} a las ${columnas[max.c]} h, ${max.v} ${unidad}. Lo más vacío: ${filas[min.f]} a las ${columnas[min.c]} h, ${min.v} ${unidad}. Usa las flechas para recorrer las celdas.`

  const alTeclear = (ev: KeyboardEvent) => {
    let [f, c] = foco
    if (ev.key === 'ArrowRight') c = Math.min(ancho - 1, c + 1)
    else if (ev.key === 'ArrowLeft') c = Math.max(0, c - 1)
    else if (ev.key === 'ArrowDown') f = Math.min(alto - 1, f + 1)
    else if (ev.key === 'ArrowUp') f = Math.max(0, f - 1)
    else if (ev.key === 'Home') c = 0
    else if (ev.key === 'End') c = ancho - 1
    else return
    ev.preventDefault()
    setConTeclado(true)
    setFoco([f, c])
    ;(ev.currentTarget.querySelector(`[data-f="${f}"][data-c="${c}"]`) as SVGElement | null)?.focus()
  }

  const lee = activa ?? (conTeclado ? foco : null)
  return (
    <figure className={cx('s-panal', className)}>
      <p id={`${id}-r`} className="sr-only">
        {resumen}
      </p>
      <svg ref={e.ref} {...e.attrs} viewBox={`0 0 ${vw} ${vh}`} role="group" aria-label={etiqueta} aria-describedby={`${id}-r`} className="s-panal-svg" onKeyDown={alTeclear} onPointerLeave={() => setActiva(null)}>
        {filas.map((n, f) => (
          <text key={n} x={MARGEN_X - 10} y={cy0(f) + 4} textAnchor="end" className="s-panal-eje">
            {n}
          </text>
        ))}
        {columnas.map((h, c) => (
          <text key={h} x={cx0(0, c) + W / 4} y={vh - 4} textAnchor="middle" className="s-panal-eje">
            {h}&nbsp;h
          </text>
        ))}
        {valores.map((fila, f) =>
          fila.map((v, c) => {
            const p = paso(v)
            const r = R * (0.8 + 0.2 * (v / 100)) - 1.5
            const esFoco = foco[0] === f && foco[1] === c
            return (
              <g
                key={`${f}-${c}`}
                data-f={f}
                data-c={c}
                role="img"
                aria-label={lectura(f, c)}
                tabIndex={esFoco ? 0 : -1}
                className="s-hex"
                onFocus={(ev) => {
                  setFoco([f, c])
                  setConTeclado(ev.currentTarget.matches(':focus-visible'))
                }}
                onBlur={() => setConTeclado(false)}
                onPointerEnter={() => setActiva([f, c])}
                onPointerDown={() => (setActiva([f, c]), setFoco([f, c]))}
              >
                <polygon points={puntos(cx0(f, c), cy0(f), r)} className="s-hex-p" data-paso={p} style={vars({ '--j': f + c })} />
              </g>
            )
          }),
        )}
        {lee && (
          <g aria-hidden>
            <polygon points={puntos(cx0(lee[0], lee[1]), cy0(lee[0]), R - 0.5)} className="s-hex-halo" />
            <polygon points={puntos(cx0(lee[0], lee[1]), cy0(lee[0]), R - 0.5)} className="s-hex-foco" />
          </g>
        )}
      </svg>
      <figcaption className="s-panal-pie">
        <p className="s-panal-lectura" aria-hidden>
          {lee ? (
            <>
              <strong className="font-medium">{filas[lee[0]]}</strong> · {columnas[lee[1]]}&nbsp;h · <span className="tabular-nums">{valores[lee[0]][lee[1]]}&nbsp;{unidad}</span>
            </>
          ) : (
            <span className="a-etiqueta">Toca o enfoca una celda para leerla.</span>
          )}
        </p>
        <div className="s-leyenda" aria-hidden>
          <span className="a-etiqueta">Menos</span>
          {PASOS.map((p, j) => (
            <svg key={p.rango} viewBox="-12 -12 24 24" width="20" height="20" className="shrink-0">
              <polygon points={puntos(0, 0, 8 + j * 0.8)} className="s-hex-p" data-paso={j} />
            </svg>
          ))}
          <span className="a-etiqueta">Más</span>
          <span className="a-etiqueta tabular-nums">· 0 a 100 %</span>
        </div>
      </figcaption>
    </figure>
  )
}
