import type { SonidosDeFamilia } from '../mapa'

// LA FAMILIA «SEDA»: el piano de SND (SND02 piano, snd.dev). Suave, redonda y grave, con la cola corta: nada de
// ruido ni de brillo (casi nada por encima de 4 kHz). Todo el kit está en do mayor, así que el turno entero se
// oye como un solo instrumento y se puede subir o bajar un sonido sin que desentone.
//
// El vocabulario, para que se entienda sin mirar:
//   · un toque apagado (Tap, Type) para lo que se toca cien veces: más agudo al abrir, más grave al cerrar o quitar;
//   · dos notas que suben (Toggle on, Transition up) para lo que empieza, y las mismas bajando para lo que termina;
//   · la ida y vuelta de la cocina es una frase: «si» al mandar (queda en el aire), «do» al llegar (resuelve) y el
//     «do» agudo que se repite cuando está lista o cuando entra una comanda;
//   · el acorde (Celebration) es de lo que se celebra: sale una comanda, se cobra, se cierra el turno. Cada vez
//     más largo.
// Los tonos se repiten a propósito (0, +3, +5, −4…): cada tono distinto de un sonido se prepara aparte, y el toque
// y la tecla traen cinco tomas cada uno (el motor guarda 96 preparados; esta familia usa unos 70). Las notas no
// bajan de do central: lo que queda bajo 250 Hz casi no sale por la bocina de un teléfono.

export const SEDA: SonidosDeFamilia = {
  toque: { receta: 'sndTap', afinado: { variation: 0.1 }, otros: ['sndTap', 'sndType', 'sndSelect'] },
  abrir: { receta: 'sndTap', afinado: { pitch: 5, volume: -2, variation: 0.08 }, otros: ['sndTap', 'sndSelect', 'sndSwipe'] },
  cerrar: { receta: 'sndTap', afinado: { pitch: -4, volume: -3, variation: 0.08 }, otros: ['sndTap', 'sndSelect', 'sndSwipe'] },
  opcion: { receta: 'sndSelect', afinado: { variation: 0.06 }, otros: ['sndSelect', 'sndType', 'sndTap'] },
  pantalla: { receta: 'sndSelect', afinado: { pitch: -7, volume: -2 }, otros: ['sndSelect', 'sndSwipe', 'sndUp', 'sndTap'] },
  tecla: { receta: 'sndType', afinado: { variation: 0.06 }, otros: ['sndType', 'sndTap', 'sndSelect'] },
  borrar: { receta: 'sndType', afinado: { pitch: -3, variation: 0.06 }, otros: ['sndType', 'sndTap', 'sndOff'] },
  encender: { receta: 'sndOn', otros: ['sndOn', 'sndSelect', 'sndButton'] },
  apagar: { receta: 'sndOff', otros: ['sndOff', 'sndSelect', 'sndTap'] },
  cantidad: { receta: 'sndType', afinado: { pitch: 4, volume: -2, variation: 0.08 }, otros: ['sndType', 'sndTap', 'sndSelect'] },
  paso: { receta: 'sndType', afinado: { pitch: 4, volume: -3, variation: 0.1 }, otros: ['sndType', 'sndTap'] },
  claro: { receta: 'sndUp', afinado: { pitch: 5, volume: -3 }, otros: ['sndUp', 'sndOn', 'sndButton'] },
  oscuro: { receta: 'sndDown', afinado: { pitch: 5, volume: -3 }, otros: ['sndDown', 'sndOff', 'sndTap'] },

  // La entrada: cada dígito es la misma nota, un paso más arriba (do, re, mi, sol; lo pide la pantalla), y entrar
  // es la quinta que sube y se queda.
  pin: { receta: 'sndButton', afinado: { volume: -4 }, otros: ['sndButton', 'sndType', 'sndTap'] },
  pinMal: { receta: 'sndDisabled', otros: ['sndDisabled', 'sndCaution', 'sndOff'] },
  entrar: { receta: 'sndUp', afinado: { volume: 1, space: 0.4 }, otros: ['sndUp', 'sndOn', 'sndCelebration'] },
  salir: { receta: 'sndDown', afinado: { volume: -2 }, otros: ['sndDown', 'sndOff', 'sndTap'] },
  autorizado: { receta: 'sndButton', afinado: { pitch: -5 }, otros: ['sndButton', 'sndOn', 'sndSelect'] },

  agregar: { receta: 'sndTap', afinado: { pitch: 3, volume: 2, variation: 0.08 }, otros: ['sndTap', 'sndType', 'sndSelect', 'sndButton'] },
  quitar: { receta: 'sndTap', afinado: { pitch: -4, variation: 0.06 }, otros: ['sndTap', 'sndOff', 'sndDisabled'] },
  enviar: { receta: 'sndProgress', otros: ['sndProgress', 'sndUp', 'sndOn', 'sndSwipe'] },
  llego: { receta: 'sndButton', afinado: { volume: -3 }, otros: ['sndButton', 'sndSelect', 'sndTap'] },
  listaServir: { receta: 'sndNotification', afinado: { pitch: -5 }, otros: ['sndNotification', 'sndOn', 'sndButton', 'sndRingtone'] },
  cancelado: { receta: 'sndDown', afinado: { length: 0.6, volume: -2 }, otros: ['sndDown', 'sndOff', 'sndDisabled'] },

  abrirMesa: { receta: 'sndOn', afinado: { pitch: 5 }, otros: ['sndOn', 'sndUp', 'sndButton', 'sndTap'] },
  unir: { receta: 'sndSelect', afinado: { pitch: -2, volume: 2 }, otros: ['sndSelect', 'sndOn', 'sndButton'] },
  separar: { receta: 'sndOff', afinado: { pitch: 5 }, otros: ['sndOff', 'sndDown', 'sndSelect'] },
  servida: { receta: 'sndTap', afinado: { volume: 2, variation: 0.06 }, otros: ['sndTap', 'sndSelect', 'sndButton'] },
  cuentaLlevada: { receta: 'sndSelect', afinado: { pitch: -7 }, otros: ['sndSelect', 'sndSwipe', 'sndTap'] },
  atendida: { receta: 'sndButton', afinado: { pitch: -5, volume: -3 }, otros: ['sndButton', 'sndSelect', 'sndTap'] },
  limpia: { receta: 'sndSelect', afinado: { pitch: 5, volume: -1 }, otros: ['sndSelect', 'sndOn', 'sndButton'] },
  fueraDeServicio: { receta: 'sndOff', afinado: { pitch: 2, volume: -1 }, otros: ['sndOff', 'sndDown', 'sndDisabled'] },
  enServicio: { receta: 'sndOn', afinado: { pitch: 2 }, otros: ['sndOn', 'sndUp', 'sndButton'] },
  entraTurno: { receta: 'sndOn', afinado: { pitch: 12, volume: -2 }, otros: ['sndOn', 'sndUp', 'sndButton'] },
  reserva: { receta: 'sndButton', afinado: { pitch: -8, volume: -2 }, otros: ['sndButton', 'sndSelect', 'sndOn'] },
  mudanza: { receta: 'sndUp', afinado: { length: 0.45, volume: -3 }, otros: ['sndUp', 'sndOn', 'sndSwipe'] },

  comandaNueva: { receta: 'sndNotification', otros: ['sndNotification', 'sndRingtone', 'sndButton'] },
  empezar: { receta: 'sndTap', afinado: { pitch: -4, volume: 2 }, otros: ['sndTap', 'sndOn', 'sndType'] },
  tachar: { receta: 'sndType', afinado: { pitch: 4, variation: 0.1 }, otros: ['sndType', 'sndTap', 'sndSelect'] },
  comandaLista: { receta: 'sndCelebration', afinado: { length: 0.3, volume: -2 }, otros: ['sndCelebration', 'sndUp', 'sndButton', 'sndNotification'] },
  agotado: { receta: 'sndDisabled', afinado: { pitch: 3, volume: -3 }, otros: ['sndDisabled', 'sndCaution', 'sndOff'] },

  cobro: { receta: 'sndCelebration', afinado: { length: 0.55 }, otros: ['sndCelebration', 'sndUp', 'sndButton', 'sndOn'] },
  ticket: { receta: 'sndSelect', afinado: { pitch: 5, volume: -1 }, otros: ['sndSelect', 'sndSwipe', 'sndType'] },
  enviado: { receta: 'sndButton', afinado: { pitch: 4, volume: -4 }, otros: ['sndButton', 'sndSelect', 'sndProgress'] },
  descuento: { receta: 'sndType', afinado: { pitch: -3, volume: 1 }, otros: ['sndType', 'sndSelect', 'sndTap'] },

  turnoAbierto: { receta: 'sndUp', afinado: { pitch: -5, space: 0.5 }, otros: ['sndUp', 'sndOn', 'sndCelebration'] },
  movimiento: { receta: 'sndSelect', afinado: { pitch: -2 }, otros: ['sndSelect', 'sndButton', 'sndTap'] },
  pasoCierre: { receta: 'sndType', afinado: { volume: 1, variation: 0.06 }, otros: ['sndType', 'sndTap', 'sndSelect'] },
  turnoCerrado: { receta: 'sndCelebration', afinado: { length: 0.85, space: 0.3 }, otros: ['sndCelebration', 'sndDown', 'sndOff'] },

  llamada: { receta: 'sndRingtone', otros: ['sndRingtone', 'sndNotification', 'sndCaution'] },
  atencion: { receta: 'sndCaution', afinado: { volume: -2 }, otros: ['sndCaution', 'sndNotification', 'sndSelect'] },
  guardado: { receta: 'sndOn', afinado: { pitch: 3, volume: -3 }, otros: ['sndOn', 'sndSelect', 'sndButton'] },
  deshacer: { receta: 'sndOff', afinado: { pitch: 7, volume: -2 }, otros: ['sndOff', 'sndDown', 'sndSwipe'] },
  error: { receta: 'sndCaution', afinado: { pitch: -4 }, otros: ['sndCaution', 'sndDisabled', 'sndDown'] },
}
