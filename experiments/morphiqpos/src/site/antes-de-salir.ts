// Una pantalla puede pedir que se pregunte antes de irse de ella (Cobrar, con una tarjeta en la terminal). El que cambia de
// pantalla (site/router.tsx) y el que cierra la sesión (site/herramientas.tsx) pasan por aquí.

type Pregunta = (seguir: () => void) => void
let pregunta: Pregunta | null = null

/** Desde ahora se pregunta con `p`, que recibe cómo seguir. Devuelve cómo dejar de preguntar. */
export function preguntarAntes(p: Pregunta): () => void {
  pregunta = p
  return () => {
    if (pregunta === p) pregunta = null
  }
}

/** ¿Alguien quiere preguntar? Entonces pregunta, y `seguir` queda en sus manos: al seguir ya no se vuelve a preguntar. */
export function preguntaAntes(seguir: () => void): boolean {
  if (!pregunta) return false
  pregunta(() => {
    pregunta = null
    seguir()
  })
  return true
}
