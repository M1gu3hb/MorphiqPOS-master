// LO QUE DICE EL ARCHIVO (P12): cada carpeta con su nombre y cuántos trae. Sin 3D: la versión ligera usa lo mismo.

/** `dentro` se asoma, `sube` se lee completa, `fuera` está recargada enfrente: es lo que se va. */
export type Carpeta = Readonly<{ id: string; nombre: string; cuantos: string; color: string; donde: 'dentro' | 'sube' | 'fuera' }>
export type ConArchivo = Readonly<{ carpetas: readonly Carpeta[]; /** Con cada uno, la que está arriba da un salto. */ toque: number }>
export const CARPETA = { ancho: 860, alto: 560, ceja: 104, anchoCeja: 330 } as const
/** Lo más que cabe en la caja. */
export const CABEN = 7
export const COLORES = { carta: '#f0b95a', clientes: '#8fb8e8', ventas: '#ef8f6b', abiertas: '#f3a98d', cortes: '#d9785a', mesas: '#a9cf9a', equipo: '#c7a9e6', nuevos: '#8fd0a4', cambian: '#f0b95a', iguales: '#cdc6d6', todo: '#f0b95a' } as const
/** En qué lugar de los tres va su ceja, para que no se tapen. */
export const cejaDe = (i: number) => (i % 3) * ((CARPETA.ancho - CARPETA.anchoCeja) / 2)

function cabe(c: CanvasRenderingContext2D, texto: string, talla: number, ancho: number) {
  c.font = `500 ${talla}px Geist`
  const mide = c.measureText(texto).width
  if (mide > ancho) c.font = `500 ${Math.floor((talla * ancho) / mide)}px Geist`
}
/** La carpeta de frente: la ceja con su nombre arriba y, en la hoja, cuántos son. */
export function pintaCarpeta(c: CanvasRenderingContext2D, { nombre, cuantos, color }: Carpeta, i: number) {
  const { ancho, alto, ceja, anchoCeja } = CARPETA
  const x = cejaDe(i)
  c.clearRect(0, 0, ancho, alto)
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, 0, anchoCeja, ceja * 2, 26)
  c.roundRect(0, ceja, ancho, alto - ceja, 26)
  c.fill()
  c.fillStyle = 'rgb(255 255 255 / .5)'
  c.fillRect(26, ceja, ancho - 52, 3)
  c.fillStyle = '#17131f'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  cabe(c, nombre, 58, anchoCeja - 44)
  c.fillText(nombre, x + anchoCeja / 2, ceja / 2 + 6)
  c.textAlign = 'left'
  cabe(c, cuantos, 216, ancho - 100)
  c.fillText(cuantos, 48, ceja + 172)
}
