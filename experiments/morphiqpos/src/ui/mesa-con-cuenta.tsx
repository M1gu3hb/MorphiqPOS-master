import { useEffect, useState } from 'react'

import type { Renglon } from '~/data/cuenta-de-cien'
import type { Escena } from '~/maqueta/cuenta-lugares'
import { negocio } from '~/site/negocio-vivo'
import { usePrefs } from '~/site/prefs'

import { logoDePapel } from './imagenes-papel'
import { MesaDeFrente } from './mesa-de-frente'
import { enLaMesa } from './quieta'
import { useViva } from './viva'

// La mesa con la cuenta. Completa: el 3D vivo. Ligera, sin tarjeta de video o si algo falla: el mismo papel, de frente, sobre
// la mesa ya dibujada. Es un dibujo: lo que dice el papel también está en una tabla para el lector de pantalla.

type Props = { renglones: readonly Renglon[]; escena: Escena }

export function MesaConCuenta(p: Props) {
  const { version } = usePrefs()
  const [sin3D, setSin3D] = useState(false)
  if (version === 'ligera' || sin3D) return <MesaDeFrente {...p} />
  return <EnTresD {...p} alFallar={() => setSin3D(true)} />
}

function EnTresD({ renglones, escena, alFallar }: Props & { alFallar: () => void }) {
  const { tema, movimiento } = usePrefs()
  const { lienzo, viva, lista, viste } = useViva((con) => import('~/maqueta/cuenta-viva').then(({ montarMesa }) => montarMesa({ ...con, logo: logoDePapel(true)?.src ?? null, nombre: negocio().nombre })), alFallar, () => ['cuenta', tema, renglones, escena, negocio()], () => enLaMesa('cuenta'))
  useEffect(() => viva?.quieto(movimiento === 'calma'), [viva, movimiento])
  useEffect(() => (viva ? viste(viva.vestir({ renglones, escena }, tema === 'dark')) : undefined), [viva, viste, renglones, escena, tema])
  return <canvas ref={lienzo} aria-hidden data-lista={lista ? '' : undefined} />
}
