import type { Receta } from '../biblioteca'
import type { SonidosDeFamilia } from '../mapa'

// LA FAMILIA «SOUND LAB»: la de las rondas 3 y 4, sintetizada por el motor de React Bits · Sound Lab. Un momento,
// una receta de Sound Lab, afinada sólo con las perillas del propio motor (`Tune`: volumen, tono, variación).
//
// Lo que más se toca va más quedito y con un poco de variación, para que cien toques no suenen a máquina; lo
// que pasa pocas veces por turno (un cobro, una comanda que entra, cerrar el turno) se queda como viene.
// Es la única familia con teclado propio a elegir: Nib, Keycap, Thock o Chiclet (panel → Sonido).

export const TECLADOS = ['nib', 'keycap', 'thock', 'chiclet'] as const satisfies readonly Receta[]

export const SOUND_LAB: SonidosDeFamilia = {
  toque: { receta: 'felt', afinado: { variation: 0.12 }, otros: ['felt', 'pebble', 'puff', 'plush', 'tink'] },
  abrir: { receta: 'popover', afinado: { volume: -1 }, otros: ['popover', 'unfold', 'breeze'] },
  cerrar: { receta: 'fold', afinado: { volume: -4 }, otros: ['fold', 'flick', 'sweep', 'puff'] },
  opcion: { receta: 'notch', afinado: { variation: 0.1 }, otros: ['notch', 'tab', 'marble', 'pluck'] },
  pantalla: { receta: 'glide', afinado: { volume: -1 }, otros: ['glide', 'tab', 'advance', 'leaf'] },
  // El teclado suena con lo que se elija en «Teclado»; borrar, con la misma tecla, tres semitonos abajo.
  tecla: { receta: 'nib', afinado: { variation: 0.15 }, otros: TECLADOS, delTeclado: true },
  borrar: { receta: 'nib', afinado: { pitch: -3, variation: 0.1 }, otros: TECLADOS, delTeclado: true },
  encender: { receta: 'clasp', otros: ['clasp', 'rocker', 'check'] },
  apagar: { receta: 'unclasp', otros: ['unclasp', 'rocker', 'puff'] },
  cantidad: { receta: 'bead', afinado: { volume: -2, variation: 0.1 }, otros: ['bead', 'level', 'pluck', 'marble'] },
  paso: { receta: 'level', afinado: { variation: 0.08 }, otros: ['level', 'notch', 'tink'] },
  claro: { receta: 'daylight', afinado: { volume: -2 }, otros: ['daylight', 'dawn'] },
  oscuro: { receta: 'nightfall', afinado: { volume: -2 }, otros: ['nightfall', 'dusk'] },

  // La entrada: cada dígito es la tecla elegida (y sube de tono con cada uno, lo pide la pantalla); entrar es llegar.
  pin: { receta: 'nib', otros: TECLADOS, delTeclado: true },
  pinMal: { receta: 'shake', otros: ['shake', 'shrug', 'nudge'] },
  entrar: { receta: 'bloom', otros: ['bloom', 'arrive', 'halo', 'dawn'] },
  salir: { receta: 'dusk', afinado: { volume: -2 }, otros: ['dusk', 'nightfall', 'seal', 'fold'] },
  autorizado: { receta: 'clasp', otros: ['clasp', 'check', 'arrive'] },

  agregar: { receta: 'pebble', afinado: { variation: 0.1 }, otros: ['pebble', 'bead', 'pluck', 'plush'] },
  quitar: { receta: 'flick', otros: ['flick', 'fold', 'undo', 'sweep'] },
  enviar: { receta: 'dispatch', otros: ['dispatch', 'advance', 'breeze'] },
  // La vuelta: que llegó se dice quedito (pasa en cada envío); que está lista, con la lámpara del pase.
  llego: { receta: 'check', afinado: { volume: -1 }, otros: ['check', 'place', 'boop', 'tink'] },
  listaServir: { receta: 'lantern', otros: ['lantern', 'chime', 'tine', 'bloom'] },
  cancelado: { receta: 'retreat', otros: ['retreat', 'undo', 'fold'] },

  abrirMesa: { receta: 'plush', otros: ['plush', 'pebble', 'halo', 'arrive'] },
  unir: { receta: 'snap', otros: ['snap', 'clasp', 'place'] },
  separar: { receta: 'release', otros: ['release', 'unclasp', 'rebound'] },
  servida: { receta: 'place', otros: ['place', 'settle', 'plush'] },
  cuentaLlevada: { receta: 'leaf', otros: ['leaf', 'place', 'receipt'] },
  atendida: { receta: 'boop', otros: ['boop', 'check', 'settle'] },
  limpia: { receta: 'dew', otros: ['dew', 'settle', 'glimmer'] },
  fueraDeServicio: { receta: 'hold', otros: ['hold', 'dusk', 'unclasp'] },
  enServicio: { receta: 'roll', otros: ['roll', 'dawn', 'clasp'] },
  entraTurno: { receta: 'arrive', afinado: { volume: -2 }, otros: ['arrive', 'tine', 'chime'] },
  reserva: { receta: 'pluck', otros: ['pluck', 'place', 'leaf', 'plush'] },
  mudanza: { receta: 'glide', otros: ['glide', 'advance', 'release'] },

  comandaNueva: { receta: 'ping', otros: ['ping', 'chime', 'tine', 'lantern'] },
  empezar: { receta: 'rocker', otros: ['rocker', 'place', 'clasp', 'mark'] },
  tachar: { receta: 'mark', afinado: { variation: 0.1 }, otros: ['mark', 'check', 'notch', 'pluck'] },
  comandaLista: { receta: 'settle', otros: ['settle', 'check', 'bloom', 'ping'] },
  agotado: { receta: 'hold', otros: ['hold', 'nudge', 'unclasp'] },

  cobro: { receta: 'halo', otros: ['halo', 'bloom', 'settle', 'coin'] },
  ticket: { receta: 'leaf', otros: ['leaf', 'receipt', 'stack'] },
  enviado: { receta: 'receipt', otros: ['receipt', 'dispatch'] },
  descuento: { receta: 'mark', otros: ['mark', 'notch', 'leaf'] },

  turnoAbierto: { receta: 'dawn', otros: ['dawn', 'arrive', 'bloom'] },
  movimiento: { receta: 'coin', afinado: { volume: -2 }, otros: ['coin', 'place', 'stack'] },
  pasoCierre: { receta: 'mark', afinado: { volume: -2 }, otros: ['mark', 'check', 'notch'] },
  turnoCerrado: { receta: 'seal', otros: ['seal', 'settle', 'bloom', 'dusk'] },

  llamada: { receta: 'callout', afinado: { volume: -2 }, otros: ['callout', 'signal', 'nudge', 'chime'] },
  atencion: { receta: 'nudge', otros: ['nudge', 'hint', 'tine'] },
  guardado: { receta: 'check', otros: ['check', 'clasp', 'tine'] },
  deshacer: { receta: 'undo', otros: ['undo', 'retreat', 'rebound'] },
  error: { receta: 'shrug', otros: ['shrug', 'shake', 'nudge'] },
}
