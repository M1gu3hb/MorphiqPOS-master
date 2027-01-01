import { DIAS, diceCuando, diceHoras, diceMinutos, FORMAS, formaPuesta } from '~/reservar/config-dice'
import type { Ajustes, Plano, Pregunta } from '~/reservar/datos/tipos'
import type { Guardado } from '~/portal/estilos'
import type { Nombre } from '~/ui/senal-dice'

import { diceCara, elQueCambio } from './portal-dice'

// CÓMO SE LLAMA CADA CAMBIO DE «RESERVAS EN LÍNEA» cuando se guarda, dicho con lo que quedó puesto.

export const PREGUNTAS: readonly { id: Pregunta; nombre: string }[] = [
  { id: 'ocasion', nombre: 'Qué celebran' },
  { id: 'alergias', nombre: 'Alergias' },
  { id: 'nota', nombre: 'Una nota' },
  { id: 'correo', nombre: 'Su correo' },
]
export const TEXTOS: readonly { id: keyof Ajustes['textos']; nombre: string; pista: string }[] = [
  { id: 'titulo', nombre: 'La primera pregunta', pista: '¿Cuántos vienen?' },
  { id: 'bienvenida', nombre: 'Al entrar', pista: 'Nada' },
  { id: 'gracias', nombre: 'Al terminar', pista: 'Tu mesa se guarda 15 minutos.' },
]
/** Lo de «Cara» lleva esto delante: ahí «forma» son las esquinas. */
export const DE_CARA = 'cara-'

const ELIGE: Record<Ajustes['elige'], string> = { mapa: 'Escogen su mesa', zona: 'Escogen sólo la zona', asignan: 'Tú los sientas' }

function diceSemana(antes: Ajustes, a: Ajustes): Nombre {
  const dias = DIAS.filter((_, d) => JSON.stringify(antes.semana[d]) !== JSON.stringify(a.semana[d]))
  return { que: dias.length === 1 ? `Horario del ${dias[0]}` : 'Horario de la semana' }
}
function diceMesas(antes: Ajustes, a: Ajustes, plano: Plano): Nombre {
  const zona = elQueCambio(antes.zonasFuera, a.zonasFuera)
  const id = zona ?? elQueCambio(antes.mesasFuera, a.mesasFuera) ?? ''
  const nombre = (zona ? plano.zonas : plano.mesas).find((x) => x.id === id)?.nombre ?? 'El mapa'
  const fuera = a.zonasFuera.includes(id) || a.mesasFuera.includes(id)
  return { que: `${/^\d/.test(nombre) ? `Mesa ${nombre}` : nombre}, ${fuera ? 'sólo en la puerta' : 'en línea'}` }
}

/** `deCasa`: la cara del portal, que es la que lleva mientras no tenga la suya. */
export function diceReservas(que: string, antes: Ajustes, a: Ajustes, plano: Plano, deCasa: Guardado): Nombre {
  if (que.startsWith(DE_CARA)) return a.cara ? (diceCara(que.slice(DE_CARA.length), antes.cara ?? deCasa, a.cara) ?? { que: 'El cambio' }) : { listo: 'Va como tu portal' }
  const regla = a.reglas.find((r) => r.id === que)
  if (regla) return { que: `Regla «${diceCuando(regla.cuando)}»`, dice: 'guardada' }
  const texto = TEXTOS.find((t) => t.id === que)
  if (texto) return { que: `Texto «${texto.nombre}»` }
  switch (que) {
    case 'forma':
      return { que: `Forma «${FORMAS.find((f) => f.id === formaPuesta(a)?.id)?.nombre ?? 'La tuya'}»`, dice: 'guardada' }
    case 'siempre':
      return { que: 'Lo que pides a todos' }
    case 'siFalto':
      return { que: 'Lo de quien ya faltó' }
    case 'nueva':
      return { que: 'Regla nueva', dice: 'guardada' }
    case 'quita':
      return { listo: 'Se quitó la regla' }
    case 'semana':
      return diceSemana(antes, a)
    case 'cerrados':
      return { que: 'Días que no abres', dice: 'guardados' }
    case 'dura':
      return { que: 'Lo que dura cada mesa' }
    case 'antes':
      return { que: 'Con cuánto tiempo se reserva' }
    case 'cada':
      return { que: `Una hora cada ${a.cada} min` }
    case 'elige':
      return { que: ELIGE[a.elige] }
    case 'mesas':
      return diceMesas(antes, a, plano)
    case 'enLinea':
      return { que: a.enLinea === 1 ? '1 lugar en línea' : `${a.enLinea} lugares en línea`, dice: a.enLinea === 1 ? 'guardado' : 'guardados' }
    case 'maxPersonas':
      return { que: a.maxPersonas === 1 ? 'Una persona por reserva' : `Hasta ${a.maxPersonas} personas por reserva` }
    case 'tolerancia':
      return { que: a.tolerancia ? `La mesa espera ${diceMinutos(a.tolerancia)}` : 'La mesa no espera' }
    case 'cancela':
      return { que: a.cancela.cobra ? `Cancelar es gratis hasta ${diceHoras(a.cancela.horas)} antes` : 'Cancelar siempre es gratis' }
    case 'preguntas': {
      const cual = elQueCambio(antes.preguntas, a.preguntas)
      return { que: `${cual && a.preguntas.includes(cual) ? 'Con' : 'Sin'} la pregunta «${PREGUNTAS.find((p) => p.id === cual)?.nombre ?? ''}»` }
    }
    default:
      return { que: 'El cambio' }
  }
}
