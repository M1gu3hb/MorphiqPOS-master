// Aparte del 3D para poder preguntar antes de descargarlo: un equipo sin tarjeta de video no lo baja.

/** Con «failIfMajorPerformanceCaveat» el navegador dice que no cuando la dibujaría a tirones, sin tarjeta. */
export const PIDE_3D: WebGLContextAttributes = { alpha: true, depth: true, stencil: false, antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true }

let sinTarjeta = false

/** Pide la tarjeta para ese lienzo. Si el equipo no tiene, no se le vuelve a preguntar hasta que se recargue la página. */
export function pideTarjeta(lienzo: HTMLCanvasElement): WebGL2RenderingContext | null {
  if (sinTarjeta) return null
  const context = lienzo.getContext('webgl2', PIDE_3D)
  sinTarjeta = context === null
  return context
}

type Apartada = Readonly<{ lienzo: HTMLCanvasElement; context: WebGL2RenderingContext }>
let apartada: Apartada | null = null

/** La tarjeta que comparte todo el 3D (maqueta/tablero.ts), en un lienzo que no se ve. `null`: este equipo no tiene. */
export function apartaTarjeta(): Apartada | null {
  if (apartada) return apartada
  const lienzo = document.createElement('canvas')
  const context = pideTarjeta(lienzo)
  if (context) apartada = { lienzo, context }
  return apartada
}
/** Se devolvió, o el navegador la quitó: la siguiente pide otra. */
export const olvidaTarjeta = () => void (apartada = null)
