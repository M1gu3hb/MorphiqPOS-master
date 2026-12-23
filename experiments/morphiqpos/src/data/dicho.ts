// Cómo se dice en voz alta lo que llega a cocina. Puras palabras: hablarlo es de sonido/voz.ts.

const LETRA = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte']
export const enLetra = (n: number) => LETRA[n] ?? String(n)

/** Lo que trae alergia se dice antes que cualquier platillo. */
export const ALERGIA = /alergi/i
const mayuscula = (t: string) => `${t[0]?.toUpperCase() ?? ''}${t.slice(1)}`
const minuscula = (t: string) => `${t[0]?.toLowerCase() ?? ''}${t.slice(1)}`
/** «Mesa 7» se oye «Mesa siete»; una con nombre propio, tal cual. */
const lugar = (nombre: string) => nombre.replace(/^(\S+) (\d+)$/, (_, que: string, n: string) => `${que} ${enLetra(Number(n))}`)

export type Dicho = Readonly<{ cuantos: number; nombre: string; detalle?: string }>

/** «Mesa siete. Arrachera, sin cebolla. Dos de tacos de rib eye.» */
export function comoSeDice(mesa: string, cosas: readonly Dicho[]): string {
  const partes = (d: Dicho) => (d.detalle ?? '').split(' · ').map((x) => x.replace(/[«»]/g, '').trim()).filter(Boolean)
  const alergias = [...new Set(cosas.flatMap(partes).filter((x) => ALERGIA.test(x)))]
  const suyo = cosas.filter((d) => d.cuantos > 0).map((d) => [d.cuantos === 1 ? mayuscula(d.nombre) : `${mayuscula(enLetra(d.cuantos))} de ${minuscula(d.nombre)}`, ...partes(d).filter((x) => !ALERGIA.test(x)).map(minuscula)].join(', '))
  return `${[lugar(mesa), ...alergias.map(mayuscula), ...suyo].join('. ')}.`
}
