import { useEffect, useRef, useState } from 'react'

import { DADOS } from '~/data/puestos-del-equipo'
import { CREDENCIAL, CredencialPintada, type EnLaCredencial } from '~/maqueta/credencial-pintada'
import type { CredencialViva } from '~/maqueta/credencial-viva'
import { pideTarjeta } from '~/maqueta/tarjeta'
import { useNegocio } from '~/site/negocio-vivo'
import { useRelevo } from '~/routes/piezas/personas-relevo'
import { usePrefs } from '~/site/prefs'

import { vars } from './base'

// La credencial de quien se está viendo. Completa: el 3D vivo. Ligera, sin tarjeta de video o si algo falla: el mismo dibujo, de
// frente. Lo que dice también está escrito en la pantalla: aquí no hay nada que sólo se vea.

type Props = { es: EnLaCredencial }

export function CredencialColgada(p: Props) {
  const { version } = usePrefs()
  const [sin3D, setSin3D] = useState(false)
  // Otra persona, otro puesto o su PIN: la nueva se pinta encima de la que estaba.
  const { id, puesto, pin } = p.es
  if (version === 'ligera' || sin3D) return <DeFrente key={`${id} ${puesto} ${pin ? 'pin' : ''}`} {...p} />
  return <EnTresD {...p} alFallar={() => setSin3D(true)} />
}

function EnTresD({ es, alFallar }: Props & { alFallar: () => void }) {
  const { tema, movimiento } = usePrefs()
  const { nombre } = useNegocio()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [viva, setViva] = useState<CredencialViva | null>(null)
  const [lista, setLista] = useState(false)
  const falla = useRef(alFallar)
  useEffect(() => {
    let sigue = true
    let mia: CredencialViva | null = null
    const suyo = lienzo.current
    const cae = () => sigue && falla.current()
    // Sin tarjeta de video ni se baja: va la de frente.
    const tarjeta = suyo && pideTarjeta(suyo)
    if (!tarjeta) return cae() || undefined
    import('~/maqueta/credencial-viva')
      .then(({ montarCredencial }) => (sigue ? montarCredencial({ lienzo: suyo, negocio: nombre, alPerder: cae }) : null))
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
  }, [nombre])
  useEffect(() => viva?.quieto(movimiento === 'calma'), [viva, movimiento])
  useEffect(() => {
    if (!viva) return
    let sigue = true
    viva
      .vestir(es, tema === 'dark')
      .then(() => sigue && setLista(true))
      .catch(() => sigue && falla.current())
    return () => {
      sigue = false
    }
  }, [viva, es, tema])
  return <canvas ref={lienzo} aria-hidden data-lista={lista ? '' : undefined} />
}

/** La versión ligera: se pinta una vez con cada cambio. */
function DeFrente({ es }: Props) {
  const { nombre } = useNegocio()
  const hoja = useRelevo<HTMLDivElement>()
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let sigue = true
    const pinta = () => {
      const c = lienzo.current?.getContext('2d')
      if (!sigue || !c) return
      const p = new CredencialPintada(nombre)
      p.viste(es, true)
      if (es.pin) p.vuelta(c)
      else p.frente(c)
      lienzo.current?.setAttribute('data-lista', '')
    }
    // Con la letra de la casa ya cargada.
    document.fonts.load('300 40px Geist').then(pinta, pinta)
    return () => {
      sigue = false
    }
  }, [es, nombre])
  return (
    <div ref={hoja} className="ps-frente" data-queda="" aria-hidden style={vars({ '--suyo': DADOS[es.puesto].color })}>
      <i />
      <canvas ref={lienzo} width={CREDENCIAL.ancho} height={CREDENCIAL.alto} />
    </div>
  )
}
