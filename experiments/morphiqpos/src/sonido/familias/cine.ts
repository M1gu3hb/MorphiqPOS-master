import type { SonidosDeFamilia } from '../mapa'

// LA FAMILIA «CINE»: los sonidos de sistema de Android (AOSP, frameworks/base/data/sounds: los efectos de
// `effects/` y las notificaciones de `notifications/material/`). Lo que se toca cien veces es mínimo (las teclas
// y el tic del sistema: redondos, de 40 a 170 ms), y los momentos grandes son frases de dos a seis notas con
// sala y cola; las de cobrar y abrir o cerrar la caja van un tono abajo de como vienen, para que pesen más. La
// tecla de borrar (un do central casi puro) va subida: tal como viene, la bocina de un teléfono casi no la da.
//
// El vocabulario:
//   · teclas y tics para tocar, elegir y contar; Lock y Unlock (dos toques que suben o bajan) para encender y apagar;
//   · mandar a cocina y que llegue son las dos frases de «transferir» de Android: una se va, la otra vuelve;
//   · cada hito tiene su frase: Elara (una ola) al entrar, Titan cuando entra una comanda, Io cuando sale, Carme
//     (un timbre de dos notas) cuando está lista, Tethys al cobrar, Ariel al abrir la caja y Salacia al cerrarla.

export const CINE: SonidosDeFamilia = {
  toque: { receta: 'aospTick', afinado: { variation: 0.1 }, otros: ['aospTick', 'aospKey', 'aospTrusted'] },
  abrir: { receta: 'aospReturn', afinado: { volume: -3 }, otros: ['aospReturn', 'aospTrusted', 'aospTick'] },
  cerrar: { receta: 'aospDelete', afinado: { pitch: 2, volume: -4 }, otros: ['aospDelete', 'aospTick', 'aospUnlock'] },
  opcion: { receta: 'aospTrusted', afinado: { variation: 0.05 }, otros: ['aospTrusted', 'aospKey', 'aospSpace'] },
  pantalla: { receta: 'aospUndock', afinado: { volume: -4 }, otros: ['aospUndock', 'aospSpace', 'aospTrusted'] },
  tecla: { receta: 'aospKey', afinado: { variation: 0.08 }, otros: ['aospKey', 'aospTick', 'aospSpace'] },
  borrar: { receta: 'aospDelete', afinado: { pitch: 7 }, otros: ['aospDelete', 'aospKey', 'aospInvalid'] },
  encender: { receta: 'aospLock', otros: ['aospLock', 'aospTrusted', 'aospInCall'] },
  apagar: { receta: 'aospUnlock', otros: ['aospUnlock', 'aospDelete', 'aospUndock'] },
  cantidad: { receta: 'aospKey', afinado: { pitch: 5, volume: -1, variation: 0.06 }, otros: ['aospKey', 'aospTick', 'aospReturn'] },
  paso: { receta: 'aospTick', afinado: { pitch: 7, volume: -2, variation: 0.1 }, otros: ['aospTick', 'aospKey'] },
  claro: { receta: 'aospRhea', afinado: { volume: -4 }, otros: ['aospRhea', 'aospLock', 'aospWireless'] },
  oscuro: { receta: 'aospCeres', afinado: { pitch: 3, volume: -5 }, otros: ['aospCeres', 'aospUnlock', 'aospDock'] },

  // La entrada: cada dígito es el mismo tono, un paso más arriba (lo pide la pantalla); entrar es la ola de Elara.
  pin: { receta: 'aospInCall', afinado: { volume: -3 }, otros: ['aospInCall', 'aospKey', 'aospTrusted'] },
  pinMal: { receta: 'aospNfcFailure', otros: ['aospNfcFailure', 'aospInvalid', 'aospUnlock'] },
  entrar: { receta: 'aospElara', afinado: { pitch: 5, volume: 2, space: 0.4 }, otros: ['aospElara', 'aospAriel', 'aospWireless', 'aospIo'] },
  salir: { receta: 'aospCeres', afinado: { volume: -2 }, otros: ['aospCeres', 'aospUnlock', 'aospSalacia'] },
  autorizado: { receta: 'aospLock', afinado: { pitch: 5 }, otros: ['aospLock', 'aospInCall', 'aospIapetus'] },

  agregar: { receta: 'aospSpace', afinado: { volume: 1, variation: 0.06 }, otros: ['aospSpace', 'aospKey', 'aospTrusted', 'aospDock'] },
  quitar: { receta: 'aospDelete', afinado: { pitch: 5, volume: 1 }, otros: ['aospDelete', 'aospUnlock', 'aospUndock'] },
  enviar: { receta: 'aospTransferOut', otros: ['aospTransferOut', 'aospWireless', 'aospUndock'] },
  llego: { receta: 'aospTransferDone', afinado: { volume: -3 }, otros: ['aospTransferDone', 'aospTrusted', 'aospInCall'] },
  listaServir: { receta: 'aospCarme', otros: ['aospCarme', 'aospIapetus', 'aospEuropa', 'aospRhea'] },
  cancelado: { receta: 'aospUnlock', afinado: { pitch: -5 }, otros: ['aospUnlock', 'aospUndock', 'aospInvalid'] },

  abrirMesa: { receta: 'aospWireless', otros: ['aospWireless', 'aospLock', 'aospInCall'] },
  unir: { receta: 'aospNfcInitiated', afinado: { volume: -2 }, otros: ['aospNfcInitiated', 'aospLock', 'aospDock'] },
  separar: { receta: 'aospUndock', otros: ['aospUndock', 'aospUnlock', 'aospDelete'] },
  servida: { receta: 'aospSpace', afinado: { pitch: -5 }, otros: ['aospSpace', 'aospDock', 'aospTrusted'] },
  cuentaLlevada: { receta: 'aospTrusted', afinado: { pitch: -5 }, otros: ['aospTrusted', 'aospSpace', 'aospInCall'] },
  atendida: { receta: 'aospInCall', afinado: { pitch: 3, volume: -4 }, otros: ['aospInCall', 'aospTrusted', 'aospLock'] },
  limpia: { receta: 'aospTrusted', afinado: { pitch: 7 }, otros: ['aospTrusted', 'aospReturn', 'aospRhea'] },
  fueraDeServicio: { receta: 'aospUndock', afinado: { pitch: -7, volume: -1 }, otros: ['aospUndock', 'aospUnlock', 'aospDock'] },
  enServicio: { receta: 'aospLock', afinado: { pitch: -5 }, otros: ['aospLock', 'aospWireless', 'aospInCall'] },
  entraTurno: { receta: 'aospIapetus', afinado: { volume: -3 }, otros: ['aospIapetus', 'aospInCall', 'aospEuropa'] },
  reserva: { receta: 'aospInCall', afinado: { pitch: -5, volume: -1 }, otros: ['aospInCall', 'aospTrusted', 'aospLock'] },
  mudanza: { receta: 'aospWireless', afinado: { pitch: 5, volume: -3 }, otros: ['aospWireless', 'aospTransferOut', 'aospUndock'] },

  comandaNueva: { receta: 'aospTitan', otros: ['aospTitan', 'aospEuropa', 'aospIo', 'aospCarme'] },
  empezar: { receta: 'aospSpace', afinado: { pitch: -5 }, otros: ['aospSpace', 'aospLock', 'aospDock'] },
  tachar: { receta: 'aospKey', afinado: { pitch: 5, variation: 0.08 }, otros: ['aospKey', 'aospTick', 'aospTrusted'] },
  comandaLista: { receta: 'aospIo', otros: ['aospIo', 'aospIapetus', 'aospTethys', 'aospCarme'] },
  agotado: { receta: 'aospInvalid', afinado: { pitch: 7, volume: -2 }, otros: ['aospInvalid', 'aospUnlock', 'aospNfcFailure'] },

  cobro: { receta: 'aospTethys', afinado: { pitch: -2, space: 0.4 }, otros: ['aospTethys', 'aospAriel', 'aospIo', 'aospSalacia'] },
  ticket: { receta: 'aospSpace', afinado: { pitch: 5, volume: -2 }, otros: ['aospSpace', 'aospTrusted', 'aospKey'] },
  enviado: { receta: 'aospInCall', afinado: { pitch: 7, volume: -4 }, otros: ['aospInCall', 'aospTrusted', 'aospTransferDone'] },
  descuento: { receta: 'aospKey', afinado: { pitch: -5 }, otros: ['aospKey', 'aospTrusted', 'aospSpace'] },

  turnoAbierto: { receta: 'aospAriel', afinado: { pitch: -2, space: 0.3 }, otros: ['aospAriel', 'aospElara', 'aospWireless'] },
  movimiento: { receta: 'aospLock', afinado: { pitch: 5, volume: -3 }, otros: ['aospLock', 'aospSpace', 'aospTrusted'] },
  pasoCierre: { receta: 'aospKey', afinado: { volume: 1, variation: 0.06 }, otros: ['aospKey', 'aospTrusted', 'aospTick'] },
  turnoCerrado: { receta: 'aospSalacia', afinado: { pitch: -2, space: 0.4 }, otros: ['aospSalacia', 'aospCeres', 'aospAriel'] },

  llamada: { receta: 'aospEuropa', otros: ['aospEuropa', 'aospTitan', 'aospCarme'] },
  atencion: { receta: 'aospCarme', afinado: { pitch: -7, volume: -3 }, otros: ['aospCarme', 'aospInCall', 'aospIapetus'] },
  guardado: { receta: 'aospLock', afinado: { pitch: 7, volume: -2 }, otros: ['aospLock', 'aospTrusted', 'aospWireless'] },
  deshacer: { receta: 'aospUnlock', afinado: { pitch: 5, volume: -2 }, otros: ['aospUnlock', 'aospUndock', 'aospDelete'] },
  error: { receta: 'aospNfcFailure', afinado: { pitch: -3 }, otros: ['aospNfcFailure', 'aospInvalid', 'aospCeres'] },
}
