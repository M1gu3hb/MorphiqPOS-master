import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import type { Renglon } from '~/data/cuenta-de-cien'
import { DE_FRENTE, monedasDe, MONTONES, type Corte, type Escena } from '~/maqueta/cuenta-lugares'
import { cabezaLista, Papel, PAPEL } from '~/maqueta/cuenta-papel'
import { SITIOS } from '~/maqueta/cuenta-sitios'
import { negocio } from '~/site/negocio-vivo'
import { usePrefs } from '~/site/prefs'
import { imagenVentas, type Tema } from '~/tokens'

import { logoDePapel } from './imagenes-papel'

// La mesa de la versión ligera: de frente y ya dibujada, por piezas (scripts/imagenes-ventas.mjs). El papel es el mismo de la
// completa, pintado aquí. Un solo lienzo que se pinta al cambiar algo y no se anima.

type Lienzo = CanvasRenderingContext2D
type Corrida = readonly [x: number, y: number, k: number]

const TELEFONO = '(max-width: 699px)'
const oyeTelefono = (avisa: () => void) => {
  const m = matchMedia(TELEFONO)
  m.addEventListener('change', avisa)
  return () => m.removeEventListener('change', avisa)
}

async function traerHoja(corte: Corte, tema: Tema) {
  const img = Object.assign(new Image(), { src: imagenVentas(corte, tema) })
  await img.decode()
  return img
}

function pinta(c: Lienzo, hoja: HTMLImageElement, papel: HTMLCanvasElement, e: Escena, corte: Corte) {
  const { piezas, papel: donde, pie, monedas } = SITIOS[corte]
  /** `corre`: a dónde se lleva, y de qué tamaño, lo que se fotografió en el pie. */
  const pon = (nombre: string, corre: Corrida = [0, 0, 1]) => {
    const pieza = piezas[nombre]
    if (!pieza) return
    const [sx, sy, w, h, x, y] = pieza
    const [dx, dy, k] = corre
    c.drawImage(hoja, sx, sy, w, h, pie[0] + dx + (x - pie[0]) * k, pie[1] + dy + (y - pie[1]) * k, w * k, h * k)
  }
  c.clearRect(0, 0, c.canvas.width, c.canvas.height)
  pon('mesa')
  c.drawImage(papel, ...donde)
  pon('pinza')
  if (e.precio) pon('precio')
  if (e.gafete) pon(`gafete-${e.gafete}`)
  for (const f of ['transferencia', 'tarjeta', 'efectivo'] as const) if (e.formas?.includes(f)) pon(f)
  const salen = monedasDe(e.propina ?? 0)
  const lugares = monedas[MONTONES.findIndex((n) => salen.length <= n)] ?? []
  // Las de atrás primero.
  for (let i = salen.length - 1; i >= 0; i--) pon(`moneda-${salen[i]}`, lugares[i])
}

export function MesaDeFrente({ renglones, escena }: { renglones: readonly Renglon[]; escena: Escena }) {
  const { tema } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const corte: Corte = useSyncExternalStore(oyeTelefono, () => matchMedia(TELEFONO).matches) ? 'corta' : 'larga'
  const [hay, setHay] = useState<{ hoja: HTMLImageElement; corte: Corte; cabeza: HTMLImageElement | string } | null>(null)
  useEffect(() => {
    let sigue = true
    Promise.all([traerHoja(corte, tema), cabezaLista(logoDePapel(true)?.src ?? null, negocio().nombre)])
      .then(([hoja, cabeza]) => sigue && setHay({ hoja, corte, cabeza }))
      // Sin la hoja no hay mesa: la respuesta y sus botones siguen igual.
      .catch(() => {})
    return () => {
      sigue = false
    }
  }, [corte, tema])
  const lista = hay?.corte === corte
  useEffect(() => {
    const c = lienzo.current?.getContext('2d')
    if (!c || !hay || hay.corte !== corte) return
    const escrito = Object.assign(document.createElement('canvas'), { width: PAPEL.ancho, height: PAPEL.alto })
    const suyo = escrito.getContext('2d')
    if (!suyo) return
    const papel = new Papel(hay.cabeza, corte === 'corta')
    papel.viste(renglones, true)
    papel.pinta(suyo)
    c.imageSmoothingQuality = 'high'
    pinta(c, hay.hoja, escrito, escena, corte)
  }, [hay, corte, renglones, escena])
  const [ancho, alto] = DE_FRENTE[corte].lienzo
  return <canvas ref={lienzo} width={ancho} height={alto} className="ac-frente" aria-hidden data-lista={lista ? '' : undefined} />
}
