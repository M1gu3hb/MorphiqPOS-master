import { useEffect, useRef, useState, type ReactNode } from 'react'

import type { Viva } from '~/maqueta/escenario'
import { pideTarjeta } from '~/maqueta/tarjeta'
import { usePrefs } from '~/site/prefs'

// Un objeto en 3D vivo, o el mismo dibujado de frente: en la versión ligera, sin tarjeta de video o si algo falla. Es un dibujo:
// lo que dice también está escrito en la pantalla.

type Montar<Que> = (con: { lienzo: HTMLCanvasElement; alPerder: () => void }) => Promise<Viva<Que>>
type Props<Que> = {
  /** Baja y arma el 3D. Tiene que ser siempre la misma. */
  carga: () => Promise<Montar<Que>>
  que: Que
  /** El de la versión ligera. */
  deFrente: ReactNode
}

export function EnTresD<Que>({ deFrente, ...p }: Props<Que>) {
  const { version } = usePrefs()
  const [sin3D, setSin3D] = useState(false)
  if (version === 'ligera' || sin3D) return deFrente
  return <Vivo {...p} alFallar={() => setSin3D(true)} />
}

function Vivo<Que>({ carga, que, alFallar }: Omit<Props<Que>, 'deFrente'> & { alFallar: () => void }) {
  const { tema, movimiento } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [viva, setViva] = useState<Viva<Que> | null>(null)
  const [lista, setLista] = useState(false)
  const falla = useRef(alFallar)
  useEffect(() => {
    let sigue = true
    let mia: Viva<Que> | null = null
    const suyo = lienzo.current
    const cae = () => sigue && falla.current()
    // Sin tarjeta de video ni se baja: va el de frente.
    const tarjeta = suyo && pideTarjeta(suyo)
    if (!tarjeta) return cae() || undefined
    carga()
      .then((montar) => (sigue ? montar({ lienzo: suyo, alPerder: cae }) : null))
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
  }, [carga])
  useEffect(() => viva?.quieto(movimiento === 'calma'), [viva, movimiento])
  useEffect(() => {
    if (!viva) return
    let sigue = true
    viva
      .vestir(que, tema === 'dark')
      .then(() => sigue && setLista(true))
      .catch(() => sigue && falla.current())
    return () => {
      sigue = false
    }
  }, [viva, que, tema])
  return <canvas ref={lienzo} aria-hidden data-lista={lista ? '' : undefined} />
}
