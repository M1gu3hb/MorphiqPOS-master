import { useEffect, useRef, useState, type PointerEvent } from 'react'

import type { Escena } from '~/maqueta/cajones-pintado'
import type { MostradorVivo } from '~/maqueta/cajones-vivos'
import { pideTarjeta } from '~/maqueta/tarjeta'
import { usePrefs } from '~/site/prefs'

import { letrasListas, MostradorDeFrente } from './mostrador-de-frente'

// El mostrador con las cajas del negocio. Completa: el 3D vivo. Ligera, sin tarjeta de video o si algo falla: el mismo
// mostrador de frente, armado con piezas ya dibujadas. Tocar un cajón es un atajo: lo mismo está en la lista de cajas.

type Props = { escena: Escena; alTocar: (id: string) => void }

export function Mostrador(p: Props) {
  const { version } = usePrefs()
  const [sin3D, setSin3D] = useState(false)
  if (version === 'ligera' || sin3D) return <MostradorDeFrente {...p} />
  return <EnTresD {...p} alFallar={() => setSin3D(true)} />
}

function EnTresD({ escena, alTocar, alFallar }: Props & { alFallar: () => void }) {
  const { tema, movimiento } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [vivo, setVivo] = useState<MostradorVivo | null>(null)
  const [lista, setLista] = useState(false)
  const falla = useRef(alFallar)
  useEffect(() => {
    let sigue = true
    let mio: MostradorVivo | null = null
    const cae = () => sigue && falla.current()
    // Sin tarjeta de video ni se baja: va el de frente.
    const tarjeta = lienzo.current && pideTarjeta(lienzo.current)
    if (!tarjeta) return cae() || undefined
    Promise.all([import('~/maqueta/cajones-vivos'), letrasListas()])
      .then(([{ montarMostrador }]) => {
        if (!sigue || !lienzo.current) return
        mio = montarMostrador({ lienzo: lienzo.current, alPerder: cae })
        setVivo(mio)
      })
      // Sin red, también.
      .catch(cae)
    return () => {
      sigue = false
      if (mio) mio.desmontar()
      // Se salió antes de que llegara el 3D: la tarjeta ya pedida se devuelve.
      else tarjeta.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [])
  useEffect(() => vivo?.quieto(movimiento === 'calma'), [vivo, movimiento])
  useEffect(() => {
    if (!vivo) return
    let sigue = true
    vivo
      .vestir(escena, tema === 'dark')
      .then(() => sigue && setLista(true))
      .catch(() => sigue && falla.current())
    return () => {
      sigue = false
    }
  }, [vivo, escena, tema])

  const senalada = (e: PointerEvent) => vivo?.senalada(e.clientX, e.clientY) ?? null
  return (
    <canvas
      ref={lienzo}
      aria-hidden
      data-lista={lista ? '' : undefined}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') e.currentTarget.style.cursor = senalada(e) ? 'pointer' : ''
      }}
      onClick={(e) => {
        const id = vivo?.senalada(e.clientX, e.clientY)
        if (id) alTocar(id)
      }}
    />
  )
}
