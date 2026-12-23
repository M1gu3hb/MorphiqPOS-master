// El teléfono es del cliente: nunca suena, sólo se siente. Los mismos pesos del punto de venta (src/momentos.ts y
// sonido/tacto.ts), sin traerse su sonido ni su fondo.

const MOMENTOS = { opcion: 1, cantidad: 1, agregar: 2, quitar: 2, enviar: 2, llamada: 2, cuenta: 2, calificar: 2, listo: 3, error: 3 } as const
const PATRONES = { 1: 8, 2: 16, 3: [12, 60, 24] } as const

/** Pasó algo: vibra según su peso. Antes del primer toque o con la página oculta, nada. Nunca lanza. */
export function momento(id: keyof typeof MOMENTOS) {
  if (document.hidden || navigator.userActivation?.hasBeenActive === false) return
  const p = PATRONES[MOMENTOS[id]]
  navigator.vibrate?.(typeof p === 'number' ? p : [...p])
}
