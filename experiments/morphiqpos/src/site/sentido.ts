import type { RutaId } from './routes'

// Hacia dónde se va al cambiar de pantalla. No se siente igual entrar a un ajuste, regresar de él o brincar a otra sección:
//   entra      la pantalla nueva se abre desde donde se tocó, hacia adentro
//   regresa    lo contrario: se cierra y se vuelve a ver de dónde se venía
//   avanza     otra sección que está más adelante en la barra
//   retrocede  otra sección que está antes
// Atrás y adelante del navegador salen de aquí también: el sentido lo dan las dos pantallas, no el botón.

export type Sentido = 'entra' | 'regresa' | 'avanza' | 'retrocede'

const PORTADA: RutaId = 'configuracion'
/** Las que no se abren desde la portada de Configuración sino desde otra. */
const SE_ABRE_DESDE: Partial<Record<RutaId, RutaId>> = { codigos: 'portal-qr' }

/**
 * `fila`: las secciones, en el orden de la barra (`ORDEN_RUTAS`). Lo que no está ahí es un ajuste y se abre desde
 * Configuración; una pantalla nueva no tiene que anotarse. `vino`: desde dónde se abrió la que se deja, si fue desde otra parte.
 */
export function sentidoDe(de: RutaId, a: RutaId, fila: readonly RutaId[], vino: RutaId | null = null): Sentido {
  const esSeccion = (k: RutaId) => k === PORTADA || fila.includes(k)
  /** De la más cercana a la más lejana. */
  const arriba = (k: RutaId): RutaId[] => {
    if (esSeccion(k)) return []
    const p = SE_ABRE_DESDE[k] ?? PORTADA
    return [p, ...arriba(p)]
  }
  if (!esSeccion(de) && (a === vino || arriba(de).includes(a))) return 'regresa'
  if (!esSeccion(a)) return 'entra'
  const lugar = (k: RutaId): number => (esSeccion(k) ? (fila.includes(k) ? fila.indexOf(k) : fila.length) : lugar(arriba(k).at(-1)!))
  return lugar(a) < lugar(de) ? 'retrocede' : 'avanza'
}
