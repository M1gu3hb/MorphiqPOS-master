import { mxn } from '~/data/restaurante'

import type { Vuelta } from './idavuelta'
import type { Cobro, FalloTerminal } from './terminal'

// LO QUE SE DICE DE LA TARJETA CON EL MOTOR, cuando la terminal está aparte y si pasó lo dice quien cobra (datos/tarjeta-viva.ts).

type EnQueVa = Pick<Vuelta<Cobro, FalloTerminal>, 'fase' | 'fallo' | 'trabajo'> & { porque?: string }
type Dicho = { titulo: string; detalle?: string; tono?: 'alerta' | 'bien' }

/** El banco ya cobró: de aquí en adelante no se pasa otra vez. */
export const yaCobro = ({ fallo }: Pick<EnQueVa, 'fallo'>) => fallo === 'sinAnotar' || fallo === 'porAclarar'

/** Con «Cobro con terminal» apagado: se anota de un toque, cuando ya salió aprobada. */
export const DE_UN_TOQUE = { titulo: 'Cóbrala en la terminal', detalle: 'Cuando salga aprobada, toca «Cobrar».', anotando: 'Anotando el cobro…' }

export function diceTarjeta({ fase, fallo, trabajo, porque }: EnQueVa): Dicho {
  const cuanto = trabajo ? mxn(trabajo.monto) : ''
  switch (fase) {
    case 'quieta':
      return { titulo: 'Terminal lista', detalle: 'Al cobrar se revisa la cuenta y se dice cuánto pasar en la terminal.' }
    case 'enviando':
      return { titulo: 'Revisando la cuenta…', detalle: cuanto }
    case 'recibido':
      return { titulo: `Pasa la tarjeta por ${cuanto}`, detalle: 'Cuando la terminal diga aprobada, toca «Ya pasó».' }
    case 'encurso':
      return { titulo: 'Anotando el cobro…', detalle: cuanto }
    case 'listo':
      return { titulo: 'Pago aprobado', tono: 'bien' }
    case 'fallo':
      if (fallo === 'rechazada') return { titulo: 'Tarjeta rechazada', detalle: 'El banco no la autorizó y no se cobró nada. Prueba con otra tarjeta u otra forma de pago.', tono: 'alerta' }
      if (fallo === 'sinAnotar') return { titulo: `Ya pasó: falta anotar ${cuanto}`, detalle: porque ?? 'No la pases otra vez. En cuanto haya conexión se anota solo.', tono: 'alerta' }
      if (fallo === 'porAclarar') return { titulo: `Ya pasó y no entró a la cuenta: ${cuanto}`, detalle: `${porque ?? ''} Quedó escrito para aclararlo. No la pases otra vez.`.trim(), tono: 'alerta' }
      return { titulo: 'La terminal no contesta', detalle: 'No se sabe si cobró. Reintentar manda el mismo cobro: no se cobra dos veces.', tono: 'alerta' }
  }
}

/** Antes de irse de Cobrar: qué pasa con ese cobro. `null`: no hay nada que preguntar. */
export function alSalirConTarjeta(v: EnQueVa, mesa: string): { titulo: string; texto: string } | null {
  if (v.fase === 'enviando' || v.fase === 'listo' || v.fase === 'quieta') return null
  if (v.fase === 'encurso') return { titulo: 'Se está anotando el cobro', texto: 'Si sales, se termina de anotar solo y aquí te avisamos.' }
  if (yaCobro(v)) return { titulo: 'La tarjeta ya pasó', texto: v.fallo === 'sinAnotar' ? `Falta anotarlo en ${mesa}. Si sales, se anota solo en cuanto haya conexión. No la pases otra vez.` : `No entró a la cuenta de ${mesa} y quedó escrito para aclararlo. No la pases otra vez.` }
  return { titulo: 'Falta decir si pasó la tarjeta', texto: `Si sales, queda pendiente en ${mesa}. Al volver a cobrarla se pregunta otra vez, y mientras no sale otro cobro.` }
}
/** Lo que dice la hoja de «¿No pasó?». */
export const SI_NO_PASO = 'Búscalo en la terminal. Si pasó, déjalo pendiente y toca «Ya pasó». Si no pasó, se suelta y se cobra otra vez; queda escrito que lo dijiste tú.'
