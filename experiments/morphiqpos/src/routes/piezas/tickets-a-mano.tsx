import { useEffect, useState } from 'react'

import { mxn } from '~/data/restaurante'
import { useEnLinea } from '~/site/idavuelta'
import { seMueve } from '~/site/prefs'
import { useMedia } from '~/ui/base'
import { BotonLiquido } from '~/ui/controles'

import { listaParaPedir, type Devolviendo } from './tickets-estado'

// «DEVOLVER» A LA VISTA, con cualquier número de platillos. Mientras su botón no se ve, lo trae una píldora sobre la barra, como «Cobrar» en
// Cobrar. Si el botón cabe en la pantalla no hay píldora. Sólo con el motor.

/** Lo que tapa la barra de abajo. En computadora no hay: si se descontara, la píldora taparía un botón que sí cabe. */
const BARRA = 74

function useFuera(boton: HTMLElement | null) {
  const [fuera, setFuera] = useState(false)
  const tapa = useMedia('(max-width: 1023px), (orientation: portrait)') ? BARRA : 0
  useEffect(() => {
    if (!boton) return setFuera(false)
    // Con medio botón a la vista ya se puede tocar: nunca se ven los dos.
    const ve = new IntersectionObserver(([e]) => setFuera(e!.intersectionRatio < 0.5), { threshold: [0, 0.5, 1], rootMargin: `0px 0px -${tapa}px` })
    ve.observe(boton)
    return () => ve.disconnect()
  }, [boton, tapa])
  return fuera
}

/** Falta decir algo: se lleva a la primera respuesta que falta, y si no es eso, a lo que explica por qué no se puede. */
function irALoQueFalta(boton: HTMLElement, sinMotivo: boolean) {
  const papel = boton.closest('.ve-devolver')
  const que = papel?.querySelector('.ve-otra-vez > div:not(:has([aria-checked="true"]))') ?? (sinMotivo ? papel?.querySelector('.ve-por-que') : null) ?? papel?.querySelector('.ve-no') ?? boton
  que.scrollIntoView({ block: 'center', behavior: seMueve() ? 'smooth' : 'auto' })
}

/** `boton`: el de verdad, en el papel de la devolución (`d`) o al lado del ticket. Quien lee con el teclado o de oído usa ése. */
export function DevolverAMano({ boton, d, alDevolver }: { boton: HTMLButtonElement | null; d?: Devolviendo; alDevolver: () => void }) {
  const fuera = useFuera(boton)
  const enLinea = useEnLinea()
  const tocar = () => {
    if (!d) return alDevolver()
    if (listaParaPedir(d, enLinea)) return void d.confirmar()
    irALoQueFalta(boton!, !d.motivo)
  }
  return (
    <div className="ve-a-mano-hueco" aria-hidden>
      <div className="a-carrito ve-a-mano" data-de={d ? 'papel' : 'ticket'} data-oculto={!boton || !fuera || d?.pidiendo ? '' : undefined}>
        <BotonLiquido tabIndex={-1} disabled={d && !d.monto} onClick={tocar}>
          {d?.monto ? `Devolver ${mxn(d.monto)}` : 'Devolver'}
        </BotonLiquido>
      </div>
    </div>
  )
}
