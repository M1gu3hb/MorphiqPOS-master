import { mxn } from '~/data/restaurante'

import { enLinea, relojes, SIN_RED, SIN_RESPUESTA, type OtroLado, type Vuelta } from './idavuelta'
import { prefs } from './prefs'

// LA TERMINAL DE TARJETA, con la misma ida y vuelta que la comanda (site/idavuelta.ts). Cobrar con tarjeta no es
// «ya quedó» al tocar el botón: el monto viaja a la terminal, la terminal espera la tarjeta, el banco autoriza y
// sólo entonces el pago cuenta.
//
//   enviando: el monto va a la terminal · recibido: la terminal lo tiene y espera la tarjeta
//   encurso:  leyó la tarjeta, el banco autoriza · listo: aprobado · fallo: rechazada, no contesta o sin conexión
//
// Aquí no hay terminal: la simula este otro lado, con los tiempos de una de verdad. Qué contesta al primer intento
// lo elige el panel («Qué contesta la terminal»); al reintentar aprueba, como si pasaran otra tarjeta. Reintentar
// manda EL MISMO cobro (su id): una terminal de verdad lo reconoce y no cobra dos veces.

export type Cobro = { id: string; monto: number }
/** Sólo con el motor: `sinAnotar`, ya pasó y el servidor todavía no lo tiene; `porAclarar`, lo tiene apuntado y no lo pudo abonar. */
export type FalloTerminal = 'rechazada' | 'sinRespuesta' | 'sinConexion' | 'sinAnotar' | 'porAclarar'

/** El nombre con que la caja conoce a su terminal. */
export const TERMINAL = 'Terminal 2'

/** Lo que tarda cada tramo (ms): el monto en aparecer en la terminal, el cliente en acercar la tarjeta y el banco en contestar. */
export const TIEMPOS_TERMINAL = { despierta: 700, tarjeta: 1500, banco: 1700 } as const
/** Lo que tarda en aprobarla un banco que contesta tarde, ya que la terminal se dio por vencida (ms). */
const TARDE = 20_000

export const terminalSimulada: OtroLado<Cobro, FalloTerminal> = (_cobro, r, intento) => {
  const k = relojes()
  if (!enLinea()) {
    k.luego(SIN_RED, () => r.fallo('sinConexion'))
    return k.cancelar
  }
  const contesta = intento === 1 ? prefs().simTerminal : 'aprueba'
  if (contesta === 'sinRespuesta' || contesta === 'tarde') {
    k.luego(SIN_RESPUESTA, () => r.fallo('sinRespuesta'))
    if (contesta === 'tarde') k.luego(SIN_RESPUESTA + TARDE, r.listo)
    return k.cancelar
  }
  const t = TIEMPOS_TERMINAL
  k.luego(t.despierta, r.recibido)
  k.luego(t.despierta + t.tarjeta, r.encurso)
  k.luego(t.despierta + t.tarjeta + t.banco, contesta === 'rechaza' ? () => r.fallo('rechazada') : r.listo)
  return k.cancelar
}

/** Lo que se dice del cobro con tarjeta, según en qué va. `duda`: un intento anterior se quedó sin respuesta. */
export function diceTerminal(v: Vuelta<Cobro, FalloTerminal> & { duda?: boolean }): { titulo: string; detalle?: string; tono?: 'alerta' | 'bien' } {
  switch (v.fase) {
    case 'quieta':
      return { titulo: `${TERMINAL} lista`, detalle: 'Al cobrar, el monto llega a la terminal y el cliente acerca su tarjeta.' }
    case 'enviando':
      return v.intento > 1 ? { titulo: 'Reintentando…', detalle: 'Es el mismo cobro: no se cobra dos veces.' } : { titulo: 'Mandando a la terminal…', detalle: v.trabajo ? mxn(v.trabajo.monto) : undefined }
    case 'recibido':
      return { titulo: 'Acerca la tarjeta', detalle: `${TERMINAL} tiene el monto. Acerca, inserta o desliza.` }
    case 'encurso':
      return { titulo: 'Autorizando con el banco…', detalle: 'No retires la tarjeta.' }
    case 'listo':
      return { titulo: 'Pago aprobado', tono: 'bien' }
    case 'fallo':
      return v.fallo === 'rechazada'
        ? { titulo: 'Tarjeta rechazada', detalle: 'El banco no la autorizó y no se cobró nada. Prueba con otra tarjeta u otra forma de pago.', tono: 'alerta' }
        : v.fallo === 'sinConexion' && v.duda
          ? { titulo: 'Sin conexión: no se sabe si cobró', detalle: 'El intento de antes pudo pasar. Cuando vuelva la red, reintenta: es el mismo cobro, no se cobra dos veces.', tono: 'alerta' }
        : v.fallo === 'sinConexion'
          ? { titulo: 'Sin conexión: no se cobró', detalle: 'La terminal necesita red. Cobra en efectivo o reintenta cuando vuelva.', tono: 'alerta' }
          : { titulo: 'La terminal no contesta', detalle: 'No se sabe si cobró. Reintentar manda el mismo cobro: no se cobra dos veces.', tono: 'alerta' }
  }
}
