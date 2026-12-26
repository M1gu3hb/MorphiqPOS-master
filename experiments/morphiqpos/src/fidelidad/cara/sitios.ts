import type { Armado } from './estilos'

// DÓNDE VA CADA SELLO. La tarjeta mide 100 de ancho; todo se dice en esas unidades, así sirve igual para pintarlos, para perforar el
// material y para la imagen que va a las carteras.

export const ALTO = 100 / 1.586
export type Sitio = Readonly<{ x: number; y: number; r: number }>

/** `n` repartidos parejo entre `de` y `a`, en renglones que no pasen de `porFila`. */
function filas(n: number, { de, a, y, alto, porFila, max, suelta = 2.7 }: { de: number; a: number; y: number; alto: number; porFila: number; max: number; /** Lo más separados que quedan, en radios. */ suelta?: number }): readonly Sitio[] {
  const cuantas = Math.ceil(n / porFila)
  const enCada = Math.ceil(n / cuantas)
  const paso = (a - de) / enCada
  const r = Math.min(max, paso * 0.42, (alto / cuantas) * 0.44)
  const salto = Math.min(alto / cuantas, r * 2.5)
  const arriba = y - ((cuantas - 1) * salto) / 2
  // Con pocos, se juntan al centro en vez de quedar perdidos.
  const suelto = Math.min(enCada > 1 ? (a - de - 2 * r) / (enCada - 1) : 0, r * suelta)
  return Array.from({ length: n }, (_, i) => {
    const fila = Math.floor(i / enCada)
    const aqui = Math.min(enCada, n - fila * enCada)
    return { x: (de + a) / 2 + ((i % enCada) - (aqui - 1) / 2) * suelto, y: arriba + fila * salto, r }
  })
}
/** Lo mismo, empezando desde la izquierda. */
const alaIzquierda = (xs: readonly Sitio[], de: number) => {
  const corre = Math.min(...xs.map((s) => s.x - s.r)) - de
  const porFila = xs.filter((s) => s.y === xs[0].y).length
  return xs.map((s, i) => ({ ...s, x: xs[i % porFila].x - corre }))
}

export type Zona = Readonly<{ x: number; y: number; w: number; h: number }>
/** `n` sellos dentro de un rectángulo, en los renglones que los dejen más grandes. */
export function enZona({ x, y, w, h }: Zona, n: number, max = 6.6): readonly Sitio[] {
  const de = (f: number) => Math.min(w / Math.ceil(n / f), h / f)
  const renglones = [1, 2, 3, 4, 5].reduce((a, f) => (de(f) > de(a) ? f : a), 1)
  return filas(n, { de: x, a: x + w, y: y + h / 2, alto: h, porFila: Math.ceil(n / renglones), max })
}
export function sitios(acomodo: Armado, n: number): readonly Sitio[] {
  switch (acomodo) {
    case 'cristal':
      return alaIzquierda(filas(n, { de: 6, a: 94, y: n > 10 ? 36 : 37, alto: n > 10 ? 20 : 15, porFila: 10, max: 5.9 }), 6)
    case 'cartulina':
      return filas(n, { de: 9, a: 91, y: 34.5, alto: n <= 5 ? 20 : 27, porFila: n <= 5 ? 5 : n <= 8 ? 4 : n <= 12 ? 6 : 7, max: 7.4 })
    case 'placa':
      return alaIzquierda(filas(n, { de: 6, a: 94, y: n > 12 ? 12.6 : 10.4, alto: n > 12 ? 15 : 12, porFila: 12, max: 3.7, suelta: 3.6 }), 6)
    case 'postal':
      return alaIzquierda(filas(n, { de: 6, a: 94, y: 51, alto: 7, porFila: 20, max: 2.4 }), 6.4)
    case 'cartel':
      return alaIzquierda(filas(n, { de: 6, a: 50, y: n > 10 ? 35 : 33.5, alto: n > 10 ? 22 : 18, porFila: 5, max: 3.9 }), 6.4)
    case 'boleto':
      return alaIzquierda(filas(n, { de: 6, a: 68, y: n > 10 ? 43.5 : 45, alto: n > 10 ? 15 : 12, porFila: 10, max: 4 }), 6.6)
  }
}

export type Raya = Readonly<{ x: number; y: number; ancho: number; alto: number }>
/** Con puntos no hay sellos: en su lugar va una raya que se llena, con la marca de cada premio. */
export const RAYA: Record<Armado, Raya> = {
  cristal: { x: 6, y: 34, ancho: 88, alto: 7 },
  cartulina: { x: 14, y: 36, ancho: 72, alto: 5 },
  placa: { x: 6, y: 8, ancho: 88, alto: 5 },
  postal: { x: 6.4, y: 50, ancho: 87.2, alto: 2 },
  cartel: { x: 6.4, y: 31, ancho: 42, alto: 3.4 },
  boleto: { x: 6.6, y: 43, ancho: 58, alto: 4.4 },
}
/** Cuando se perfora, la raya es una fila de hoyitos. */
export const HOYITOS = 25
export const rayaEnZona = ({ x, y, w, h }: Zona): Raya => ({ x, y: y + h / 2 - 2.6, ancho: w, alto: 5.2 })
export const puntosDeRaya = ({ x, y, ancho, alto }: Raya, n: number): readonly Sitio[] => {
  const paso = ancho / HOYITOS
  return Array.from({ length: Math.round(n * HOYITOS) }, (_, i) => ({ x: x + (i + 0.5) * paso, y: y + alto / 2, r: Math.min(alto / 2, paso * 0.34) }))
}
