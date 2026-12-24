// El color del código tiene que contrastar con el papel blanco: con menos de 5.5 a 1, muchas cámaras no lo leen con poca luz.
// El que no llega se oscurece sin cambiar de color.

const CONTRASTE_CODIGO = 5.5
const canal = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const partes = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const contraste = (rgb: readonly number[]) => {
  const [r, g, b] = rgb.map((v) => canal(v / 255))
  return 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05)
}
export function colorQueSeLee(hex: string): string {
  let rgb = /^#[0-9a-f]{6}$/i.test(hex) ? partes(hex) : [21, 20, 29]
  for (let i = 0; i < 60 && contraste(rgb) < CONTRASTE_CODIGO; i++) rgb = rgb.map((v) => v * 0.96)
  return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
}
export const seOscurece = (hex: string) => colorQueSeLee(hex).toLowerCase() !== hex.toLowerCase()
