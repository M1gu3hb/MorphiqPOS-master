/** Desde el último toque hasta que lo ajeno puede moverse (ms). */
const SUELTO = 1200

/**
 * Si alguien tiene el dedo puesto o acaba de soltar. Sólo cuentan los toques de verdad: al abrirse, los menús de vidrio mandan un
 * `pointerdown` suyo cuando el dedo ya se levantó, y nadie manda el que lo suelta.
 */
export function dedo(ahora = () => performance.now()) {
  let abajo = false
  let ultimo = -SUELTO
  let regreso = -SUELTO
  let toques = 0
  return {
    toca(e: Pick<Event, 'type' | 'isTrusted'>) {
      if (!e.isTrusted) return
      abajo = e.type === 'pointerdown'
      ultimo = ahora()
      toques++
    },
    /** Se fue a otra ventana con el dedo puesto: ya no se sabrá cuándo lo suelta. */
    suelta: () => {
      abajo = false
      regreso = ahora()
    },
    puesto: () => abajo || ahora() - ultimo < SUELTO,
    /** Cuánto lleva sin que nadie la toque ni regrese a ella (ms). */
    quieta: () => ahora() - Math.max(ultimo, regreso),
    /** Cuántos van: con eso se le dice al servidor si alguien está usando la pantalla. */
    toques: () => toques,
  }
}
