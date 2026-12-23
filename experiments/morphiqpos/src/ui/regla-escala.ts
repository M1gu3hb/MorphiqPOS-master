// La cuenta de la regla sin fin (ui/regla-sin-fin.tsx): qué rayas se ven según qué tan lejos se mira y cómo avanza según
// la prisa del dedo. Aparte y sin pantalla, para poder probarla.

/** Lo que mide un paso, mirando de cerca (px): más junto donde hay poco lugar, para que siempre quepa un número a cada lado. */
export const pxPaso = (ancho: number) => Math.min(8, Math.max(6.5, ancho / 26))
/** Hasta aquí (px por segundo) el dedo va despacio: una raya, un paso. */
const DESPACIO = 300
/** Lo más lejos que se mira con el dedo: cada raya vale cien veces más. */
const LEJOS = 100

/** Cuánto se aleja la vista con esa prisa: 1 es de cerca. Siempre crece, sin escalones. */
export const alejado = (pxPorSegundo: number) => Math.min(LEJOS, 1 + Math.max(0, (Math.abs(pxPorSegundo) - DESPACIO) / DESPACIO) ** 2)

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Cada cuánto hay una raya, de fina a gruesa: 1, 2, 10, 20, 100… pasos. Cada una cae siempre sobre una de la anterior. */
const nivel = (i: number) => 10 ** Math.floor(i / 2) * (i % 2 ? 2 : 1)

/** Las rayas más finas que se alcanzan a ver (en pasos), con esa lejanía. */
export function rayaFina(lejos: number) {
  let i = 0
  while (nivel(i) / lejos < 0.86) i++
  return nivel(i)
}

/** Lo que mide de ancho un número con sus comas (px). A ojo y sin medir nada: se pregunta por cada raya en cada cuadro. */
const mide = (valor: number) => {
  const cifras = String(valor).length
  return (cifras + Math.floor((cifras - 1) / 3) * 0.5) * 6.6
}
/** Un número que se saldría por la orilla no se lee a medias: se apaga antes de cortarse. */
const cabe = (valor: number, px: number, ancho: number) => suave(-6, 2, ancho / 2 - Math.abs(px) - mide(valor) / 2)

export type Raya = Readonly<{ valor: number; px: number; alto: number; ve: number; rotulo: number }>

/**
 * Las rayas que caben en `ancho` con `x` bajo la marca. `alto` y `ve` van de 0 a 1 y cambian de a poco: al alejarse, las finas
 * se encogen hasta irse y las gruesas toman su lugar. `rotulo` dice qué tanto se lee su número.
 */
export function rayas(x: number, ancho: number, lejos: number, paso: number): Raya[] {
  const px = pxPaso(ancho)
  const porPx = (paso * lejos) / px
  // Se empieza por las que apenas se ven, para que nazcan y se vayan sin brincar.
  let i = 0
  while (nivel(i) / lejos < 0.5) i++
  const cada = nivel(i) * paso
  const media = ancho / 2 + 40
  const primera = Math.max(0, Math.ceil((x - media * porPx) / cada))
  const ultima = Math.floor((x + media * porPx) / cada)
  return Array.from({ length: Math.max(0, ultima - primera + 1) }, (_, k) => {
    const valor = (primera + k) * cada
    // De qué tan gruesa es: lo que hay entre ella y la siguiente de su tamaño.
    let g = i
    while (g < 24 && valor % (nivel(g + 1) * paso) === 0) g++
    const aire = (nivel(g) * paso) / porPx
    return { valor, px: (valor - x) / porPx, alto: 0.5 + 0.26 * suave(px, px * 9, aire), ve: suave(px * 0.5, px * 0.95, aire), rotulo: suave(48, 64, aire) * cabe(valor, (valor - x) / porPx, ancho) }
  })
}
