import { CIFRAS, ESTILOS_DE_FONDO } from '~/site/panel/secciones'
import { FABRICA, type ClaveDelNegocio, type DelNegocio } from '~/site/prefs'
import { PALETAS } from '~/tokens'
import type { Nombre } from '~/ui/senal-dice'

// LO QUE SE ELIGE EN APARIENCIA, y cómo se llama cada cambio cuando se guarda: «Tarjetas lisas, guardadas».

export type Entero = { [K in ClaveDelNegocio]: Required<DelNegocio>[K] }
/** Cuatro formas ya hechas. Sólo lo que no va como de fábrica. */
export const ESTILOS: readonly { id: string; nombre: string; p: DelNegocio }[] = [
  { id: 'casa', nombre: 'De siempre', p: {} },
  { id: 'papel', nombre: 'Papel', p: { paleta: 'humo', transparencia: 0, fondoIntensidad: 0.2, cifras: 'apilada' } },
  { id: 'vidrio', nombre: 'Vidrio', p: { paleta: 'cielo', transparencia: 0.7, fondoEstilo: 'seda' } },
  { id: 'noche', nombre: 'Noche', p: { tema: 'dark', paleta: 'brasa', transparencia: 0.55, fondoEstilo: 'aurora' } },
]
export const TARJETAS = [
  { value: '0', label: 'Lisas' },
  { value: '0.4', label: 'Vidrio' },
  { value: '0.7', label: 'Muy claras' },
] as const
/** Hasta aquí el fondo casi no tiene color: no importa el estilo. */
export const esLiso = (p: Pick<Entero, 'fondoIntensidad'>) => p.fondoIntensidad <= 0.3
const mismo = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** Todo lo que lleva un estilo: lo que no dice, como de fábrica. */
export const entero = (p: DelNegocio): Entero => ({ ...FABRICA, ...p })
export const cualEstilo = (p: Entero) => ESTILOS.findIndex((e) => mismo(entero(e.p), p))
export const cualesTarjetas = (p: Entero) => TARJETAS.reduce((a, b) => (Math.abs(Number(b.value) - p.transparencia) < Math.abs(Number(a.value) - p.transparencia) ? b : a))

/** Lo único que es sólo de este aparato. */
export const IGUALA = 'iguala'

/** `p`: como quedó. */
export function diceApariencia(que: string, p: Entero): Nombre {
  switch (que) {
    case IGUALA:
      return { listo: 'Este aparato quedó igual que los demás' }
    case 'vuelta':
      return { listo: 'Quedó como venía' }
    case 'estilo':
      return { que: `Estilo «${ESTILOS[cualEstilo(p)]?.nombre ?? 'El tuyo'}»` }
    case 'tema':
      return { que: p.tema === 'dark' ? 'Luz de noche' : 'Luz de día', dice: 'guardada' }
    case 'paleta':
      return { que: p.paleta ? `Color ${PALETAS[p.paleta].nombre.toLowerCase()}` : 'Cada pantalla con su color' }
    case 'tarjetas': {
      const { value, label } = cualesTarjetas(p)
      return { que: value === '0.4' ? 'Tarjetas de vidrio' : `Tarjetas ${label.toLowerCase()}`, dice: 'guardadas' }
    }
    case 'fondo':
      return { que: esLiso(p) ? 'Fondo liso' : `Fondo «${ESTILOS_DE_FONDO.find((e) => e.value === p.fondoEstilo)!.label}»` }
    case 'carta':
      return { que: p.colorCategoria ? 'Carta por colores' : 'Carta de un solo color', dice: 'guardada' }
    case 'cifras':
      return { que: `Números «${CIFRAS.find((c) => c.value === p.cifras)!.label}»`, dice: 'guardados' }
    case 'movimiento':
      return { que: { calma: 'Animación en calma', normal: 'Animación normal', viva: 'Animación viva' }[p.movimiento], dice: 'guardada' }
    default:
      return { que: 'El cambio' }
  }
}
