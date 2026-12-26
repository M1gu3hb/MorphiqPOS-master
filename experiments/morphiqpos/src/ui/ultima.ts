// CÓMO SE VEÍA EL 3D LA ÚLTIMA VEZ. Al salir de una pantalla se guarda el lienzo de su 3D; al volver, si va a enseñar lo mismo y
// del mismo tamaño, su lugar ya está ocupado desde el primer cuadro y la viva dibuja encima sin que se note.

/** Cada una pesa lo que mide: con las más recientes basta para ir y volver. */
const CUANTAS = 3
const ultimas = new Map<string, HTMLCanvasElement>()

/** `como`: todo lo que decide cómo se ve (la pieza, lo que enseña y si es de noche). */
export function guardaUltima(como: string, lienzo: HTMLCanvasElement) {
  if (!lienzo.width || !lienzo.height) return
  ultimas.delete(como)
  ultimas.set(como, lienzo)
  if (ultimas.size > CUANTAS) ultimas.delete(ultimas.keys().next().value!)
}

/** Pinta en `lienzo` cómo se veía. `false`: no hay, o ya no se vería igual. */
export function ponUltima(como: string, lienzo: HTMLCanvasElement) {
  const de = ultimas.get(como)
  if (!de) return false
  // La misma cuenta que el tablero (maqueta/tablero.ts): si el tamaño cambió, brincaría.
  const k = Math.min(devicePixelRatio, 2)
  if (Math.floor(lienzo.clientWidth * k) !== de.width || Math.floor(lienzo.clientHeight * k) !== de.height) return false
  lienzo.width = de.width
  lienzo.height = de.height
  lienzo.getContext('2d')!.drawImage(de, 0, 0)
  return true
}

export const olvidaUltimas = () => ultimas.clear()

/** Cuando la pantalla ya se vio: lo pesado empieza después del primer cuadro. */
export const otroCuadro = () => new Promise<void>((va) => requestAnimationFrame(() => setTimeout(va)))
