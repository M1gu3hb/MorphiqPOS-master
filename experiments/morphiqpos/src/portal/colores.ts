// EL COLOR QUE SIEMPRE SE LEE. El negocio elige un color y de ahí salen todos los del portal: el fondo, la tarjeta, el
// botón y sus letras, de día y de noche. Si con ese color algo no se leería, se aclara o se oscurece solo, sin cambiarle el
// tono: nadie puede dejar el portal ilegible. Se trabaja en OKLCH porque ahí «más claro» se ve más claro en cualquier tono.

export type Hex = `#${string}`
export type Tema = 'light' | 'dark'

/** Lo que usa la hoja de estilos del portal. */
export type ColoresDelPortal = {
  /** La tarjeta y el fondo van de uno al otro. */
  de: Hex
  a: Hex
  /** El color elegido, tal cual: el botón que ya tiene algo, la silla propia. Sólo se mueve si ninguna letra se leería encima. */
  punto: Hex
  /** Las letras encima del color fuerte. */
  sobrePunto: Hex
  /** El aro del botón. Si el color ya se distingue de todo fondo es el mismo; si no (un amarillo de día), uno que sí. */
  filo: Hex
  /** El color como letra, encima del papel, de la tarjeta y del fondo. */
  letra: Hex
  /** Las letras de siempre encima de la tarjeta. */
  tinta: Hex
  papel: Hex
  /** Algo se tuvo que aclarar u oscurecer para que se lea o se distinga. */
  ajustado: boolean
}

export const esHex = (x: unknown): x is Hex => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)

type Rgb = readonly [number, number, number]
type Lch = readonly [luz: number, croma: number, tono: number]

const lineal = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const gama = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const deHex = (h: Hex): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as Rgb
const aHex = (c: Rgb): Hex => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`

export function aLch(h: Hex): Lch {
  const [r, g, b] = deHex(h).map(lineal) as unknown as Rgb
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const [L, A, B] = [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
  return [L, Math.hypot(A, B), Math.atan2(B, A)]
}
function aLineal([L, C, h]: Lch): Rgb {
  const [A, B] = [C * Math.cos(h), C * Math.sin(h)]
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}
/** Si ese color no cabe en la pantalla, se le baja lo intenso, no el tono. */
export function deLch([L, C, h]: Lch): Hex {
  let c = C
  for (let i = 0; i < 40; i++) {
    const v = aLineal([L, c, h])
    if (v.every((x) => x >= -0.0005 && x <= 1.0005)) return aHex(v.map((x) => gama(Math.max(0, x))) as unknown as Rgb)
    c *= 0.92
  }
  return aHex(aLineal([L, 0, h]).map((x) => gama(Math.max(0, x))) as unknown as Rgb)
}

const luminancia = (h: Hex) => {
  const [r, g, b] = deHex(h).map(lineal) as unknown as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contraste(a: Hex, b: Hex) {
  const [x, y] = [luminancia(a), luminancia(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Lo que pide la norma para letras chicas (4.5) y un poco más, porque el fondo va en degradado. */
export const SE_LEE = 4.6
/** Para que un botón se distinga de su fondo (3). */
export const SE_VE = 3.05
export const TINTA: Record<Tema, Hex> = { light: '#15161c', dark: '#f8f0e8' }
/** El fondo «Papel»: siempre el mismo crema, sea cual sea el color. */
export const PAPEL_CREMA: Record<Tema, Hex> = { light: '#f8f2e6', dark: '#1a1511' }
/** El fondo «De noche». */
export const PAPEL_NOCHE: Hex = '#131110'
export const CLARO: Hex = '#ffffff'
const OSCURO: Hex = '#15161c'

const PASO = 0.01
/** Lo mueve poco a poco hacia claro u oscuro, hasta que cumpla. `primero`: si ése ya cumple, no se mueve nada. */
function mueve([L, C, h]: Lch, hacia: 1 | -1, cumple: (x: Hex) => boolean, primero?: Hex): Hex {
  if (primero && cumple(primero)) return primero
  for (let l = L; l >= 0 && l <= 1; l += PASO * hacia) {
    const x = deLch([l, C, h])
    if (cumple(x)) return x
  }
  return hacia === 1 ? CLARO : OSCURO
}

export function coloresDe(elegido: Hex, tema: Tema): ColoresDelPortal {
  const [L, C, h] = aLch(elegido)
  const noche = tema === 'dark'
  // Un gris se queda gris; un color vivo se suaviza en lo grande para que la comida y las letras manden.
  const papel = deLch(noche ? [0.185, Math.min(C, 0.012), h] : [0.982, Math.min(C, 0.008), h])
  const de = deLch(noche ? [0.31, Math.min(C * 0.55, 0.075), h] : [0.945, Math.min(C * 0.45, 0.055), h])
  const a = deLch(noche ? [0.4, Math.min(C * 0.8, 0.115), h] : [0.83, Math.min(C * 0.85, 0.125), h])
  const fondos = [papel, PAPEL_CREMA[tema], ...(noche ? [PAPEL_NOCHE] : []), de, a]
  const hacia = noche ? 1 : -1
  const conLetras = (x: Hex) => Math.max(contraste(x, CLARO), contraste(x, OSCURO)) >= SE_LEE
  const punto = conLetras(elegido) ? (elegido.toLowerCase() as Hex) : mueve([L, C, h], hacia, conLetras)
  const sobrePunto = contraste(punto, CLARO) >= SE_LEE ? CLARO : OSCURO
  const filo = mueve([L, C, h], hacia, (x) => fondos.every((f) => contraste(x, f) >= SE_VE), punto)
  const letra = mueve([L, C, h], hacia, (x) => fondos.every((f) => contraste(x, f) >= SE_LEE), punto)
  return { de, a, punto, sobrePunto, filo, letra, tinta: TINTA[tema], papel, ajustado: filo !== punto || punto !== elegido.toLowerCase() }
}

/** El color que el negocio le puso a una sección, con la misma protección. Se ponen en la sección, encima de las de `tokens.ts`. */
export function varsDeSeccion(elegido: Hex, tema: Tema) {
  const c = coloresDe(elegido, tema)
  return { '--a-cat-de': c.de, '--a-cat-a': c.a, '--a-cat-punto': c.punto, '--a-cat-tinta': c.tinta, '--p-sobre-punto': c.sobrePunto, '--p-filo': c.filo, '--p-letra': c.letra }
}
