import { useEffect, useRef, useState, type PointerEvent } from 'react'

import type { Categoria } from '~/data/menu'
import { usePrefs } from '~/site/prefs'
import { dePaseDe } from '~/ui/quieta'
import { useViva } from '~/ui/viva'

import { PaseDeFrente } from './de-frente'
import type { Vestido } from './pase-viva'

// El pase. Completo: el 3D vivo; se toca un carril para elegirlo y un platillo se lleva con el dedo a otro. Ligera:
// las mismas comandas y los platillos ya dibujados, de frente; también sin tarjeta de video.

type Props = { vestido: Vestido; alElegir: (id: string) => void; alMover: (c: Categoria, id: string) => void }
/** Menos que esto es un toque, no un arrastre. */
const HOLGURA = 7

export function ElPase(p: Props) {
  const { version } = usePrefs()
  const [sin3D, setSin3D] = useState(false)
  if (version === 'ligera' || sin3D) return <PaseDeFrente {...p} />
  return <EnTresD {...p} alFallar={() => setSin3D(true)} />
}

function EnTresD({ vestido, alElegir, alMover, alFallar }: Props & { alFallar: () => void }) {
  const { tema, movimiento } = usePrefs()
  const { lienzo, viva: vivo, lista, viste } = useViva((con) => import('./pase-viva').then(({ montarPase }) => montarPase(con)), alFallar, () => ['pase', tema, vestido], () => (vestido.parte === 'estaciones' ? dePaseDe(vestido.cocina) : null))
  const lleva = useRef<{ c: Categoria | null; x: number; y: number; va: boolean; estacion: string | null } | null>(null)
  useEffect(() => vivo?.quieto(movimiento === 'calma'), [vivo, movimiento])
  useEffect(() => (vivo ? viste(vivo.vestir(vestido, tema === 'dark')) : undefined), [vivo, viste, vestido, tema])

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
