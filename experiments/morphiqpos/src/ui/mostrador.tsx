import { useEffect, useState, type PointerEvent } from 'react'

import type { Escena } from '~/maqueta/cajones-pintado'
import { usePrefs } from '~/site/prefs'

import { letrasListas, MostradorDeFrente } from './mostrador-de-frente'
import { deCajas } from './quieta'
import { useViva } from './viva'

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
  const { lienzo, viva: vivo, lista, viste } = useViva((con) => Promise.all([import('~/maqueta/cajones-vivos'), letrasListas()]).then(([{ montarMostrador }]) => montarMostrador(con)), alFallar, () => ['mostrador', tema, escena], () => deCajas(escena.pila.length + 1))
  useEffect(() => vivo?.quieto(movimiento === 'calma'), [vivo, movimiento])
  useEffect(() => (vivo ? viste(vivo.vestir(escena, tema === 'dark')) : undefined), [vivo, viste, escena, tema])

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
