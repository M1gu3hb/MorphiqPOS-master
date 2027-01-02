// UNA IMAGEN, LIGERA PARA SUBIRSE. Cada lienzo sale en WebP y por debajo de lo que puede pesar. El navegador que no sabe hacer WebP regresa
// un PNG sin decirlo, diez veces más pesado: ahí todas van en `sinWebp`.

type Tipo = 'image/webp' | 'image/jpeg' | 'image/png'
/** `calidad`: de 0 a 1. `bytes`: lo más que puede pesar. */
export type PorSubir = Readonly<{ lienzo: HTMLCanvasElement; calidad: number; bytes: number }>

/** Cuánta calidad se le va quitando, y hasta dónde: con menos se ve mal, y entonces se achica. */
const BAJA = 0.14
const LA_MENOS = 0.45
const ACHICA = 0.8

const enBlob = (c: HTMLCanvasElement, tipo: Tipo, calidad: number) => new Promise<Blob>((listo, falla) => c.toBlob((b) => (b ? listo(b) : falla(new Error('No se pudo preparar la imagen'))), tipo, calidad))

function masChico(c: HTMLCanvasElement): HTMLCanvasElement {
  const d = document.createElement('canvas')
  d.width = Math.max(1, Math.round(c.width * ACHICA))
  d.height = Math.max(1, Math.round(c.height * ACHICA))
  const x = d.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  x.drawImage(c, 0, 0, d.width, d.height)
  return d
}

async function queQuepa({ lienzo, calidad, bytes }: PorSubir, tipo: Tipo): Promise<Blob> {
  let [c, q] = [lienzo, calidad]
  for (;;) {
    const b = await enBlob(c, tipo, q)
    if (b.size <= bytes || Math.max(c.width, c.height) < 16) return b
    if (tipo !== 'image/png' && q - BAJA >= LA_MENOS) q -= BAJA
    else c = masChico(c)
  }
}

export async function ligeras<K extends string>(cuales: Readonly<Record<K, PorSubir>>, sinWebp: 'image/jpeg' | 'image/png'): Promise<Readonly<Record<K, Blob>>> {
  const todas = Object.entries(cuales) as [K, PorSubir][]
  const [, primera] = todas[0]
  const tipo = (await enBlob(primera.lienzo, 'image/webp', primera.calidad)).type === 'image/webp' ? 'image/webp' : sinWebp
  return Object.fromEntries(await Promise.all(todas.map(async ([cual, una]) => [cual, await queQuepa(una, tipo)] as const))) as Record<K, Blob>
}
