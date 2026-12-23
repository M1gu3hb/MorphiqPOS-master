import { useEffect, useRef, useState, type PointerEvent } from 'react'

import type { Categoria } from '~/data/menu'
import { usePrefs } from '~/site/prefs'

import { PaseDeFrente } from './de-frente'
import type { PaseVivo, Vestido } from './pase-viva'

// El pase. Completo: el 3D vivo; se toca un carril para elegirlo y un platillo se lleva con el dedo a otro. Ligera:
// las mismas comandas y los platillos ya dibujados, de frente.

type Props = { vestido: Vestido; alElegir: (id: string) => void; alMover: (c: Categoria, id: string) => void }
/** Menos que esto es un toque, no un arrastre. */
const HOLGURA = 7

export function ElPase(p: Props) {
  const { version } = usePrefs()
  return version === 'ligera' ? <PaseDeFrente {...p} /> : <EnTresD {...p} />
}

function EnTresD({ vestido, alElegir, alMover }: Props) {
  const { tema, movimiento } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [vivo, setVivo] = useState<PaseVivo | null>(null)
  const [lista, setLista] = useState(false)
  const lleva = useRef<{ c: Categoria | null; x: number; y: number; va: boolean; estacion: string | null } | null>(null)
  useEffect(() => {
    let sigue = true
    let mio: PaseVivo | null = null
    import('./pase-viva')
      .then(({ montarPase }) => montarPase({ lienzo: lienzo.current!, alPerder: () => {} }))
      .then((m) => {
        if (!sigue) return m.desmontar()
        mio = m
        setVivo(m)
      })
      .catch((e) => console.error('pase', e))
    return () => {
      sigue = false
      mio?.desmontar()
    }
  }, [])
  useEffect(() => vivo?.quieto(movimiento === 'calma'), [vivo, movimiento])
  useEffect(() => {
    if (!vivo) return
    let sigue = true
    vivo.vestir(vestido, tema === 'dark').then(() => sigue && setLista(true), (e) => console.error('pase', e))
    return () => {
      sigue = false
    }
  }, [vivo, vestido, tema])

  const baja = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!vivo || vestido.parte === 'tiempos') return
    const hay = vivo.en(e.clientX, e.clientY)
    lleva.current = { c: vestido.parte === 'estaciones' ? hay.platillo : null, x: e.clientX, y: e.clientY, va: false, estacion: hay.estacion }
    if (lleva.current.c) e.currentTarget.setPointerCapture(e.pointerId)
  }
  const mueve = (e: PointerEvent<HTMLCanvasElement>) => {
    const l = lleva.current
    if (!vivo) return
    if (!l) {
      e.currentTarget.style.cursor = vestido.parte === 'estaciones' && vivo.en(e.clientX, e.clientY).platillo ? 'grab' : ''
      return
    }
    if (!l.c || (!l.va && Math.hypot(e.clientX - l.x, e.clientY - l.y) < HOLGURA)) return
    l.va = true
    e.currentTarget.style.cursor = 'grabbing'
    vivo.llevar(l.c, e.clientX, e.clientY)
    const sobre = vivo.en(e.clientX, e.clientY).estacion
    if (sobre && sobre !== vestido.elegida) alElegir(sobre)
  }
  const suelta = (e: PointerEvent<HTMLCanvasElement>) => {
    const l = lleva.current
    lleva.current = null
    if (!vivo || !l) return
    e.currentTarget.style.cursor = ''
    if (!l.va) return l.estacion ? alElegir(l.estacion) : undefined
    const a = vivo.en(e.clientX, e.clientY).estacion
    vivo.soltar()
    if (l.c && a && vestido.cocina.de[l.c] !== a) alMover(l.c, a)
  }
  return (
    <canvas
      ref={lienzo}
      aria-hidden
      data-lista={lista ? '' : undefined}
      onPointerDown={baja}
      onPointerMove={mueve}
      onPointerUp={suelta}
      onPointerCancel={() => {
        lleva.current = null
        vivo?.soltar()
      }}
    />
  )
}
