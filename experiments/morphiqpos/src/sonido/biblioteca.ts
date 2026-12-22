import { direccion, muestra, type Muestra } from './muestras'
import type { Recipe } from './sound-lab/react-bits-sound'

// LA BIBLIOTECA: todos los sonidos que MorphiqPOS puede tocar, de tres bibliotecas ajenas. Ninguno se creó aquí.
//   · SND · «SND02 piano» (snd.dev): archivos de piano, en assets/sonidos/seda/. Licencia en LICENCIA-SND.md.
//   · Android · sonidos de sistema de AOSP: archivos, en assets/sonidos/cine/. Licencia en LICENCIA-AOSP.md.
//   · React Bits · Sound Lab: recetas copiadas tal cual del registro en `sound-lab/`. Licencia en LICENCIA-SOUND-LAB.md.
// Se cargan sólo cuando hacen falta. El nombre es el de su biblioteca; la nota, lo que se oye, para elegir en el
// panel sin tener que oírlos todos. Las muestras dicen además cómo se afinan (muestras.ts): sonoridad, ataque,
// cola, filtro y sala. Qué suena en cada momento lo deciden las familias (familias/*.ts).

type Entrada = { nombre: string; nota: string; carga: () => Promise<{ default: Recipe }> }

/** Las direcciones de todos los archivos de sonido: site/pwa.ts los manda guardar para que suenen sin internet. */
export const ARCHIVOS_DE_SONIDO: string[] = []

const archivo = (m: Muestra) => {
  ARCHIVOS_DE_SONIDO.push(...m.archivos.map(direccion))
  return () => muestra(m).then((r) => ({ default: r }))
}
const varios = (base: string, n: number) => Array.from({ length: n }, (_, i) => `${base}-${i + 1}`)

export const BIBLIOTECA = {
  // ── SND02 piano (SND, snd.dev). Todo el kit está en do mayor: por eso se puede subir y bajar sin desentonar. ──
  sndTap: { nombre: 'Tap', nota: 'Un toque de piano apagado, grave y redondo. Cinco tomas.', carga: archivo({ archivos: varios('seda/tap', 5), sonoridad: -21, ataque: 3, sala: [0.05, 0.25] }) },
  sndType: { nombre: 'Type', nota: 'Una tecla de piano apagada, un poco más clara. Cinco tomas.', carga: archivo({ archivos: varios('seda/type', 5), sonoridad: -21, ataque: 3, sala: [0.05, 0.22] }) },
  sndSelect: { nombre: 'Select', nota: 'Dos notas de piano casi juntas, cortas.', carga: archivo({ archivos: ['seda/select'], sonoridad: -21, ataque: 2, sala: [0.06, 0.25] }) },
  sndButton: { nombre: 'Button', nota: 'Una nota de piano clara (do), sola.', carga: archivo({ archivos: ['seda/button'], sonoridad: -19.5, corte: [0.32, 0.2], sala: [0.08, 0.35] }) },
  sndOn: { nombre: 'Toggle on', nota: 'Dos notas de piano que suben (do, sol).', carga: archivo({ archivos: ['seda/toggle-on'], sonoridad: -20, sala: [0.07, 0.3] }) },
  sndOff: { nombre: 'Toggle off', nota: 'Las mismas dos notas, bajando (sol, do).', carga: archivo({ archivos: ['seda/toggle-off'], sonoridad: -20, sala: [0.07, 0.3] }) },
  sndUp: { nombre: 'Transition up', nota: 'Una quinta de piano que sube y se queda sonando.', carga: archivo({ archivos: ['seda/transition-up'], sonoridad: -19, corte: [0.6, 0.15], sala: [0.12, 0.6] }) },
  sndDown: { nombre: 'Transition down', nota: 'La misma quinta, bajando y asentándose.', carga: archivo({ archivos: ['seda/transition-down'], sonoridad: -19, corte: [0.58, 0.14], sala: [0.12, 0.6] }) },
  sndCaution: { nombre: 'Caution', nota: 'Una nota de piano tensa, que avisa.', carga: archivo({ archivos: ['seda/caution'], sonoridad: -19, sala: [0.08, 0.35] }) },
  sndDisabled: { nombre: 'Disabled', nota: 'Dos notas pegadas y graves, cortas: así no.', carga: archivo({ archivos: ['seda/disabled'], sonoridad: -19.5, sala: [0.06, 0.3] }) },
  sndNotification: { nombre: 'Notification', nota: 'Una nota aguda de piano que se repite, con cola.', carga: archivo({ archivos: ['seda/notification'], sonoridad: -17.5, corte: [0.85, 0.35], suaviza: 6500, sala: [0.12, 0.5] }) },
  sndCelebration: { nombre: 'Celebration', nota: 'Un acorde de do mayor que crece y deja destellos arriba.', carga: archivo({ archivos: ['seda/celebration'], sonoridad: -17, corte: [2.2, 0.4], sala: [0.14, 0.6] }) },
  sndProgress: { nombre: 'Progress', nota: 'Una nota de piano sostenida (si), que queda en el aire.', carga: archivo({ archivos: ['seda/progress'], sonoridad: -19.5, corte: [0.45, 0.5], sala: [0.1, 0.5] }) },
  sndRingtone: { nombre: 'Ringtone', nota: 'Una frase de piano que sube: llaman.', carga: archivo({ archivos: ['seda/ringtone'], sonoridad: -17.5, corte: [1.5, 0.15], sala: [0.1, 0.5] }) },
  sndSwipe: { nombre: 'Swipe', nota: 'Un roce de aire, filtrado para que no raspe. Tres tomas.', carga: archivo({ archivos: varios('seda/swipe', 3), sonoridad: -23, ataque: 8, suaviza: 3000, sala: [0.05, 0.2] }) },

  // ── Android, sonidos de sistema de AOSP (frameworks/base/data/sounds). Con el nombre que traen. ──
  aospTick: { nombre: 'Effect Tick', nota: 'Un tic grave, mínimo.', carga: archivo({ archivos: ['cine/tick'], sonoridad: -22 }) },
  aospKey: { nombre: 'Keypress Standard', nota: 'Una tecla redonda y muy corta.', carga: archivo({ archivos: ['cine/keypress-standard'], sonoridad: -21.5 }) },
  aospDelete: { nombre: 'Keypress Delete', nota: 'La misma tecla, más grave: borrar.', carga: archivo({ archivos: ['cine/keypress-delete'], sonoridad: -21 }) },
  aospSpace: { nombre: 'Keypress Spacebar', nota: 'Un pop redondo que baja un poco.', carga: archivo({ archivos: ['cine/keypress-spacebar'], sonoridad: -20, sala: [0.05, 0.25] }) },
  aospReturn: { nombre: 'Keypress Return', nota: 'Un punto agudo y suave, diminuto.', carga: archivo({ archivos: ['cine/keypress-return'], sonoridad: -22 }) },
  aospInvalid: { nombre: 'Keypress Invalid', nota: 'Un golpe sordo y grave: no entra.', carga: archivo({ archivos: ['cine/keypress-invalid'], sonoridad: -19.5 }) },
  aospTrusted: { nombre: 'Trusted', nota: 'Una gota corta y afinada.', carga: archivo({ archivos: ['cine/trusted'], sonoridad: -21, sala: [0.05, 0.25] }) },
  aospLock: { nombre: 'Lock', nota: 'Dos toques suaves que suben.', carga: archivo({ archivos: ['cine/lock'], sonoridad: -20, sala: [0.06, 0.3] }) },
  aospUnlock: { nombre: 'Unlock', nota: 'Los dos toques, bajando.', carga: archivo({ archivos: ['cine/unlock'], sonoridad: -20, sala: [0.06, 0.3] }) },
  aospInCall: { nombre: 'In-Call Notification', nota: 'Un tono suave y redondo, solo.', carga: archivo({ archivos: ['cine/in-call'], sonoridad: -20, sala: [0.1, 0.45] }) },
  aospUndock: { nombre: 'Undock', nota: 'Algo que se suelta: de agudo a medio.', carga: archivo({ archivos: ['cine/undock'], sonoridad: -21, suaviza: 5000, sala: [0.06, 0.3] }) },
  aospDock: { nombre: 'Dock', nota: 'Un golpe muy grave: se asienta. En un teléfono casi no se oye.', carga: archivo({ archivos: ['cine/dock'], sonoridad: -19 }) },
  aospWireless: { nombre: 'Wireless Charging', nota: 'Dos notas que suben y arrancan algo.', carga: archivo({ archivos: ['cine/wireless-charging'], sonoridad: -19, sala: [0.14, 0.7] }) },
  aospNfcInitiated: { nombre: 'NFC Initiated', nota: 'Una frase corta de dos cosas que se encuentran.', carga: archivo({ archivos: ['cine/nfc-initiated'], sonoridad: -19, sala: [0.12, 0.6] }) },
  aospNfcFailure: { nombre: 'NFC Failure', nota: 'Una frase que cae: no se pudo.', carga: archivo({ archivos: ['cine/nfc-failure'], sonoridad: -18.5, sala: [0.1, 0.5] }) },
  aospTransferOut: { nombre: 'NFC Transfer Initiated', nota: 'Una frase que se va, con cuerpo grave.', carga: archivo({ archivos: ['cine/nfc-transfer-initiated'], sonoridad: -19, sala: [0.14, 0.7] }) },
  aospTransferDone: { nombre: 'NFC Transfer Complete', nota: 'La frase que vuelve y se asienta: llegó.', carga: archivo({ archivos: ['cine/nfc-transfer-complete'], sonoridad: -20, sala: [0.14, 0.7] }) },
  aospAriel: { nombre: 'Ariel', nota: 'Dos notas limpias que suben, con la cola más larga.', carga: archivo({ archivos: ['cine/ariel'], sonoridad: -17.5, sala: [0.18, 0.9] }) },
  aospCarme: { nombre: 'Carme', nota: 'Dos notas agudas que suben, cortas: un timbre de pase.', carga: archivo({ archivos: ['cine/carme'], sonoridad: -18, suaviza: 7000, sala: [0.16, 0.9] }) },
  aospCeres: { nombre: 'Ceres', nota: 'Un acorde grave y cálido que se queda.', carga: archivo({ archivos: ['cine/ceres'], sonoridad: -18, sala: [0.16, 0.8] }) },
  aospElara: { nombre: 'Elara', nota: 'Una ola que crece despacio y se abre.', carga: archivo({ archivos: ['cine/elara'], sonoridad: -17.5, sala: [0.2, 0.9] }) },
  aospEuropa: { nombre: 'Europa', nota: 'Una llamada en dos tiempos.', carga: archivo({ archivos: ['cine/europa'], sonoridad: -17.5, sala: [0.16, 0.9] }) },
  aospIapetus: { nombre: 'Iapetus', nota: 'Dos notas que resuelven, breves.', carga: archivo({ archivos: ['cine/iapetus'], sonoridad: -18.5, sala: [0.14, 0.8] }) },
  aospIo: { nombre: 'Io', nota: 'Un arpegio que sube paso a paso.', carga: archivo({ archivos: ['cine/io'], sonoridad: -17.5, sala: [0.16, 0.8] }) },
  aospRhea: { nombre: 'Rhea', nota: 'Un brillo suave que sube despacio.', carga: archivo({ archivos: ['cine/rhea'], sonoridad: -19, suaviza: 7000, sala: [0.16, 0.9] }) },
  aospSalacia: { nombre: 'Salacia', nota: 'Un arpegio que sube y se asienta en una nota larga.', carga: archivo({ archivos: ['cine/salacia'], sonoridad: -17, sala: [0.22, 1.1] }) },
  aospTethys: { nombre: 'Tethys', nota: 'Un arpegio brillante que sube y queda sonando.', carga: archivo({ archivos: ['cine/tethys'], sonoridad: -17, sala: [0.2, 0.9] }) },
  aospTitan: { nombre: 'Titan', nota: 'Un destello agudo y un acorde: algo entra.', carga: archivo({ archivos: ['cine/titan'], sonoridad: -17, suaviza: 7500, sala: [0.16, 0.9] }) },

  // ── React Bits · Sound Lab (recetas del registro, sin tocar). Casi todas pesan menos de 1 KB; Keycap, Thock y ──
  // ── Chiclet traen sus muestras y pesan más. ──
  felt: { nombre: 'Felt', nota: 'Un toque apagado y acolchado.', carga: () => import('./sound-lab/felt') },
  pebble: { nombre: 'Pebble', nota: 'Un toque suave y redondo, para lo principal.', carga: () => import('./sound-lab/pebble') },
  puff: { nombre: 'Puff', nota: 'Un soplo sin tono, mínimo.', carga: () => import('./sound-lab/puff') },
  plush: { nombre: 'Plush', nota: 'Un toque mullido que rebota.', carga: () => import('./sound-lab/plush') },
  tink: { nombre: 'Tink', nota: 'Un golpecito metálico, diminuto.', carga: () => import('./sound-lab/tink') },
  boop: { nombre: 'Boop', nota: 'Un pop de goma, amable.', carga: () => import('./sound-lab/boop') },

  nib: { nombre: 'Nib', nota: 'Un tic diminuto y suave.', carga: () => import('./sound-lab/nib') },
  keycap: { nombre: 'Keycap', nota: 'Teclas de laptop de verdad, cada una distinta.', carga: () => import('./sound-lab/keycap') },
  thock: { nombre: 'Thock', nota: 'Teclas de verdad, más graves y redondas.', carga: () => import('./sound-lab/thock') },
  chiclet: { nombre: 'Chiclet', nota: 'Teclas ligeras, de perfil bajo.', carga: () => import('./sound-lab/chiclet') },

  notch: { nombre: 'Notch', nota: 'Un tope suave, como el de una perilla.', carga: () => import('./sound-lab/notch') },
  tab: { nombre: 'Tab', nota: 'Un chasquido corto y nítido.', carga: () => import('./sound-lab/tab') },
  glide: { nombre: 'Glide', nota: 'Un deslizamiento redondo.', carga: () => import('./sound-lab/glide') },
  level: { nombre: 'Level', nota: 'Un tope diminuto y afinado, para cada paso.', carga: () => import('./sound-lab/level') },
  pluck: { nombre: 'Pluck', nota: 'Una cuerda pulsada, suave.', carga: () => import('./sound-lab/pluck') },
  marble: { nombre: 'Marble', nota: 'Un clic liso, de vidrio.', carga: () => import('./sound-lab/marble') },
  advance: { nombre: 'Advance', nota: 'Un paso ligero hacia arriba.', carga: () => import('./sound-lab/advance') },
  retreat: { nombre: 'Retreat', nota: 'Un paso ligero hacia abajo.', carga: () => import('./sound-lab/retreat') },

  popover: { nombre: 'Popover', nota: 'Un levantón diminuto.', carga: () => import('./sound-lab/popover') },
  unfold: { nombre: 'Unfold', nota: 'Un aleteo que se abre.', carga: () => import('./sound-lab/unfold') },
  breeze: { nombre: 'Breeze', nota: 'Una subida suave, de aire.', carga: () => import('./sound-lab/breeze') },
  fold: { nombre: 'Fold', nota: 'El aleteo que se guarda.', carga: () => import('./sound-lab/fold') },
  flick: { nombre: 'Flick', nota: 'Un golpe de dedo, muy corto.', carga: () => import('./sound-lab/flick') },
  sweep: { nombre: 'Sweep', nota: 'Un respiro que baja.', carga: () => import('./sound-lab/sweep') },

  clasp: { nombre: 'Clasp', nota: 'Un clic suave en dos tiempos.', carga: () => import('./sound-lab/clasp') },
  unclasp: { nombre: 'Unclasp', nota: 'La suelta que le corresponde.', carga: () => import('./sound-lab/unclasp') },
  rocker: { nombre: 'Rocker', nota: 'Un clic firme de dos partes.', carga: () => import('./sound-lab/rocker') },
  check: { nombre: 'Check', nota: 'Un toc ligero de madera.', carga: () => import('./sound-lab/check') },

  bead: { nombre: 'Bead', nota: 'Un ping pequeño de vidrio.', carga: () => import('./sound-lab/bead') },
  dispatch: { nombre: 'Dispatch', nota: 'Un levantón rápido y aireado.', carga: () => import('./sound-lab/dispatch') },
  snap: { nombre: 'Snap', nota: 'Un jalón y un chasquido que encaja.', carga: () => import('./sound-lab/snap') },
  place: { nombre: 'Place', nota: 'Un aterrizaje suave.', carga: () => import('./sound-lab/place') },
  release: { nombre: 'Release', nota: 'Un clic que se abre al aire.', carga: () => import('./sound-lab/release') },
  rebound: { nombre: 'Rebound', nota: 'Un regreso con resorte.', carga: () => import('./sound-lab/rebound') },
  mark: { nombre: 'Mark', nota: 'Un tic pulsado por cada paso hecho.', carga: () => import('./sound-lab/mark') },
  leaf: { nombre: 'Leaf', nota: 'Una vuelta de papel.', carga: () => import('./sound-lab/leaf') },
  receipt: { nombre: 'Receipt', nota: 'Dos tics diminutos: entregado y leído.', carga: () => import('./sound-lab/receipt') },
  undo: { nombre: 'Undo', nota: 'Un rebobinado suave.', carga: () => import('./sound-lab/undo') },
  dew: { nombre: 'Dew', nota: 'Un pop líquido que sube al caer.', carga: () => import('./sound-lab/dew') },
  roll: { nombre: 'Roll', nota: 'Un giro rápido que arranca.', carga: () => import('./sound-lab/roll') },
  hold: { nombre: 'Hold', nota: 'Un giro suave que se detiene.', carga: () => import('./sound-lab/hold') },
  seal: { nombre: 'Seal', nota: 'Un clic asentado, de guardar y cerrar.', carga: () => import('./sound-lab/seal') },
  stack: { nombre: 'Stack', nota: 'Una cascada suave que se apila.', carga: () => import('./sound-lab/stack') },

  nudge: { nombre: 'Nudge', nota: 'Un doble toque que pide atención.', carga: () => import('./sound-lab/nudge') },
  hint: { nombre: 'Hint', nota: 'Un tono neutro y aireado.', carga: () => import('./sound-lab/hint') },
  callout: { nombre: 'Callout', nota: 'Un par claro que sube: te llaman.', carga: () => import('./sound-lab/callout') },
  signal: { nombre: 'Signal', nota: 'Un pulso claro que se repite: urge.', carga: () => import('./sound-lab/signal') },
  ping: { nombre: 'Ping', nota: 'Una campana clara con la cola tenue.', carga: () => import('./sound-lab/ping') },
  chime: { nombre: 'Chime', nota: 'Tres campanas suaves.', carga: () => import('./sound-lab/chime') },
  tine: { nombre: 'Tine', nota: 'Un par de kalimba, amable.', carga: () => import('./sound-lab/tine') },
  lantern: { nombre: 'Lantern', nota: 'Un par de madera, tranquilo.', carga: () => import('./sound-lab/lantern') },
  arrive: { nombre: 'Arrive', nota: 'Dos tonos de vibráfono: alguien llega.', carga: () => import('./sound-lab/arrive') },
  shrug: { nombre: 'Shrug', nota: 'Un par que baja: no del todo.', carga: () => import('./sound-lab/shrug') },
  shake: { nombre: 'Shake', nota: 'Un sacudón apagado: así no.', carga: () => import('./sound-lab/shake') },

  halo: { nombre: 'Halo', nota: 'Una confirmación cálida.', carga: () => import('./sound-lab/halo') },
  bloom: { nombre: 'Bloom', nota: 'Dos notas cálidas que suben.', carga: () => import('./sound-lab/bloom') },
  settle: { nombre: 'Settle', nota: 'Una sola nota cálida: listo.', carga: () => import('./sound-lab/settle') },
  coin: { nombre: 'Coin', nota: 'Una moneda brillante de dos notas.', carga: () => import('./sound-lab/coin') },
  glimmer: { nombre: 'Glimmer', nota: 'Un destello rápido.', carga: () => import('./sound-lab/glimmer') },

  daylight: { nombre: 'Daylight', nota: 'Una subida brillante.', carga: () => import('./sound-lab/daylight') },
  nightfall: { nombre: 'Nightfall', nota: 'Un asentarse suave.', carga: () => import('./sound-lab/nightfall') },
  dawn: { nombre: 'Dawn', nota: 'Un brillo que sube.', carga: () => import('./sound-lab/dawn') },
  dusk: { nombre: 'Dusk', nota: 'Un desvanecerse que baja.', carga: () => import('./sound-lab/dusk') },
} as const satisfies Record<string, Entrada>

export type Receta = keyof typeof BIBLIOTECA
export const esReceta = (v: unknown): v is Receta => typeof v === 'string' && Object.hasOwn(BIBLIOTECA, v)

const cargadas = new Map<Receta, Promise<Recipe>>()

/** La receta, cargada una sola vez. Si no carga (sin red un momento), el siguiente intento vuelve a pedirla. */
export function receta(r: Receta): Promise<Recipe> {
  const ya = cargadas.get(r)
  if (ya) return ya
  const nueva = BIBLIOTECA[r].carga().then((m) => m.default)
  cargadas.set(r, nueva)
  nueva.catch(() => {
    if (cargadas.get(r) === nueva) cargadas.delete(r)
  })
  return nueva
}
