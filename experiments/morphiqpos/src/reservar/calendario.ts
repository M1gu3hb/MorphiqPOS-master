import { instanteDe } from './datos/fechas'
import type { Dia, Mia, Min } from './datos/tipos'

// LA CITA PARA SU CALENDARIO, en el formato que abren todos (iCalendar). Avisa dos horas antes.

const MINUTO = 60_000
const fecha = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')
const limpia = (t: string) => t.replace(/\\/g, '\\\\').replace(/[;,]/g, (x) => `\\${x}`).replace(/\r?\n/g, '\\n')
/** Ningún renglón pasa de 75 bytes: el que se pasa sigue abajo, con un espacio. */
function dobla(renglon: string): string {
  const mide = new TextEncoder()
  const partes: string[] = []
  let va = ''
  for (const letra of renglon) {
    if (mide.encode((partes.length ? ' ' : '') + va + letra).length > 74) {
      partes.push(va)
      va = ''
    }
    va += letra
  }
  return [...partes, va].join('\r\n ')
}

export function cita(r: Pick<Mia, 'folio' | 'personas'> & { dia: Dia; min: Min; dura: Min }, de: { nombre: string; domicilio: string; zona: string; enlace: string; ahora: number }): string {
  const empieza = instanteDe(r.dia, r.min, de.zona)
  const titulo = `Mesa para ${r.personas} en ${de.nombre}`
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MorphiqPOS//Reservaciones//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${r.folio}@reservaciones`, `DTSTAMP:${fecha(de.ahora)}`, `DTSTART:${fecha(empieza)}`, `DTEND:${fecha(empieza + r.dura * MINUTO)}`,
    `SUMMARY:${limpia(titulo)}`, `LOCATION:${limpia(de.domicilio)}`, `DESCRIPTION:${limpia(`Folio ${r.folio}. Para cambiarla o cancelarla: ${de.enlace}`)}`, `URL:${de.enlace}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT2H', `DESCRIPTION:${limpia(titulo)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].map(dobla).join('\r\n')
}
export function bajaCita(texto: string, nombre: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/calendar;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
