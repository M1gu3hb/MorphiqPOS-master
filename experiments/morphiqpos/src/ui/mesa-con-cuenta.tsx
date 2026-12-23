import { useEffect, useRef, useState } from 'react'

import type { Renglon } from '~/data/cuenta-de-cien'
import type { Escena } from '~/maqueta/cuenta-lugares'
import type { MesaViva } from '~/maqueta/cuenta-viva'
import { pideTarjeta } from '~/maqueta/tarjeta'
import { negocio } from '~/site/negocio-vivo'
import { usePrefs } from '~/site/prefs'

import { logoDePapel } from './imagenes-papel'
import { MesaDeFrente } from './mesa-de-frente'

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
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [viva, setViva] = useState<MesaViva | null>(null)
  const [lista, setLista] = useState(false)
  const falla = useRef(alFallar)
  useEffect(() => {
    let sigue = true
    let mia: MesaViva | null = null
    const suyo = lienzo.current
    const cae = () => sigue && falla.current()
    // Sin tarjeta de video ni se baja: va la de frente.
    const tarjeta = suyo && pideTarjeta(suyo)
    if (!tarjeta) return cae() || undefined
    import('~/maqueta/cuenta-viva')
      .then(({ montarMesa }) => (sigue ? montarMesa({ lienzo: suyo, logo: logoDePapel(true)?.src ?? null, nombre: negocio().nombre, alPerder: cae }) : null))
      .then((m) => {
        // Se salió mientras se armaba.
        if (!sigue) return m?.desmontar()
        mia = m
        setViva(m)
      })
      // Sin red, también.
      .catch(cae)
    return () => {
      sigue = false
      if (mia) mia.desmontar()
      // Se salió antes de que llegara el 3D: la tarjeta ya pedida se devuelve.
      else tarjeta.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [])
  useEffect(() => viva?.quieto(movimiento === 'calma'), [viva, movimiento])
  useEffect(() => {
    if (!viva) return
    let sigue = true
    viva
      .vestir({ renglones, escena }, tema === 'dark')
      .then(() => sigue && setLista(true))
      .catch(() => sigue && falla.current())
    return () => {
      sigue = false
    }
  }, [viva, renglones, escena, tema])
  return <canvas ref={lienzo} aria-hidden data-lista={lista ? '' : undefined} />
}
