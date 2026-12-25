import { enHora } from './datos/fechas'
import type { Casa, Centavos, Estado, Min, No, Pide, PorqueNo } from './datos/tipos'

// LO QUE LA PÁGINA DICE. Corto, y sólo lo que la persona no puede ver por sí misma.

export const diceHora = (min: Min) => enHora(min)
export const dicePersonas = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`
export const pesos = (c: Centavos) => (c / 100).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: c % 100 ? 2 : 0 })
const horas = (n: number) => (n === 1 ? '1 hora' : n >= 48 && n % 24 === 0 ? `${n / 24} días` : `${n} horas`)

/** Lo que se le va a pedir, antes de confirmar. `null`: nada. `tarde`: a esa hora ya no se cancela gratis. */
export function diceTrato(p: Pide, gratisHasta: number | null, tarde = false): string | null {
  const dice = [
    p.cobro === 'anticipo' && `Se aparta con ${pesos(p.total)}. Se descuentan de tu cuenta.`,
    p.cobro === 'garantia' && `Dejas tu tarjeta en garantía. No se cobra nada hoy: sólo si no llegas${tarde ? ' o cancelas' : ''}, ${pesos(p.total)}.`,
    p.revisa && 'El restaurante te contesta si hay lugar.',
    p.cobro === 'anticipo' && tarde && 'Si cancelas, no se devuelve.',
    p.cobro !== 'nada' && gratisHasta !== null && !tarde && `Cancelas gratis hasta ${horas(gratisHasta)} antes.`,
  ].filter(Boolean)
  return dice.length ? dice.join(' ') : null
}

const NO: Readonly<Record<PorqueNo, string>> = {
  cerrada: 'Ahora no se puede reservar en línea.',
  datos: 'Algo no se entendió. Revisa lo que escribiste.',
  'dia-cerrado': 'A esa hora no abre.',
  'muy-pronto': 'Ya es muy tarde para apartar esa hora.',
  'muy-lejos': 'Esa fecha todavía no se abre.',
  lleno: 'Esa hora se acaba de llenar.',
  ganada: 'Alguien apartó esa mesa hace un momento.',
  ocupada: 'Esa mesa está ocupada a esa hora.',
  'no-cabe': 'No hay una mesa para tantas personas.',
  telefono: 'Revisa el número: son diez cifras.',
  'codigo-malo': 'Ese no es el código.',
  'codigo-vencido': 'Ese código ya no sirve. Pide otro.',
  'sin-comprobar': 'Falta comprobar tu teléfono.',
  espera: 'Espera un momento para volver a intentar.',
  robot: 'No pudimos comprobar tu navegador. Vuelve a intentar.',
  llama: 'Esta reserva se hace por teléfono con el restaurante.',
  'ya-tienes': 'Ya tienes una mesa a esa hora.',
  'no-encontrada': 'Esta reserva ya no está.',
  'ya-no-se-puede': 'Esta reserva ya no se puede cambiar aquí.',
  pago: 'El pago no pasó. Tu mesa sigue apartada unos minutos.',
  'sin-red': 'Sin internet. Lo que escribiste sigue aquí.',
  fallo: 'No se pudo. Vuelve a intentar.',
}
export const diceNo = (n: No) => NO[n.porque]

const TITULO: Readonly<Record<Estado, string>> = {
  'por-pagar': 'Tu mesa está apartada',
  'por-contestar': 'Falta que te contesten',
  confirmada: 'Ahí te esperamos',
  sentada: 'Buen provecho',
  'no-llego': 'No llegaste',
  cancelada: 'Reserva cancelada',
  rechazada: 'No hubo lugar',
  vencida: 'Se soltó tu mesa',
}
export const tituloDe = (e: Estado) => TITULO[e]

export const pregunta = (paso: 'personas' | 'dia' | 'hora' | 'lugar' | 'quien', c: Pick<Casa, 'elige' | 'textos'>) =>
  ({ personas: c.textos.titulo || '¿Cuántos vienen?', dia: '¿Qué día?', hora: '¿A qué hora?', lugar: c.elige === 'zona' ? '¿En qué parte?' : '¿En qué mesa?', quien: '¿A nombre de quién?' })[paso]

export const PIDE = { ocasion: '¿Qué celebran?', alergias: '¿Alguna alergia?', nota: 'Algo que debamos saber', correo: 'Tu correo' } as const
