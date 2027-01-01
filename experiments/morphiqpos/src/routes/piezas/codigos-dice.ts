import { colorQueSeLee } from '~/data/color-codigo'
import type { DisenoCodigo, Punto } from '~/data/codigos'
import { COLOR_DE_CASA } from '~/portal/disenos'
import type { Nombre } from '~/ui/senal-dice'

// CÓMO PUEDE IR EL CÓDIGO DE LAS MESAS, y cómo se llama cada cambio cuando se guarda: «Código redondo, guardado».

export const SUGERIDOS: readonly { hex: string; nombre: string }[] = [
  { hex: '#15141d', nombre: 'Negro' },
  { hex: colorQueSeLee(COLOR_DE_CASA), nombre: 'El del negocio' },
  { hex: '#7a2233', nombre: 'Vino' },
  { hex: '#14532d', nombre: 'Verde botella' },
  { hex: '#1f4fb8', nombre: 'Azul' },
]
type Forma = { id: string; punto: Punto; logo: boolean; nombre: string; dice: string }
export const FORMAS: readonly Forma[] = [
  { id: 'cuadro', punto: 'cuadro', logo: false, nombre: 'Cuadros', dice: 'Código de cuadros' },
  { id: 'redondo', punto: 'redondo', logo: false, nombre: 'Redondo', dice: 'Código redondo' },
  { id: 'cuadro-logo', punto: 'cuadro', logo: true, nombre: 'Cuadros con tu inicial', dice: 'Cuadros con tu inicial' },
  { id: 'redondo-logo', punto: 'redondo', logo: true, nombre: 'Redondo con tu inicial', dice: 'Redondo con tu inicial' },
]
export const formaDe = (d: DisenoCodigo) => FORMAS.find((f) => f.punto === d.punto && f.logo === d.logo)!

/** `textos`: lo que va escrito junto al código. */
export function diceCodigos(que: string, antes: DisenoCodigo, d: DisenoCodigo, textos: Readonly<Record<'negocio' | 'escanea', string>>): Nombre {
  if (que === 'color') {
    const suyo = SUGERIDOS.find((s) => s.hex === d.color)
    return { que: suyo?.nombre === 'El del negocio' ? 'El color del negocio' : suyo ? `Color ${suyo.nombre.toLowerCase()}` : 'Tu color' }
  }
  if (que === 'forma') return { que: formaDe(d).dice, dice: d.logo && d.punto === 'cuadro' ? 'guardados' : 'guardado' }
  if (que === 'mide') return { que: `Código de ${d.mide} cm` }
  const cual = antes.negocio === d.negocio ? 'escanea' : 'negocio'
  return { que: `${d[cual] ? 'Con' : 'Sin'} «${textos[cual]}»` }
}
/** Sólo en lo que `x` es distinto de `de`. */
export const loDistinto = (x: DisenoCodigo, de: DisenoCodigo): Partial<DisenoCodigo> => Object.fromEntries(Object.entries(x).filter(([k, v]) => v !== de[k as keyof DisenoCodigo]))
