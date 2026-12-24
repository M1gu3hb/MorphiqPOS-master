// LO QUE DICE LA CAMPANA (P11): quién se entera y quién va si nadie va. Sin 3D: la versión ligera usa lo mismo.

export type GafeteGrande = Readonly<{ nombre: string; abajo?: string; color: string }>
export type ConCampana = Readonly<{
  /** Nulo: no se avisa. */
  quien: GafeteGrande | null
  sube: GafeteGrande | null
  /** Con cada toque suma uno: suena otra vez. */
  toque: number
}>
export const GAFETE_GRANDE = { ancho: 780, alto: 540 } as const

export function pintaGafeteGrande(c: CanvasRenderingContext2D, { nombre, abajo, color }: GafeteGrande) {
  const { ancho, alto } = GAFETE_GRANDE
  c.fillStyle = '#fffdf8'
  c.fillRect(0, 0, ancho, alto)
  c.fillStyle = color
  c.fillRect(0, 0, ancho, 150)
  c.fillStyle = '#ffffff'
  c.beginPath()
  c.roundRect(ancho / 2 - 80, 52, 160, 44, 22)
  c.fill()
  c.fillStyle = '#17131f'
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  let talla = 142
  c.font = `500 ${talla}px Geist`
  const mide = c.measureText(nombre).width
  if (mide > ancho - 80) talla = Math.floor((talla * (ancho - 80)) / mide)
  c.font = `500 ${talla}px Geist`
  c.fillText(nombre, ancho / 2, abajo ? 340 : 392)
  if (!abajo) return
  c.globalAlpha = 0.68
  c.font = '500 74px Geist'
  c.fillText(abajo, ancho / 2, 452)
  c.globalAlpha = 1
}
