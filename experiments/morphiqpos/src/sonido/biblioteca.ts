import { direccion, muestra, type Muestra } from './muestras'
import type { Recipe } from './sound-lab/react-bits-sound'

// LA BIBLIOTECA: todos los sonidos que MorphiqPOS puede tocar. Tres estantes son de bibliotecas ajenas; el cuarto se hizo aquí.
//   · SND · «SND02 piano» (snd.dev): archivos de piano, en assets/sonidos/seda/. Licencia en LICENCIA-SND.md.
//   · Android · sonidos de sistema de AOSP: archivos, en assets/sonidos/cine/. Licencia en LICENCIA-AOSP.md.
//   · React Bits · Sound Lab: recetas copiadas tal cual del registro en `sound-lab/`. Licencia en LICENCIA-SOUND-LAB.md.
//   · Lanzamiento: los efectos del video, sintetizados aquí en `lanzamiento/`. Son recetas: no hay archivos ni licencia ajena.
// Se cargan sólo cuando hacen falta. El nombre va en español; `original` es el de su biblioteca, y con ese también se
// encuentra. La nota dice lo que se oye, para elegir sin tener que oírlos todos. Las muestras dicen además cómo se
// afinan (muestras.ts): sonoridad, ataque, cola, filtro y sala. Qué suena en cada momento lo deciden las familias
// (familias/*.ts).

type Entrada = { nombre: string; original?: string; nota: string; carga: () => Promise<{ default: Recipe }> }

/** Las direcciones de todos los archivos de sonido: site/pwa.ts los manda guardar para que suenen sin internet. */
export const ARCHIVOS_DE_SONIDO: string[] = []

const archivo = (m: Muestra) => {
  ARCHIVOS_DE_SONIDO.push(...m.archivos.map(direccion))
  return () => muestra(m).then((r) => ({ default: r }))
}
const varios = (base: string, n: number) => Array.from({ length: n }, (_, i) => `${base}-${i + 1}`)

const DE_SEDA = {
  // ── SND02 piano (SND, snd.dev). Todo el kit está en do mayor: por eso se puede subir y bajar sin desentonar. ──
  sndTap: { nombre: 'Toque', original: 'Tap', nota: 'Un toque de piano apagado, grave y redondo. Cinco tomas.', carga: archivo({ archivos: varios('seda/tap', 5), sonoridad: -21, ataque: 3, sala: [0.05, 0.25] }) },
  sndType: { nombre: 'Tecla', original: 'Type', nota: 'Una tecla de piano apagada, un poco más clara. Cinco tomas.', carga: archivo({ archivos: varios('seda/type', 5), sonoridad: -21, ataque: 3, sala: [0.05, 0.22] }) },
  sndSelect: { nombre: 'Selección', original: 'Select', nota: 'Dos notas de piano casi juntas, cortas.', carga: archivo({ archivos: ['seda/select'], sonoridad: -21, ataque: 2, sala: [0.06, 0.25] }) },
  sndButton: { nombre: 'Botón', original: 'Button', nota: 'Una nota de piano clara (do), sola.', carga: archivo({ archivos: ['seda/button'], sonoridad: -19.5, corte: [0.32, 0.2], sala: [0.08, 0.35] }) },
  sndOn: { nombre: 'Encender', original: 'Toggle on', nota: 'Dos notas de piano que suben (do, sol).', carga: archivo({ archivos: ['seda/toggle-on'], sonoridad: -20, sala: [0.07, 0.3] }) },
  sndOff: { nombre: 'Apagar', original: 'Toggle off', nota: 'Las mismas dos notas, bajando (sol, do).', carga: archivo({ archivos: ['seda/toggle-off'], sonoridad: -20, sala: [0.07, 0.3] }) },
  sndUp: { nombre: 'Sube', original: 'Transition up', nota: 'Una quinta de piano que sube y se queda sonando.', carga: archivo({ archivos: ['seda/transition-up'], sonoridad: -19, corte: [0.6, 0.15], sala: [0.12, 0.6] }) },
  sndDown: { nombre: 'Baja', original: 'Transition down', nota: 'La misma quinta, bajando y asentándose.', carga: archivo({ archivos: ['seda/transition-down'], sonoridad: -19, corte: [0.58, 0.14], sala: [0.12, 0.6] }) },
  sndCaution: { nombre: 'Cuidado', original: 'Caution', nota: 'Una nota de piano tensa, que avisa.', carga: archivo({ archivos: ['seda/caution'], sonoridad: -19, sala: [0.08, 0.35] }) },
  sndDisabled: { nombre: 'No se puede', original: 'Disabled', nota: 'Dos notas pegadas y graves, cortas: así no.', carga: archivo({ archivos: ['seda/disabled'], sonoridad: -19.5, sala: [0.06, 0.3] }) },
  sndNotification: { nombre: 'Notificación', original: 'Notification', nota: 'Una nota aguda de piano que se repite, con cola.', carga: archivo({ archivos: ['seda/notification'], sonoridad: -17.5, corte: [0.85, 0.35], suaviza: 6500, sala: [0.12, 0.5] }) },
  sndCelebration: { nombre: 'Celebración', original: 'Celebration', nota: 'Un acorde de do mayor que crece y deja destellos arriba.', carga: archivo({ archivos: ['seda/celebration'], sonoridad: -17, corte: [2.2, 0.4], sala: [0.14, 0.6] }) },
  sndProgress: { nombre: 'Progreso', original: 'Progress', nota: 'Una nota de piano sostenida (si), que queda en el aire.', carga: archivo({ archivos: ['seda/progress'], sonoridad: -19.5, corte: [0.45, 0.5], sala: [0.1, 0.5] }) },
  sndRingtone: { nombre: 'Llamada', original: 'Ringtone', nota: 'Una frase de piano que sube: llaman.', carga: archivo({ archivos: ['seda/ringtone'], sonoridad: -17.5, corte: [1.5, 0.15], sala: [0.1, 0.5] }) },
  sndSwipe: { nombre: 'Deslizar', original: 'Swipe', nota: 'Un roce de aire, filtrado para que no raspe. Tres tomas.', carga: archivo({ archivos: varios('seda/swipe', 3), sonoridad: -23, ataque: 8, suaviza: 3000, sala: [0.05, 0.2] }) },
} as const satisfies Record<string, Entrada>

const DE_CINE = {
  // ── Android, sonidos de sistema de AOSP (frameworks/base/data/sounds). Los propios se quedan como vienen. ──
  aospTick: { nombre: 'Tic sordo', original: 'Effect Tick', nota: 'Un tic grave, mínimo.', carga: archivo({ archivos: ['cine/tick'], sonoridad: -22 }) },
  aospKey: { nombre: 'Tecla redonda', original: 'Keypress Standard', nota: 'Una tecla redonda y muy corta.', carga: archivo({ archivos: ['cine/keypress-standard'], sonoridad: -21.5 }) },
  aospDelete: { nombre: 'Tecla de borrar', original: 'Keypress Delete', nota: 'La misma tecla, más grave: borrar.', carga: archivo({ archivos: ['cine/keypress-delete'], sonoridad: -21 }) },
  aospSpace: { nombre: 'Barra espaciadora', original: 'Keypress Spacebar', nota: 'Un pop redondo que baja un poco.', carga: archivo({ archivos: ['cine/keypress-spacebar'], sonoridad: -20, sala: [0.05, 0.25] }) },
  aospReturn: { nombre: 'Tecla de entrar', original: 'Keypress Return', nota: 'Un punto agudo y suave, diminuto.', carga: archivo({ archivos: ['cine/keypress-return'], sonoridad: -22 }) },
  aospInvalid: { nombre: 'Tecla negada', original: 'Keypress Invalid', nota: 'Un golpe sordo y grave: no entra.', carga: archivo({ archivos: ['cine/keypress-invalid'], sonoridad: -19.5 }) },
  aospTrusted: { nombre: 'Confianza', original: 'Trusted', nota: 'Una gota corta y afinada.', carga: archivo({ archivos: ['cine/trusted'], sonoridad: -21, sala: [0.05, 0.25] }) },
  aospLock: { nombre: 'Bloquear', original: 'Lock', nota: 'Dos toques suaves que suben.', carga: archivo({ archivos: ['cine/lock'], sonoridad: -20, sala: [0.06, 0.3] }) },
  aospUnlock: { nombre: 'Desbloquear', original: 'Unlock', nota: 'Los dos toques, bajando.', carga: archivo({ archivos: ['cine/unlock'], sonoridad: -20, sala: [0.06, 0.3] }) },
  aospInCall: { nombre: 'En llamada', original: 'In-Call Notification', nota: 'Un tono suave y redondo, solo.', carga: archivo({ archivos: ['cine/in-call'], sonoridad: -20, sala: [0.1, 0.45] }) },
  aospUndock: { nombre: 'Desacoplar', original: 'Undock', nota: 'Algo que se suelta: de agudo a medio.', carga: archivo({ archivos: ['cine/undock'], sonoridad: -21, suaviza: 5000, sala: [0.06, 0.3] }) },
  aospDock: { nombre: 'Acoplar', original: 'Dock', nota: 'Un golpe muy grave: se asienta. En un teléfono casi no se oye.', carga: archivo({ archivos: ['cine/dock'], sonoridad: -19 }) },
  aospWireless: { nombre: 'Carga sin cable', original: 'Wireless Charging', nota: 'Dos notas que suben y arrancan algo.', carga: archivo({ archivos: ['cine/wireless-charging'], sonoridad: -19, sala: [0.14, 0.7] }) },
  aospNfcInitiated: { nombre: 'Contacto', original: 'NFC Initiated', nota: 'Una frase corta de dos cosas que se encuentran.', carga: archivo({ archivos: ['cine/nfc-initiated'], sonoridad: -19, sala: [0.12, 0.6] }) },
  aospNfcFailure: { nombre: 'Sin contacto', original: 'NFC Failure', nota: 'Una frase que cae: no se pudo.', carga: archivo({ archivos: ['cine/nfc-failure'], sonoridad: -18.5, sala: [0.1, 0.5] }) },
  aospTransferOut: { nombre: 'Sale el envío', original: 'NFC Transfer Initiated', nota: 'Una frase que se va, con cuerpo grave.', carga: archivo({ archivos: ['cine/nfc-transfer-initiated'], sonoridad: -19, sala: [0.14, 0.7] }) },
  aospTransferDone: { nombre: 'Llega el envío', original: 'NFC Transfer Complete', nota: 'La frase que vuelve y se asienta: llegó.', carga: archivo({ archivos: ['cine/nfc-transfer-complete'], sonoridad: -20, sala: [0.14, 0.7] }) },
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
} as const satisfies Record<string, Entrada>

const DE_SOUND_LAB = {
  // ── React Bits · Sound Lab (recetas del registro, sin tocar). Casi todas pesan menos de 1 KB; Keycap, Thock y ──
  // ── Chiclet traen sus muestras y pesan más. ──
  felt: { nombre: 'Fieltro', original: 'Felt', nota: 'Un toque apagado y acolchado.', carga: () => import('./sound-lab/felt') },
  pebble: { nombre: 'Piedrita', original: 'Pebble', nota: 'Un toque suave y redondo, para lo principal.', carga: () => import('./sound-lab/pebble') },
  puff: { nombre: 'Soplido', original: 'Puff', nota: 'Un soplo sin tono, mínimo.', carga: () => import('./sound-lab/puff') },
  plush: { nombre: 'Peluche', original: 'Plush', nota: 'Un toque mullido que rebota.', carga: () => import('./sound-lab/plush') },
  tink: { nombre: 'Tintineo', original: 'Tink', nota: 'Un golpecito metálico, diminuto.', carga: () => import('./sound-lab/tink') },
  boop: { nombre: 'Goma', original: 'Boop', nota: 'Un pop de goma, amable.', carga: () => import('./sound-lab/boop') },

  nib: { nombre: 'Pluma', original: 'Nib', nota: 'Un tic diminuto y suave.', carga: () => import('./sound-lab/nib') },
  keycap: { nombre: 'Teclado', original: 'Keycap', nota: 'Teclas de laptop de verdad, cada una distinta.', carga: () => import('./sound-lab/keycap') },
  thock: { nombre: 'Teclado grave', original: 'Thock', nota: 'Teclas de verdad, más graves y redondas.', carga: () => import('./sound-lab/thock') },
  chiclet: { nombre: 'Teclado ligero', original: 'Chiclet', nota: 'Teclas ligeras, de perfil bajo.', carga: () => import('./sound-lab/chiclet') },

  notch: { nombre: 'Muesca', original: 'Notch', nota: 'Un tope suave, como el de una perilla.', carga: () => import('./sound-lab/notch') },
  tab: { nombre: 'Pestaña', original: 'Tab', nota: 'Un chasquido corto y nítido.', carga: () => import('./sound-lab/tab') },
  glide: { nombre: 'Patinar', original: 'Glide', nota: 'Un deslizamiento redondo.', carga: () => import('./sound-lab/glide') },
  level: { nombre: 'Nivel', original: 'Level', nota: 'Un tope diminuto y afinado, para cada paso.', carga: () => import('./sound-lab/level') },
  pluck: { nombre: 'Cuerda', original: 'Pluck', nota: 'Una cuerda pulsada, suave.', carga: () => import('./sound-lab/pluck') },
  marble: { nombre: 'Canica', original: 'Marble', nota: 'Un clic liso, de vidrio.', carga: () => import('./sound-lab/marble') },
  advance: { nombre: 'Paso arriba', original: 'Advance', nota: 'Un paso ligero hacia arriba.', carga: () => import('./sound-lab/advance') },
  retreat: { nombre: 'Paso abajo', original: 'Retreat', nota: 'Un paso ligero hacia abajo.', carga: () => import('./sound-lab/retreat') },

  popover: { nombre: 'Levantón', original: 'Popover', nota: 'Un levantón diminuto.', carga: () => import('./sound-lab/popover') },
  unfold: { nombre: 'Desplegar', original: 'Unfold', nota: 'Un aleteo que se abre.', carga: () => import('./sound-lab/unfold') },
  breeze: { nombre: 'Airecito', original: 'Breeze', nota: 'Una subida suave, de aire.', carga: () => import('./sound-lab/breeze') },
  fold: { nombre: 'Plegar', original: 'Fold', nota: 'El aleteo que se guarda.', carga: () => import('./sound-lab/fold') },
  flick: { nombre: 'Golpe de dedo', original: 'Flick', nota: 'Un golpe de dedo, muy corto.', carga: () => import('./sound-lab/flick') },
  sweep: { nombre: 'Respiro', original: 'Sweep', nota: 'Un respiro que baja.', carga: () => import('./sound-lab/sweep') },

  clasp: { nombre: 'Broche', original: 'Clasp', nota: 'Un clic suave en dos tiempos.', carga: () => import('./sound-lab/clasp') },
  unclasp: { nombre: 'Broche abierto', original: 'Unclasp', nota: 'La suelta que le corresponde.', carga: () => import('./sound-lab/unclasp') },
  rocker: { nombre: 'Interruptor', original: 'Rocker', nota: 'Un clic firme de dos partes.', carga: () => import('./sound-lab/rocker') },
  check: { nombre: 'Toc de madera', original: 'Check', nota: 'Un toc ligero de madera.', carga: () => import('./sound-lab/check') },

  bead: { nombre: 'Perla', original: 'Bead', nota: 'Un ping pequeño de vidrio.', carga: () => import('./sound-lab/bead') },
  dispatch: { nombre: 'Mandar', original: 'Dispatch', nota: 'Un levantón rápido y aireado.', carga: () => import('./sound-lab/dispatch') },
  snap: { nombre: 'Chasquido', original: 'Snap', nota: 'Un jalón y un chasquido que encaja.', carga: () => import('./sound-lab/snap') },
  place: { nombre: 'Colocar', original: 'Place', nota: 'Un aterrizaje suave.', carga: () => import('./sound-lab/place') },
  release: { nombre: 'Al aire', original: 'Release', nota: 'Un clic que se abre al aire.', carga: () => import('./sound-lab/release') },
  rebound: { nombre: 'Rebote', original: 'Rebound', nota: 'Un regreso con resorte.', carga: () => import('./sound-lab/rebound') },
  mark: { nombre: 'Marca', original: 'Mark', nota: 'Un tic pulsado por cada paso hecho.', carga: () => import('./sound-lab/mark') },
  leaf: { nombre: 'Hoja', original: 'Leaf', nota: 'Una vuelta de papel.', carga: () => import('./sound-lab/leaf') },
  receipt: { nombre: 'Recibo', original: 'Receipt', nota: 'Dos tics diminutos: entregado y leído.', carga: () => import('./sound-lab/receipt') },
  undo: { nombre: 'Reversa', original: 'Undo', nota: 'Un rebobinado suave.', carga: () => import('./sound-lab/undo') },
  dew: { nombre: 'Rocío', original: 'Dew', nota: 'Un pop líquido que sube al caer.', carga: () => import('./sound-lab/dew') },
  roll: { nombre: 'Girar', original: 'Roll', nota: 'Un giro rápido que arranca.', carga: () => import('./sound-lab/roll') },
  hold: { nombre: 'Frenar', original: 'Hold', nota: 'Un giro suave que se detiene.', carga: () => import('./sound-lab/hold') },
  seal: { nombre: 'Sello', original: 'Seal', nota: 'Un clic asentado, de guardar y cerrar.', carga: () => import('./sound-lab/seal') },
  stack: { nombre: 'Apilar', original: 'Stack', nota: 'Una cascada suave que se apila.', carga: () => import('./sound-lab/stack') },

  nudge: { nombre: 'Doble toque', original: 'Nudge', nota: 'Un doble toque que pide atención.', carga: () => import('./sound-lab/nudge') },
  hint: { nombre: 'Pista', original: 'Hint', nota: 'Un tono neutro y aireado.', carga: () => import('./sound-lab/hint') },
  callout: { nombre: 'Te llaman', original: 'Callout', nota: 'Un par claro que sube: te llaman.', carga: () => import('./sound-lab/callout') },
  signal: { nombre: 'Señal', original: 'Signal', nota: 'Un pulso claro que se repite: urge.', carga: () => import('./sound-lab/signal') },
  ping: { nombre: 'Campana', original: 'Ping', nota: 'Una campana clara con la cola tenue.', carga: () => import('./sound-lab/ping') },
  chime: { nombre: 'Tres campanas', original: 'Chime', nota: 'Tres campanas suaves.', carga: () => import('./sound-lab/chime') },
  tine: { nombre: 'Kalimba', original: 'Tine', nota: 'Un par de kalimba, amable.', carga: () => import('./sound-lab/tine') },
  lantern: { nombre: 'Farol', original: 'Lantern', nota: 'Un par de madera, tranquilo.', carga: () => import('./sound-lab/lantern') },
  arrive: { nombre: 'Alguien llega', original: 'Arrive', nota: 'Dos tonos de vibráfono: alguien llega.', carga: () => import('./sound-lab/arrive') },
  shrug: { nombre: 'Ni modo', original: 'Shrug', nota: 'Un par que baja: no del todo.', carga: () => import('./sound-lab/shrug') },
  shake: { nombre: 'Sacudida', original: 'Shake', nota: 'Un sacudón apagado: así no.', carga: () => import('./sound-lab/shake') },

  halo: { nombre: 'Halo', nota: 'Una confirmación cálida.', carga: () => import('./sound-lab/halo') },
  bloom: { nombre: 'Flor', original: 'Bloom', nota: 'Dos notas cálidas que suben.', carga: () => import('./sound-lab/bloom') },
  settle: { nombre: 'Nota cálida', original: 'Settle', nota: 'Una sola nota cálida: listo.', carga: () => import('./sound-lab/settle') },
  coin: { nombre: 'Moneda', original: 'Coin', nota: 'Una moneda brillante de dos notas.', carga: () => import('./sound-lab/coin') },
  glimmer: { nombre: 'Chispa', original: 'Glimmer', nota: 'Un destello rápido.', carga: () => import('./sound-lab/glimmer') },

  daylight: { nombre: 'Luz de día', original: 'Daylight', nota: 'Una subida brillante.', carga: () => import('./sound-lab/daylight') },
  nightfall: { nombre: 'Cae la noche', original: 'Nightfall', nota: 'Un asentarse suave.', carga: () => import('./sound-lab/nightfall') },
  dawn: { nombre: 'Amanecer', original: 'Dawn', nota: 'Un brillo que sube.', carga: () => import('./sound-lab/dawn') },
  dusk: { nombre: 'Atardecer', original: 'Dusk', nota: 'Un desvanecerse que baja.', carga: () => import('./sound-lab/dusk') },
} as const satisfies Record<string, Entrada>

/** Una receta de `lanzamiento/`: cada archivo trae varias y se baja cuando se pide la primera. */
const hecha =
  <K extends string>(archivo: () => Promise<Record<K, Recipe>>, cual: K) =>
  () =>
    archivo().then((m) => ({ default: m[cual] }))
const aire = () => import('./lanzamiento/aire')
const golpes = () => import('./lanzamiento/golpes')
const liquido = () => import('./lanzamiento/liquido')
const datos = () => import('./lanzamiento/datos')
const toques = () => import('./lanzamiento/toques')
const vidrio = () => import('./lanzamiento/vidrio')
const hitos = () => import('./lanzamiento/hitos')

const DE_LANZAMIENTO = {
  // ── Aire. ──
  latigazo: { nombre: 'Latigazo', nota: 'Aire que se abre y cae.', carga: hecha(aire, 'latigazo') },
  latigazoGrave: { nombre: 'Latigazo seco', nota: 'El mismo, con más peso.', carga: hecha(aire, 'latigazoGrave') },
  latigazoLargo: { nombre: 'Latigazo largo', nota: 'Pasa algo grande. En un teléfono suena más chico.', carga: hecha(aire, 'latigazoLargo') },
  roce: { nombre: 'Roce', nota: 'Crece y se corta en seco.', carga: hecha(aire, 'roce') },
  brisa: { nombre: 'Brisa', nota: 'Aire suave: llega y se va.', carga: hecha(aire, 'brisa') },
  marea: { nombre: 'Marea', nota: 'Un brillo de aire que crece y se retira. Largo.', carga: hecha(aire, 'marea') },
  subida: { nombre: 'Subida', nota: 'Anuncia que algo va a pasar.', carga: hecha(aire, 'subida') },
  iman: { nombre: 'Imán', nota: 'El aire se junta y cae en un golpe.', carga: hecha(aire, 'iman') },

  // ── Golpes. ──
  golpeGrave: { nombre: 'Golpe hondo', nota: 'Un golpe grave que se apaga.', carga: hecha(golpes, 'golpeGrave') },
  golpeFinal: { nombre: 'Golpe final', nota: 'El más grande: se queda sonando.', carga: hecha(golpes, 'golpeFinal') },
  pulso: { nombre: 'Latido', nota: 'Un golpe grave, corto.', carga: hecha(golpes, 'pulso') },

  // ── Líquido. ──
  gota: { nombre: 'Gota', nota: 'Cae una y salpica otra.', carga: hecha(liquido, 'gota') },
  caida: { nombre: 'Caída', nota: 'Algo espeso que cae y burbujea.', carga: hecha(liquido, 'caida') },
  estiron: { nombre: 'Estirón', nota: 'La gota se alarga, se suelta y vuelve.', carga: hecha(liquido, 'estiron') },

  // ── Datos. ──
  falla: { nombre: 'Falla', nota: 'La señal se rompe y vuelve.', carga: hecha(datos, 'falla') },
  barrido: { nombre: 'Barrido', nota: 'Una luz aguda que recorre.', carga: hecha(datos, 'barrido') },
  datos: { nombre: 'Datos', nota: 'Tics de máquina, de corrido.', carga: hecha(datos, 'datos') },

  // ── Toques: lo que suena cien veces al día. ──
  tic: { nombre: 'Tic', nota: 'Un tic claro, mínimo.', carga: hecha(toques, 'tic') },
  ticGrave: { nombre: 'Tic grave', nota: 'El mismo, más abajo.', carga: hecha(toques, 'ticGrave') },
  yema: { nombre: 'Yema', nota: 'Un toque redondo, de dedo.', carga: hecha(toques, 'yema') },
  punto: { nombre: 'Punto', nota: 'Un punto de vidrio.', carga: hecha(toques, 'punto') },
  pop: { nombre: 'Pop', nota: 'Una burbuja que salta.', carga: hecha(toques, 'pop') },
  popAbajo: { nombre: 'Pop abajo', nota: 'La misma, de regreso.', carga: hecha(toques, 'popAbajo') },
  gotita: { nombre: 'Gotita', nota: 'Una gota diminuta que sube.', carga: hecha(toques, 'gotita') },
  gotitaAbajo: { nombre: 'Gotita abajo', nota: 'La misma, bajando.', carga: hecha(toques, 'gotitaAbajo') },
  soplo: { nombre: 'Soplo', nota: 'Un soplo que pasa.', carga: hecha(toques, 'soplo') },
  soploAbajo: { nombre: 'Soplo abajo', nota: 'El mismo, de regreso.', carga: hecha(toques, 'soploAbajo') },
  encaje: { nombre: 'Encaje', nota: 'Dos toques que suben y encajan.', carga: hecha(toques, 'encaje') },
  suelta: { nombre: 'Suelta', nota: 'Los dos toques, bajando.', carga: hecha(toques, 'suelta') },
  tilde: { nombre: 'Tilde', nota: 'Una raya rápida que acaba en punto.', carga: hecha(toques, 'tilde') },

  // ── Vidrio: las notas, en re mayor. ──
  vidrio: { nombre: 'Vidrio', nota: 'Una campana de vidrio, sola.', carga: hecha(vidrio, 'vidrio') },
  dosVidrios: { nombre: 'Dos vidrios', nota: 'Dos campanas que suben.', carga: hecha(vidrio, 'dosVidrios') },
  dosVidriosAbajo: { nombre: 'Dos vidrios abajo', nota: 'Dos campanas que bajan.', carga: hecha(vidrio, 'dosVidriosAbajo') },
  destello: { nombre: 'Destello', nota: 'Puntos de luz que suben.', carga: hecha(vidrio, 'destello') },
  anochece: { nombre: 'Anochece', nota: 'Los puntos bajan a una nota honda.', carga: hecha(vidrio, 'anochece') },
  timbre: { nombre: 'Timbre', nota: 'Dos campanas, dos veces: llaman.', carga: hecha(vidrio, 'timbre') },
  alerta: { nombre: 'Alerta', nota: 'Un latido y campanas que urgen.', carga: hecha(vidrio, 'alerta') },
  aviso: { nombre: 'Aviso', nota: 'Una campana que pregunta.', carga: hecha(vidrio, 'aviso') },
  pase: { nombre: 'Pase', nota: 'Tres campanas y su brillo.', carga: hecha(vidrio, 'pase') },
  logro: { nombre: 'Logro', nota: 'Un arpegio que sube sobre aire.', carga: hecha(vidrio, 'logro') },

  // ── Acciones e hitos: los efectos juntos, como en el video. ──
  despegue: { nombre: 'Despegue', nota: 'Una subida, el golpe y el acorde que se abre.', carga: hecha(hitos, 'despegue') },
  cobrado: { nombre: 'Cobrado', nota: 'Un golpe y cuatro campanas hacia arriba.', carga: hecha(hitos, 'cobrado') },
  cierre: { nombre: 'Cierre', nota: 'El aire se va, cae el golpe y queda el acorde.', carga: hecha(hitos, 'cierre') },
  apertura: { nombre: 'Apertura', nota: 'El aire se junta y suelta dos campanas.', carga: hecha(hitos, 'apertura') },
  despacho: { nombre: 'Despacho', nota: 'Sale volando y deja un punto.', carga: hecha(hitos, 'despacho') },
  llegada: { nombre: 'Llegada', nota: 'Un latido y una campana baja.', carga: hecha(hitos, 'llegada') },
  papel: { nombre: 'Papel', nota: 'Tics que corren y el corte.', carga: hecha(hitos, 'papel') },
  rebaja: { nombre: 'Rebaja', nota: 'Una gota y un escalón hacia abajo.', carga: hecha(hitos, 'rebaja') },
  junta: { nombre: 'Junta', nota: 'Dos que se vuelven una.', carga: hecha(hitos, 'junta') },
  separa: { nombre: 'Separa', nota: 'Una que se vuelve dos.', carga: hecha(hitos, 'separa') },
  arrastre: { nombre: 'Arrastre', nota: 'Algo que se mueve a su nuevo lugar.', carga: hecha(hitos, 'arrastre') },
  rebobina: { nombre: 'Rebobina', nota: 'El tiempo se regresa.', carga: hecha(hitos, 'rebobina') },
  asienta: { nombre: 'Asienta', nota: 'Algo que se pone en la mesa.', carga: hecha(hitos, 'asienta') },
  bienvenida: { nombre: 'Bienvenida', nota: 'Una gota y dos campanas que se abren.', carga: hecha(hitos, 'bienvenida') },
  desvanece: { nombre: 'Desvanece', nota: 'Tres campanas que bajan y se van.', carga: hecha(hitos, 'desvanece') },
  limpio: { nombre: 'Limpio', nota: 'Una pasada y su destello.', carga: hecha(hitos, 'limpio') },
  conteo: { nombre: 'Conteo', nota: 'Cuatro pasos y el total.', carga: hecha(hitos, 'conteo') },
  choque: { nombre: 'Choque', nota: 'Dos golpes sordos: algo salió mal.', carga: hecha(hitos, 'choque') },
  negado: { nombre: 'Negado', nota: 'Dos golpes cortos: así no.', carga: hecha(hitos, 'negado') },
  avance: { nombre: 'Avance', nota: 'Un paso más.', carga: hecha(hitos, 'avance') },
} as const satisfies Record<string, Entrada>

export const BIBLIOTECA = { ...DE_SEDA, ...DE_CINE, ...DE_SOUND_LAB, ...DE_LANZAMIENTO }
export type Receta = keyof typeof BIBLIOTECA
/** La biblioteca por familia, para recorrerla. */
export const ESTANTES = {
  seda: Object.keys(DE_SEDA) as (keyof typeof DE_SEDA)[],
  cine: Object.keys(DE_CINE) as (keyof typeof DE_CINE)[],
  soundLab: Object.keys(DE_SOUND_LAB) as (keyof typeof DE_SOUND_LAB)[],
  lanzamiento: Object.keys(DE_LANZAMIENTO) as (keyof typeof DE_LANZAMIENTO)[],
}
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
