// Aparte de `viva.ts` para poder preguntar antes de descargar el 3D: un equipo sin tarjeta de video no lo baja.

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
