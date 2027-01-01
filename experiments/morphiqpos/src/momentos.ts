import { reaccionar } from './fondo/reaccion'
import { sonar } from './sonido/gestor'
import { vibrar } from './sonido/tacto'

// Los momentos de un turno: lo que pasa en MorphiqPOS y merece una respuesta más allá del dibujo. Es una sola
// lista para el sonido, el fondo y el tacto: quien hace algo llama a `momento(id)` y cada uno responde a su manera,
// en el mismo cuadro. Qué suena en cada uno está en `sonido/mapa.ts`; qué hace el fondo, en `fondo/reaccion.ts`;
// cómo vibra, en `sonido/tacto.ts`.
//
// `peso` ordena lo que pasa a la vez (un toque, un sonido: gana el que pesa más):
//   0 · de paso: el toque de un botón, abrir y cerrar. Esperan un instante y se callan si algo más dice lo mismo.
//   1 · control: una tecla, una opción, un interruptor, otra pantalla.
//   2 · acción: agregar un platillo, mandar a cocina, abrir una mesa.
//   3 · hito: un cobro, una comanda que entra o sale, cerrar el turno, algo que salió mal.

export type Peso = 0 | 1 | 2 | 3
export type GrupoMomento = 'toques' | 'entrada' | 'orden' | 'mesas' | 'cocina' | 'cobro' | 'corte' | 'avisos'

type Momento = { titulo: string; grupo: GrupoMomento; peso: Peso }

export const MOMENTOS = {
  toque: { titulo: 'Tocar un botón', grupo: 'toques', peso: 0 },
  abrir: { titulo: 'Abrir un menú o una hoja', grupo: 'toques', peso: 0 },
  cerrar: { titulo: 'Cerrar un menú o una hoja', grupo: 'toques', peso: 0 },
  opcion: { titulo: 'Elegir una opción o un filtro', grupo: 'toques', peso: 1 },
  pantalla: { titulo: 'Ir a otra pantalla', grupo: 'toques', peso: 1 },
  tecla: { titulo: 'Tecla del teclado de cifras', grupo: 'toques', peso: 1 },
  borrar: { titulo: 'Borrar en el teclado', grupo: 'toques', peso: 1 },
  encender: { titulo: 'Encender un interruptor', grupo: 'toques', peso: 1 },
  apagar: { titulo: 'Apagar un interruptor', grupo: 'toques', peso: 1 },
  cantidad: { titulo: 'Cambiar una cantidad', grupo: 'toques', peso: 1 },
  paso: { titulo: 'Mover un reparto', grupo: 'toques', peso: 1 },
  claro: { titulo: 'Pasar a claro', grupo: 'toques', peso: 1 },
  oscuro: { titulo: 'Pasar a oscuro', grupo: 'toques', peso: 1 },

  pin: { titulo: 'Cada dígito del PIN', grupo: 'entrada', peso: 1 },
  pinMal: { titulo: 'PIN equivocado', grupo: 'entrada', peso: 3 },
  entrar: { titulo: 'Entrar al turno', grupo: 'entrada', peso: 3 },
  salir: { titulo: 'Salir', grupo: 'entrada', peso: 2 },
  autorizado: { titulo: 'Gerencia autoriza', grupo: 'entrada', peso: 2 },

  agregar: { titulo: 'Agregar un platillo', grupo: 'orden', peso: 2 },
  quitar: { titulo: 'Quitar un platillo', grupo: 'orden', peso: 2 },
  enviar: { titulo: 'Mandar a cocina', grupo: 'orden', peso: 2 },
  llego: { titulo: 'Llegó a cocina', grupo: 'orden', peso: 2 },
  listaServir: { titulo: 'Lista para servir', grupo: 'orden', peso: 3 },
  cancelado: { titulo: 'Cancelar un platillo o un ticket', grupo: 'orden', peso: 2 },

  abrirMesa: { titulo: 'Abrir una mesa', grupo: 'mesas', peso: 2 },
  unir: { titulo: 'Unir dos mesas', grupo: 'mesas', peso: 2 },
  separar: { titulo: 'Separar mesas', grupo: 'mesas', peso: 2 },
  servida: { titulo: 'Comida servida', grupo: 'mesas', peso: 2 },
  cuentaLlevada: { titulo: 'Llevar la cuenta', grupo: 'mesas', peso: 2 },
  atendida: { titulo: 'Mesa atendida', grupo: 'mesas', peso: 2 },
  limpia: { titulo: 'Mesa limpia', grupo: 'mesas', peso: 2 },
  fueraDeServicio: { titulo: 'Mesa fuera de servicio', grupo: 'mesas', peso: 2 },
  enServicio: { titulo: 'Mesa otra vez en servicio', grupo: 'mesas', peso: 2 },
  entraTurno: { titulo: 'Alguien entra al turno', grupo: 'mesas', peso: 2 },
  reserva: { titulo: 'Guardar una reserva', grupo: 'mesas', peso: 2 },
  mudanza: { titulo: 'Mover una cuenta o pasar una mesa', grupo: 'mesas', peso: 2 },

  comandaNueva: { titulo: 'Entra una comanda', grupo: 'cocina', peso: 3 },
  empezar: { titulo: 'Empezar una comanda', grupo: 'cocina', peso: 2 },
  tachar: { titulo: 'Tachar una pieza', grupo: 'cocina', peso: 2 },
  comandaLista: { titulo: 'Sale una comanda', grupo: 'cocina', peso: 3 },
  agotado: { titulo: 'Se agotó un platillo', grupo: 'cocina', peso: 2 },

  cobro: { titulo: 'Cobro hecho', grupo: 'cobro', peso: 3 },
  ticket: { titulo: 'Ticket impreso', grupo: 'cobro', peso: 2 },
  enviado: { titulo: 'Ticket enviado', grupo: 'cobro', peso: 2 },
  descuento: { titulo: 'Descuento o cortesía', grupo: 'cobro', peso: 2 },

  turnoAbierto: { titulo: 'Caja abierta', grupo: 'corte', peso: 3 },
  movimiento: { titulo: 'Entrada o salida de efectivo', grupo: 'corte', peso: 2 },
  pasoCierre: { titulo: 'Cada paso del cierre', grupo: 'corte', peso: 2 },
  turnoCerrado: { titulo: 'Turno cerrado', grupo: 'corte', peso: 3 },

  llamada: { titulo: 'Una mesa llama al mesero', grupo: 'avisos', peso: 3 },
  atencion: { titulo: 'Algo pide atención', grupo: 'avisos', peso: 2 },
  guardado: { titulo: 'Un cambio que se guardó', grupo: 'avisos', peso: 2 },
  deshacer: { titulo: 'Deshacer', grupo: 'avisos', peso: 2 },
  error: { titulo: 'Algo salió mal', grupo: 'avisos', peso: 3 },
} as const satisfies Record<string, Momento>

export type MomentoId = keyof typeof MOMENTOS
export const MOMENTO_IDS = Object.keys(MOMENTOS) as MomentoId[]

export const GRUPOS_MOMENTO: { id: GrupoMomento; nombre: string }[] = [
  { id: 'toques', nombre: 'Toques y controles' },
  { id: 'entrada', nombre: 'Entrada y salida' },
  { id: 'orden', nombre: 'Tomar orden' },
  { id: 'mesas', nombre: 'Mesas' },
  { id: 'cocina', nombre: 'Cocina' },
  { id: 'cobro', nombre: 'Cobrar' },
  { id: 'corte', nombre: 'Corte' },
  { id: 'avisos', nombre: 'Avisos' },
]

/** De dónde sale lo que pasó: el elemento (su centro), o un punto de la ventana (0–1). */
export type Origen = { desde?: Element | null; x?: number; y?: number }
/** Un matiz de esta vez: `tono`, semitonos arriba o abajo del sonido del momento (los dígitos del PIN suben). */
export type Matiz = { tono?: number }

/** Pasó algo: suena, vibra y el fondo responde desde `origen` (fondo/reaccion.ts), en el mismo instante. Nunca lanza. */
export function momento(id: MomentoId, origen?: Origen, matiz?: Matiz) {
  try {
    sonar(id, matiz)
  } catch {}
  try {
    vibrar(id)
  } catch {}
  try {
    reaccionar(id, origen)
  } catch {}
}
