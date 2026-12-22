import { Alert02Icon, Refresh01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, type ComponentProps } from 'react'

import { momento } from '~/momentos'
import { envioSimulado, idDeTrabajo, useIdaVuelta } from '~/site/idavuelta'

import { avisar, cerrarAviso } from './aviso'
import type { IconoDe } from './base'
import { Boton } from './controles'

// UN BOTÓN QUE MANDA ALGO Y ESPERA A QUE LLEGUE (el recibo por correo, el ticket por WhatsApp). Es la ida y vuelta
// de site/idavuelta.ts en su forma más chica: el botón mismo dice en qué va.
//
//   «Enviar por correo» ─toque→ girando ─entregado→ «Enviado ✓» (un momento) → «Enviar por correo»
//                                  └─no salió→ «Reintentar envío» + un aviso que dice por qué (manda el mismo, no otro)
//
// No hay aviso cuando sale bien: ya lo dijo el botón, con su sonido.

/** Cuánto se queda diciendo «Enviado» antes de volver a su reposo (ms). */
const DICE_ENVIADO = 2400

export function BotonEnvio({
  children,
  icono,
  clase,
  que,
  disabled,
  ...resto
}: Omit<ComponentProps<typeof Boton>, 'onClick' | 'antes' | 'cargando' | 'children'> & {
  /** Lo que dice en reposo: «Enviar por correo». */
  children: string
  icono: IconoDe
  /** La clase de trabajo, para su id (`recibo`, `ticket`). */
  clase: string
  /** Qué se manda, para el aviso si no sale: «el recibo MP-4181». */
  que: string
}) {
  const envio = useIdaVuelta(envioSimulado)
  // El botón que se tocó: de ahí sale el momento cuando llega.
  const boton = useRef<HTMLButtonElement | null>(null)
  // `reintentar` más reciente, para la acción del aviso.
  const reintentar = useRef(envio.reintentar)
  reintentar.current = envio.reintentar
  // El aviso de «no se envió»: se quita en cuanto se reintenta (o si el botón ya no está), para que no contradiga.
  const aviso = useRef<number | null>(null)
  const quitarAviso = () => {
    if (aviso.current !== null) cerrarAviso(aviso.current)
    aviso.current = null
  }
  useEffect(() => quitarAviso, [])

  useEffect(() => {
    if (envio.fase !== 'fallo') quitarAviso()
    if (envio.fase === 'listo') {
      momento('enviado', { desde: boton.current })
      const t = window.setTimeout(envio.cerrar, DICE_ENVIADO)
      return () => window.clearTimeout(t)
    }
    if (envio.fase === 'fallo')
      aviso.current = avisar({
        titulo: `No se envió ${que}`,
        detalle: 'Sin conexión. Sigue aquí: reintenta cuando vuelva la red.',
        tono: 'mal',
        icono: Alert02Icon,
        accion: { texto: 'Reintentar', alHacer: () => reintentar.current() },
      })
    // Sólo al cambiar de paso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [envio.fase, envio.intento])

  const fase = envio.fase
  return (
    <>
      <Boton
        {...resto}
        antes={fase === 'listo' ? Tick02Icon : fase === 'fallo' ? Refresh01Icon : icono}
        cargando={fase === 'enviando'}
        disabled={disabled}
        onClick={(e) => {
          boton.current = e.currentTarget
          if (fase === 'listo') return
          if (fase === 'fallo') envio.reintentar()
          else envio.mandar({ id: idDeTrabajo(clase) })
        }}
      >
        <span key={fase === 'listo' ? 'listo' : fase === 'fallo' ? 'fallo' : 'reposo'} className="a-cambia">
          {fase === 'listo' ? 'Enviado' : fase === 'fallo' ? 'Reintentar envío' : children}
        </span>
      </Boton>
      {/* Fuera del botón (dentro se sumaba a su nombre). El fallo no se repite aquí: ya lo dice su aviso. */}
      <span role="status" className="sr-only">
        {fase === 'enviando' ? 'Enviando…' : fase === 'listo' ? 'Enviado' : ''}
      </span>
    </>
  )
}
