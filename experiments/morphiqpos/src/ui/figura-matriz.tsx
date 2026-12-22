import { Matriz, MatrizCuenta } from './cifra'
import { useEntrada } from './graficas'

import { cx, vars } from './base'
import type { Forzar } from './superficies-base'

// La figura de matriz de puntos («Progress»): la cifra grande en matriz, una línea de avance con su resto punteado,
// el monto que falta también en matriz y una línea ondulada hecha de puntos, con tres puntos resaltados.
// El borde lleva una luz de canto (arriba a la izquierda y un reflejo abajo) que se apaga con «Brillo» en el panel.

const PUNTOS_ONDA = 44
const ONDA = Array.from({ length: PUNTOS_ONDA }, (_, k) => {
  const t = k / (PUNTOS_ONDA - 1)
  return { x: 6 + t * 288, y: 26 + Math.sin(t * Math.PI * 4.2 + 0.5) * 14 * (0.55 + 0.45 * Math.sin(t * Math.PI)) }
})
const MARCAS = [7, 17, 30] as const

export function FiguraMatriz({
  titulo,
  porcentaje,
  falta,
  nota,
  cargando,
  deshabilitada,
  forzar,
  className,
  alTocar,
}: {
  titulo: string
  /** 0 a 100. */
  porcentaje: number
  /** Lo que falta, en pesos enteros. */
  falta: number
  nota: string
  cargando?: boolean
  deshabilitada?: boolean
  forzar?: Forzar
  className?: string
  alTocar?: () => void
}) {
  const e = useEntrada<HTMLDivElement>()
  const toca = () => !deshabilitada && !cargando && alTocar?.()
  return (
    <article className={cx('a-cristal s-tarjeta s-toca s-figura', className)} data-forzar={forzar} aria-disabled={deshabilitada || undefined} aria-busy={cargando || undefined} onClick={toca}>
      <span aria-hidden className="s-figura-canto" />
      <h3 className="a-etiqueta">{titulo}</h3>
      {cargando ? (
        <div role="status" data-cargando className="mt-5">
          <span className="sr-only">Cargando la figura…</span>
          <span aria-hidden className="a-hueso block h-10 w-28 rounded-[8px]" />
          <span aria-hidden className="a-hueso mt-6 block h-2 w-full rounded-full" />
          <span aria-hidden className="a-hueso mt-6 block h-16 w-full rounded-[12px]" />
        </div>
      ) : (
        <div ref={e.ref} {...e.attrs} className="mt-4">
          <div className="flex items-end justify-between gap-4">
            <span className="flex items-baseline gap-1.5">
              <MatrizCuenta valor={Math.round(porcentaje)} digitos={2} alto={48} lectura={`${Math.round(porcentaje)} por ciento`} />
              <span aria-hidden className="text-[1.125rem] font-light text-suave">
                %
              </span>
            </span>
            <span className="a-etiqueta tabular-nums">de la meta del mes</span>
          </div>
          <div className="s-avance" role="img" aria-label={`Avance: ${Math.round(porcentaje)} por ciento`}>
            <span className="s-avance-lleno" style={vars({ '--g-v': porcentaje / 100 })} />
            <span className="s-avance-resto" />
          </div>
          <div className="mt-5 flex items-center gap-2.5">
            <span className="text-[1.0625rem] font-light text-suave" aria-hidden>
              $
            </span>
            <Matriz texto={String(falta)} alto={22} lectura={`${falta} pesos`} />
            <span className="a-etiqueta">{nota}</span>
          </div>
          <svg viewBox="0 0 300 52" role="img" aria-label="Línea de avance semanal" className="s-onda">
            {ONDA.map((p, k) => {
              const marca = MARCAS.indexOf(k as (typeof MARCAS)[number])
              return <circle key={k} cx={p.x} cy={p.y} r={marca >= 0 ? 4.2 : 1.7} className={marca >= 0 ? 's-onda-marca' : 's-onda-punto'} data-m={marca >= 0 ? marca : undefined} style={vars({ '--j': k })} />
            })}
          </svg>
        </div>
      )}
      <button type="button" className="s-estira-sr" disabled={deshabilitada || cargando} onClick={(ev) => (ev.stopPropagation(), toca())}>
        Ver el avance de la meta
      </button>
    </article>
  )
}
