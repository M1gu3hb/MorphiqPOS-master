import { ANIMACIONES, type Animacion } from '../prefs'

/**
 * Las animaciones nuevas de la ronda 2, una por interruptor. `disponible: false` las oculta del panel: los
 * bloques que las construyen sólo tienen que poner `disponible: true` cuando la animación ya existe.
 */
export type AnimacionPanel = { id: Animacion; nombre: string; nota: string; disponible: boolean }

export const ANIMACIONES_PANEL: readonly AnimacionPanel[] = [
  { id: 'gota', nombre: 'Gota líquida', nota: 'Al agregar un platillo, una gota de vidrio sale de él y se funde en el borde de la comanda. Necesita la comanda de vidrio líquido.', disponible: true },
  { id: 'estirar', nombre: 'Listas elásticas', nota: 'Las listas se estiran en vez de saltar.', disponible: true },
  { id: 'cobro', nombre: 'Cobro y cierre continuos', nota: 'Cobrar una mesa y cerrar el turno son una sola secuencia: cada paso se transforma en el siguiente y acaba en una palomita que vuela al resultado.', disponible: true },
  { id: 'construccion', nombre: 'Pantalla por secciones', nota: 'La pantalla se arma por secciones, de lo que más importa a lo demás.', disponible: true },
  { id: 'graficas', nombre: 'Gráficas animadas', nota: 'Las gráficas entran animadas y cambian de datos sin saltar.', disponible: true },
  { id: 'morph', nombre: 'Controles que se transforman', nota: 'Los controles se transforman en barras de acción.', disponible: true },
  { id: 'indicador', nombre: 'Indicador líquido', nota: 'Indicador líquido en la barra flotante, como el selector Hoy / Ayer.', disponible: true },
]

// Que no falte ninguna de las que conoce prefs.ts.
const faltan = ANIMACIONES.filter((a) => !ANIMACIONES_PANEL.some((p) => p.id === a))
if (faltan.length) console.warn('Panel: faltan animaciones en la lista', faltan)
