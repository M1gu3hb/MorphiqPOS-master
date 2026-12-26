import { VISTA } from '~/maqueta/cajones-lugares'
import { FORMAS_DE_VER, type FormaDeVer, type Vista } from '~/maqueta/cuenta-lugares'
import { QUIETAS } from '~/maqueta/quietas-sitios'
import type { Encuadre } from '~/maqueta/telefono-vivo'
import { anchoDe, PASE } from '~/pase/medidas'
import { porLlegar } from '~/site/por-llegar'
import type { Cocina } from '~/data/estaciones'

// LA IMAGEN FIJA DE CADA PIEZA EN 3D: su primer cuadro vivo, sin las letras del negocio, que cambian. La primera vez que se entra a
// una pantalla ocupa su lugar desde el primer cuadro, mientras la viva se baja y se arma; ésta se funde encima y la fija se quita.
// Las hace scripts/imagenes-quietas.mjs, del mismo código que la viva. Aquí, dónde va: la misma cuenta que hace su cámara.

type Medidas = Readonly<{ lienzo: HTMLElement; w: number; h: number; /** Lo suyo, sin lo que tapa el texto. */ suyo: number; de: (cual: string) => string }>
/** El centro de lo que mira la cámara, en px del lienzo, y cuántos px mide su unidad. */
type Donde = Readonly<{ x: number; y: number; u: number }>
/** `foto`: cuál, según lo que dice la hoja de estilos en su lienzo (`--ver`, `--de-cerca`). */
export type Quieta = Readonly<{ foto: (de: Medidas['de']) => string; donde: (m: Medidas) => Donde }>

const px = (m: Pick<Medidas, 'de'>, cual: string) => parseFloat(m.de(cual)) || 0
const conVista = (m: Medidas, { cabe }: Vista, baja = 0): Donde => ({ x: px(m, '--sangra') + px(m, '--corre') + m.suyo / 2, y: m.h / 2 + baja, u: m.h / Math.max(1, (cabe * m.h) / m.suyo) })

export const formaDeVer = (dicho: string): FormaDeVer => (dicho in FORMAS_DE_VER ? (dicho as FormaDeVer) : 'larga')
/** Las que van en la mesa: la cuenta, la báscula, la campana y el archivo. Su foto depende de la forma de la pantalla. */
export const enLaMesa = (pieza: 'cuenta' | 'bascula' | 'campana' | 'archivo'): Quieta => ({ foto: (de) => `${pieza}-${formaDeVer(de('--ver'))}`, donde: (m) => conVista(m, FORMAS_DE_VER[formaDeVer(m.de('--ver'))].vista, px(m, '--baja')) })
/** Con más de las que hay en foto, la de más. */
export const deCajas = (cuantas: number): Quieta => ({ foto: () => `cajas-${Math.min(4, Math.max(1, cuantas))}`, donde: (m) => conVista(m, VISTA) })
/** Más angosto que esto, la cámara se hace para atrás (maqueta/fachada-viva.ts). */
const FORMA_FACHADA = 1.5
export const deFachada = (paleta: string): Quieta => ({ foto: () => `fachada-${paleta}`, donde: (m) => ({ x: m.w / 2, y: m.h / 2, u: m.h / Math.max(1, (FORMA_FACHADA * m.h) / m.w) }) })
/** El encuadre de «Estaciones», con la primera elegida (pase/pase-viva.ts). */
export const dePase = (cuantas: number, conPlatillos: boolean): Quieta | null =>
  cuantas < 1 || cuantas > 4 ? null : {
    foto: (de) => `pase-${cuantas}${conPlatillos ? '-carta' : ''}${px({ de }, '--de-cerca') ? '-cerca' : ''}`,
    donde: (m) => {
      const cerca = !!px(m, '--de-cerca')
      const abarca = cerca ? Math.max(4.9, anchoDe(cuantas) + 0.9) : PASE.ancho + 1.5
      const u = m.h / Math.max(cerca ? 5.9 : 5.95, (abarca * m.h) / m.w)
      return { x: m.w / 2, y: m.h / 2, u }
    },
  }
/** Con la carta de ejemplo, con sus platillos; con la del negocio, los carriles solos. */
export const dePaseDe = ({ estaciones, partes }: Pick<Cocina, 'estaciones' | 'partes'>) => dePase(estaciones.length, estaciones.length === 3 && !partes)
const SIN_COLUMNA = () => ({ x: 0, ancho: 0 })
export const deTelefono = (paleta: string, e: Encuadre, columna: (lienzo: HTMLElement) => { x: number; ancho: number } = SIN_COLUMNA): Quieta => ({
  foto: () => `telefono-${paleta}${e.solo ? '-solo' : ''}`,
  donde: (m) => {
    const { x, ancho } = columna(m.lienzo)
    return { x: m.w / 2 + x + e.x * (ancho || m.w), y: m.h / 2 + (e.y + (e.corre ?? 0)) * m.h, u: m.h / Math.max(e.alto, ((e.ancho ?? 0) * m.h) / m.w) }
  },
})

export function medidasDe(lienzo: HTMLElement): Medidas {
  const { clientWidth: w, clientHeight: h } = lienzo
  const estilo = getComputedStyle(lienzo)
  const de = (cual: string) => estilo.getPropertyValue(cual).trim()
  return { lienzo, w, h, de, suyo: Math.min(w, lienzo.parentElement?.clientWidth ?? w) - (parseFloat(de('--sangra')) || 0) }
}

const direccion = (cual: string, noche: boolean) => `/morphiqpos/assets/quietas/${cual}-${noche ? 'noche' : 'dia'}.webp`

const traidas = new Map<string, Promise<HTMLImageElement>>()
const listas = new Map<string, HTMLImageElement>()
/** Trae la foto y la deja lista para pintarse. Si no llega, la pieza sale como antes: cuando ya se armó. */
function trae(de: string) {
  const ya = traidas.get(de)
  if (ya) return ya
  const img = new Image()
  img.src = de
  const viene = img.decode().then(() => (listas.set(de, img), img))
  traidas.set(de, viene)
  viene.catch(() => traidas.delete(de))
  return viene
}
/** Las baja en un rato libre, sin abrirlas: abierta, cada una ocupa varios megas. */
export function bajaFotos(cuales: readonly (Quieta | null)[], noche: boolean, forma: FormaDeVer) {
  const de = (cual: string) => (cual === '--ver' ? forma : cual === '--de-cerca' && forma === 'cerca' ? '1' : '')
  for (const q of cuales) if (q) new Image().src = direccion(q.foto(de), noche)
}

function pinta(en: HTMLCanvasElement, foto: HTMLImageElement, cual: string, { x, y, u }: Donde, m: Medidas) {
  const [cx, cy, suya] = QUIETAS[cual]!
  const k = Math.min(devicePixelRatio, 2)
  en.width = Math.floor(m.w * k)
  en.height = Math.floor(m.h * k)
  const c = en.getContext('2d')!
  c.imageSmoothingQuality = 'high'
  const de = (u / suya) * k
  c.drawImage(foto, x * k - cx * de, y * k - cy * de, foto.naturalWidth * de, foto.naturalHeight * de)
}

/**
 * Pone la foto debajo de ese lienzo, en otro igual a él: la hoja de estilos lo acomoda como al suyo. Regresa con qué quitarla.
 * El cruce de las dos pantallas la espera un momento (site/paso.ts).
 */
export function ponQuieta(lienzo: HTMLCanvasElement, quieta: Quieta, noche: boolean): () => void {
  const m = medidasDe(lienzo)
  const cual = quieta.foto(m.de)
  if (!QUIETAS[cual] || !m.w || !m.h) return () => {}
  const gemelo = lienzo.cloneNode() as HTMLCanvasElement
  gemelo.removeAttribute('data-lista')
  gemelo.setAttribute('data-quieta', '')
  gemelo.setAttribute('aria-hidden', 'true')
  const pone = (foto: HTMLImageElement) => {
    pinta(gemelo, foto, cual, quieta.donde(m), m)
    lienzo.before(gemelo)
  }
  const de = direccion(cual, noche)
  const ya = listas.get(de)
  let sigue = true
  if (ya) pone(ya)
  else {
    const llego = porLlegar()
    trae(de).then((foto) => sigue && lienzo.isConnected && pone(foto), () => {}).finally(llego)
  }
  return () => {
    sigue = false
    gemelo.remove()
  }
}
