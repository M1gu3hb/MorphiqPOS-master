import { useEffect, useState, type ReactNode } from 'react'

import { empaqueDe, estaLista, type Empaque, type Pedido } from '~/data/llevar'
import { usePrefs } from '~/site/prefs'

import { cx, vars } from '../base'
import { CAPAS, PROPORCION, type Capa } from './capas'

// LA BOLSA. Es de papel y responde al pedido: llega plana y se abre, lo que cocina termina cae adentro, con todo adentro se
// dobla y se cierra, y al entregarse se va. Va dibujada por capas (atrás, lo que lleva, el frente), así que lo de adentro
// asoma de verdad por la boca. La etiqueta es texto de la página, puesto en la cara de la bolsa con su perspectiva: se
// lee, se busca y lo dice el lector de pantalla.

type Punto = readonly [number, number]
const ETIQUETA = { ancho: 320, alto: 254 }

/** La matriz que lleva un rectángulo de w × h a cuatro esquinas (homografía). */
function aEsquinas(w: number, h: number, q: readonly Punto[]) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q as unknown as [Punto, Punto, Punto, Punto]
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3
  const det = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / det
  const k = (dx1 * sy - sx * dy1) / det
  const m = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1]
  return `matrix3d(${m.map((v) => +v.toFixed(7)).join(',')})`
}

function Hoja({ capa, className, mueve = [0, 0] }: { capa: Capa; className?: string; mueve?: Punto }) {
  const [x, y, w, h] = CAPAS[capa].caja
  return <img src={`/morphiqpos/assets/llevar/${capa}.webp`} alt="" draggable={false} className={cx('b-capa', className)} style={{ left: `${x + mueve[0]}%`, top: `${y + mueve[1]}%`, width: `${w}%`, height: `${h}%` }} />
}

/** Dónde cae cada cosa en la boca. Lo más alto va atrás. */
const SUBE: Record<Empaque, number> = { vaso: -38, caja: -29, tazon: -30, rollo: -31 }
const FONDO: Record<Empaque, number> = { vaso: 0, caja: 1, rollo: 2, tazon: 3 }
const LUGARES: readonly (readonly number[])[] = [[], [2], [-12, 17], [-20, 1, 20], [-21, -4, 10, 22]]

function empaques(p: Pedido): readonly Empaque[] {
  const listas = p.lineas.filter((l) => l.lista).map((l) => empaqueDe(l.platillo))
  return [...listas].slice(0, 4).sort((a, b) => FONDO[a] - FONDO[b])
}

export type FormaBolsa = 'plana' | 'medio' | 'abierta' | 'junta' | 'picuda' | 'dobla' | 'cerrada'
const ABRE: readonly FormaBolsa[] = ['plana', 'medio', 'abierta']
const CIERRA: readonly FormaBolsa[] = ['junta', 'picuda', 'dobla', 'cerrada']
const CUADRO = 80

/** La forma que toca, pasando por sus cuadros: al abrirse y al cerrarse. En la ligera y en calma, de una vez. */
function useForma(meta: 'abierta' | 'cerrada', nueva: boolean): FormaBolsa {
  const { version, movimiento } = usePrefs() as { version?: string; movimiento: string }
  const quieta = version === 'ligera' || movimiento === 'calma'
  const [forma, setForma] = useState<FormaBolsa>(nueva && !quieta ? 'plana' : meta)
  useEffect(() => {
    if (forma === meta) return
    if (quieta) return setForma(meta)
    const pasos = meta === 'cerrada' ? CIERRA : ABRE
    const i = pasos.indexOf(forma)
    const t = setTimeout(() => setForma(pasos[i + 1] ?? meta), i < 0 ? 0 : CUADRO)
    return () => clearTimeout(t)
  }, [forma, meta, quieta])
  return forma
}

export function Bolsa({ pedido, ancho, nueva = false, forma: fija, children, className }: { pedido: Pedido; /** En puntos. */ ancho: number; /** Acaba de llegar: se arma. */ nueva?: boolean; /** Para una muestra: fija su forma. */ forma?: FormaBolsa; /** Lo que dice su etiqueta. */ children: ReactNode; className?: string }) {
  const viva = useForma(estaLista(pedido) ? 'cerrada' : 'abierta', nueva)
  const forma = fija ?? viva
  const alto = ancho / PROPORCION
  const abierta = forma === 'abierta'
  const cosas = abierta ? empaques(pedido) : []
  const donde = LUGARES[cosas.length]!
  const q = CAPAS[abierta ? 'frente' : forma].etiqueta.map(([x, y]) => [(x / 100) * ancho, (y / 100) * alto] as const)
  return (
    <span className={cx('b-bolsa', className)} data-forma={forma} style={vars({ '--b-ancho': `${ancho}px`, '--b-alto': `${alto}px` })}>
      <span aria-hidden className="b-dibujo">
        <Hoja capa={forma === 'plana' ? 'sombra-plana' : forma === 'medio' ? 'sombra-medio' : abierta || forma === 'junta' ? 'sombra-abierta' : 'sombra-cerrada'} className="b-sombra" />
        {abierta ? (
          <>
            <Hoja capa="atras" />
            {cosas.map((c, i) => (
              <Hoja key={`${c}${i}`} capa={c} className="b-cosa" mueve={[donde[i]!, SUBE[c]]} />
            ))}
            <Hoja capa="frente" />
          </>
        ) : (
          <Hoja capa={forma} />
        )}
      </span>
      <span className="b-etiqueta" style={{ width: ETIQUETA.ancho, height: ETIQUETA.alto, transform: aEsquinas(ETIQUETA.ancho, ETIQUETA.alto, q) }}>
        {children}
      </span>
    </span>
  )
}
