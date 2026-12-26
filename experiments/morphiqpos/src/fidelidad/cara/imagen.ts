// LAS IMÁGENES DEL NEGOCIO, del tamaño justo: la foto llena la tarjeta; el logo se achica sin recortarlo y conserva su transparencia.

const FOTO = { w: 1200, h: 757 } as const
const LOGO = { w: 720, h: 300 } as const

async function lienzo(f: File, mide: (w: number, h: number) => { w: number; h: number; k: number }) {
  const img = await createImageBitmap(f)
  const { w, h, k } = mide(img.width, img.height)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k)
  img.close()
  return c.toDataURL('image/webp', 0.82)
}
export const fotoDeCara = (f: File) => lienzo(f, (w, h) => ({ ...FOTO, k: Math.max(FOTO.w / w, FOTO.h / h) }))
export const logoDeCara = (f: File) =>
  lienzo(f, (w, h) => {
    const k = Math.min(1, LOGO.w / w, LOGO.h / h)
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), k }
  })
