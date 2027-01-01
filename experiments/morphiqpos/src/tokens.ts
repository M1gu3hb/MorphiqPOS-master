// MorphiqPOS · TODOS los tokens de diseño viven aquí: paletas, radios, desenfoques, sombras, resortes y
// niveles de movimiento. De este archivo salen las variables CSS (`tokensCss`, que app.tsx inyecta
// antes de pintar) y los números que usa el código (la malla del fondo, los resortes de los gestos).
// Para iterar el estilo se toca este archivo y nada más.

import { COLORES_DE_MENUS } from './data/menus/colores'

export type Tema = 'light' | 'dark'
export type Movimiento = 'calma' | 'normal' | 'viva'
export type PaletaId = 'lima' | 'electrico' | 'cielo' | 'brasa' | 'uva' | 'humo'

export type Paleta = {
  /**
   * Las cinco manchas de la malla: arriba-izquierda (la zona de luz, donde van los títulos),
   * arriba-derecha, abajo-derecha, abajo-izquierda y la que pasea por el centro.
   */
  malla: readonly [string, string, string, string, string]
  /** El papel: lo que se ve antes de que el gradiente llegue. */
  papel: string
  /** El acento de la pantalla y la tinta que se lee sobre él. */
  acento: string
  acentoTinta: string
  /** El color de las sombras largas (terna «r g b»): teñido, nunca negro puro. */
  sombra: string
}

// ─── Paletas ────────────────────────────────────────────────────────────────
// Claro: la primera mancha siempre es casi blanca (por ahí «entra la luz» y ahí viven los títulos).
// Oscuro cálido: carbón tibio con el matiz de la paleta como brasa de fondo; el acento es naranja en todas.

const NARANJA = '#ff8f45'

export const PALETAS: Record<PaletaId, { nombre: string; lema: string } & Record<Tema, Paleta>> = {
  lima: {
    nombre: 'Lima',
    lema: 'lima, blanco y lila',
    light: { malla: ['#fbffec', '#d4f55f', '#c7b4ff', '#ffd3ee', '#eeffb8'], papel: '#f6f7f1', acento: '#cdf24b', acentoTinta: '#1a1f08', sombra: '58 52 96' },
    dark: { malla: ['#17120e', '#46521a', '#32275c', '#5e2c12', '#262c10'], papel: '#15110e', acento: NARANJA, acentoTinta: '#221005', sombra: '0 0 0' },
  },
  electrico: {
    nombre: 'Eléctrico',
    lema: 'azul eléctrico y cielo',
    light: { malla: ['#f4f8ff', '#3f6dff', '#7fd0ff', '#dde8ff', '#6b98ff'], papel: '#f3f5fa', acento: '#2f5bff', acentoTinta: '#ffffff', sombra: '30 48 120' },
    dark: { malla: ['#14110f', '#1a2f72', '#103e58', '#532610', '#1c2646'], papel: '#131110', acento: NARANJA, acentoTinta: '#221005', sombra: '0 0 0' },
  },
  cielo: {
    nombre: 'Cielo',
    lema: 'cielo pastel y crema',
    light: { malla: ['#f9fbff', '#bcdfff', '#ffe8c2', '#ffd6be', '#e3f1ff'], papel: '#f6f6f3', acento: '#ffc48d', acentoTinta: '#2b1806', sombra: '70 70 100' },
    dark: { malla: ['#16120f', '#223a58', '#5e3d1c', '#6e311a', '#2c261d'], papel: '#15120f', acento: NARANJA, acentoTinta: '#221005', sombra: '0 0 0' },
  },
  brasa: {
    nombre: 'Brasa',
    lema: 'naranja, magenta y rosa',
    light: { malla: ['#fff4ea', '#ff9b3f', '#ff4d92', '#ffc3dc', '#ff7b5e'], papel: '#f8f4f1', acento: '#ff5a2e', acentoTinta: '#1f0c04', sombra: '120 40 60' },
    dark: { malla: ['#190f0b', '#8e3d0e', '#7c1942', '#3c1510', '#c4520f'], papel: '#170f0c', acento: NARANJA, acentoTinta: '#221005', sombra: '0 0 0' },
  },
  uva: {
    nombre: 'Uva',
    lema: 'morado y magenta',
    light: { malla: ['#f9f2ff', '#8b4fff', '#e052d9', '#ffbbe2', '#b190ff'], papel: '#f6f3f8', acento: '#7a3cf0', acentoTinta: '#ffffff', sombra: '80 40 130' },
    dark: { malla: ['#15100f', '#3d2180', '#6e1c62', '#5c2810', '#2c1a44'], papel: '#141010', acento: NARANJA, acentoTinta: '#221005', sombra: '0 0 0' },
  },
  humo: {
    nombre: 'Humo',
    lema: 'ahumado con brasa',
    light: { malla: ['#fcf7f1', '#ffb56d', '#f26d3c', '#f4e4d4', '#ffd8a6'], papel: '#f7f4f0', acento: '#f0642f', acentoTinta: '#1f0c04', sombra: '110 60 30' },
    dark: { malla: ['#14100d', '#60300e', '#2c1e15', '#8e420f', '#3c2617'], papel: '#130f0d', acento: NARANJA, acentoTinta: '#221005', sombra: '0 0 0' },
  },
}

export const PALETA_IDS = Object.keys(PALETAS) as PaletaId[]

// ─── La maqueta del negocio ─────────────────────────────────────────────────
// De qué color va el restaurante en miniatura (Configuración). Con una paleta fija, el local entero la toma; sin ella
// lleva los de MorphiqPOS. El letrero siempre es oscuro: ahí el logo se lee.

export type TonoMaqueta = { letrero: string; zoclo: string; silla: string; cocina: string; pintura: string; mandiles: readonly [string, string, string] }

export const TONOS_MAQUETA: Record<PaletaId | 'morphiq', TonoMaqueta> = {
  morphiq: { letrero: '#17131f', zoclo: '#2f6f6a', silla: '#f2743a', cocina: '#c9643a', pintura: '#7a3cf0', mandiles: ['#17131f', '#f2743a', '#2f5bff'] },
  lima: { letrero: '#1f4a2e', zoclo: '#8fb52a', silla: '#f3c231', cocina: '#5f8a3a', pintura: '#cdf24b', mandiles: ['#1f4a2e', '#f3c231', '#b79bff'] },
  electrico: { letrero: '#101b46', zoclo: '#2447c9', silla: '#ffb23e', cocina: '#3f6dff', pintura: '#2f5bff', mandiles: ['#101b46', '#ffb23e', '#7fd0ff'] },
  cielo: { letrero: '#23384f', zoclo: '#7fb4e0', silla: '#ff9d6b', cocina: '#e08a5c', pintura: '#9fcdf5', mandiles: ['#23384f', '#ff9d6b', '#ffe0a8'] },
  brasa: { letrero: '#2a0c14', zoclo: '#c22a63', silla: '#ff7a2f', cocina: '#a3283c', pintura: '#ff4d92', mandiles: ['#2a0c14', '#ff7a2f', '#c22a63'] },
  uva: { letrero: '#23104a', zoclo: '#6a35d4', silla: '#e052d9', cocina: '#a83a9c', pintura: '#8b4fff', mandiles: ['#23104a', '#e052d9', '#ffbbe2'] },
  humo: { letrero: '#2b1a10', zoclo: '#8a4a26', silla: '#f0a04a', cocina: '#b5522a', pintura: '#f0642f', mandiles: ['#2b1a10', '#f0642f', '#f4e4d4'] },
}

/** La imagen de la maqueta con esos colores: lo que se ve antes del 3D, o en su lugar. */
export const imagenMaqueta = (paleta: PaletaId | null, tema: Tema) => `/morphiqpos/assets/maqueta/${paleta ?? 'morphiq'}-${tema === 'dark' ? 'noche' : 'dia'}.webp`

/** La fachada de «El negocio» con esos colores y sin letras: en la versión ligera se pintan encima. */
export const imagenFachada = (paleta: PaletaId | null, tema: Tema) => `/morphiqpos/assets/fachada/${paleta ?? 'morphiq'}-${tema === 'dark' ? 'noche' : 'dia'}.webp`
/** La maqueta sin nada escrito: la que se ve antes del 3D, o en su lugar, cuando el negocio ya no es el de muestra. */
export const imagenMaquetaEnBlanco = (paleta: PaletaId | null, tema: Tema) => `/morphiqpos/assets/maqueta/blanco/${paleta ?? 'morphiq'}-${tema === 'dark' ? 'noche' : 'dia'}.webp`

/** El tono de lo que falta configurar, y la silueta de cada objeto de la maqueta para recortarlo de su imagen (ui/maqueta.tsx). */
export const SIN_LUZ = '#8d89a0'
export const imagenSilueta = (id: string) => `/morphiqpos/assets/maqueta/silueta/${id}.webp`

/** Las piezas del mostrador de «Abrir caja»: en la versión ligera se arma con ellas (ui/mostrador-de-frente.tsx). */
export const imagenCajas = (tema: Tema) => `/morphiqpos/assets/cajas/${tema === 'dark' ? 'noche' : 'dia'}.webp`
/** Lo que se le suma en «Retiros y corte»: el candado y los tarros. */
export const imagenReglas = (tema: Tema) => `/morphiqpos/assets/cajas/reglas-${tema === 'dark' ? 'noche' : 'dia'}.webp`
/** Las piezas de la mesa de «Ventas y cobro» (ui/mesa-de-frente.tsx). `corta`: la del teléfono. */
export const imagenVentas = (corte: 'larga' | 'corta', tema: Tema) => `/morphiqpos/assets/ventas/${corte}-${tema === 'dark' ? 'noche' : 'dia'}.webp`

// ─── Tema: tinta, cristal y estados ─────────────────────────────────────────

export const TEMAS: Record<Tema, Record<string, string>> = {
  light: {
    tinta: '#15161c',
    // Los textos chicos: se leen a más de 4.5:1 también sobre las manchas más vivas de cada paleta.
    'tinta-suave': '#2b2e3a',
    'tinta-tenue': '#2b2e3a',
    // La entrada con PIN conserva las suyas: esa pantalla no cambia.
    'puerta-suave': '#4b4f5e',
    'puerta-tenue': '#4e515c',
    // Cristal lechoso: relleno translúcido, filo interior claro y brillo arriba (la luz viene de arriba).
    cristal: 'rgb(255 255 255 / 0.6)',
    'cristal-fuerte': 'rgb(255 255 255 / 0.82)',
    'cristal-hundido': 'rgb(20 22 40 / 0.055)',
    // Lo que va suelto sobre el gradiente, sin tarjeta: el carril de las pestañas y la palabra de un estado que va bien.
    'riel-claro': 'rgb(255 255 255 / 0.44)',
    'riel-claro-filo': 'rgb(255 255 255 / 0.35)',
    'bien-suelto': '#010a06',
    filo: 'rgb(255 255 255 / 0.78)',
    brillo: 'rgb(255 255 255 / 0.95)',
    raya: 'rgb(20 22 40 / 0.09)',
    // La superficie opaca (lo que no deja ver el gradiente) y la tinta que se lee sobre ella.
    solido: '#ffffff',
    'solido-tinta': '#15161c',
    // El papel térmico del ticket: blanco con una sola tinta en los dos temas (es un objeto, no una superficie del tema).
    termico: '#ffffff',
    'termico-tinta': '#141418',
    anillo: '#2f5bff',
    // Estados: el tono crudo es para lo que se ve (íconos, barras, puntos: ≥3:1). El `-texto` es la versión
    // más honda para letras: llega a ≥4.5:1 sobre su propio fondo teñido y sobre la tarjeta.
    bien: '#0b8a5f',
    'bien-texto': '#066a49',
    'bien-fondo': 'rgb(16 160 110 / 0.14)',
    alerta: '#b4540a',
    'alerta-texto': '#9a4507',
    'alerta-fondo': 'rgb(240 140 30 / 0.18)',
    mal: '#c62a45',
    'mal-texto': '#ae2038',
    'mal-fondo': 'rgb(224 54 80 / 0.13)',
    grano: '0.05',
  },
  dark: {
    tinta: '#f8f0e8',
    'tinta-suave': '#c2b3a7',
    'tinta-tenue': '#bfb5ac',
    'puerta-suave': '#c2b3a7',
    'puerta-tenue': '#bfb5ac',
    // Cristal ahumado.
    cristal: 'rgb(46 36 30 / 0.56)',
    'cristal-fuerte': 'rgb(40 31 26 / 0.84)',
    'cristal-hundido': 'rgb(0 0 0 / 0.26)',
    filo: 'rgb(255 232 214 / 0.13)',
    brillo: 'rgb(255 236 220 / 0.24)',
    raya: 'rgb(255 232 214 / 0.11)',
    solido: '#2b221d',
    'solido-tinta': '#f8f0e8',
    termico: '#ffffff',
    'termico-tinta': '#141418',
    anillo: '#ffb27a',
    // En oscuro el verde y el ámbar ya leen bien como texto; el rojo sube un paso de claridad.
    bien: '#5fd9a4',
    'bien-texto': '#5fd9a4',
    'bien-fondo': 'rgb(70 210 150 / 0.16)',
    alerta: '#ffb65c',
    'alerta-texto': '#ffb65c',
    'alerta-fondo': 'rgb(255 170 70 / 0.16)',
    mal: '#ff7d8a',
    'mal-texto': '#ff97a1',
    'mal-fondo': 'rgb(255 100 120 / 0.16)',
    grano: '0.07',
  },
}

// ─── Categorías de la carta ─────────────────────────────────────────────────
// Cada sección del menú lleva su gradiente (las tarjetas de Tomar orden van de `de` a `a`), su punto
// (marca las líneas de la comanda y tiñe la gota que viaja a ella) y la tinta que se lee encima.
// Claro: pasteles con la tinta oscura del tema. Oscuro: tonos hondos con tinta clara. La tinta sobre
// `a` (el extremo más fuerte) pasa de 4.5:1 en los dos temas. Los ids son los de data/menu.ts. Los de las otras cartas de muestra
// siguen la misma regla y viven con ellas (data/menus/colores.ts); con el motor no van.
export const CATEGORIA_IDS = ['entradas', 'brasa', 'mar', 'tacos', 'postres', 'bebidas'] as const
export type CategoriaColor = { de: string; a: string; punto: string; tinta: string }

export const CATEGORIA_COLORES: Record<(typeof CATEGORIA_IDS)[number], Record<Tema, CategoriaColor>> = {
  /** Lima: hierbas, guacamole, lo fresco. */
  entradas: {
    light: { de: '#effbc0', a: '#b9ec8a', punto: '#3f9a1f', tinta: '#15161c' },
    dark: { de: '#3a4f17', a: '#24502f', punto: '#a8e06a', tinta: '#f8f0e8' },
  },
  /** Brasa: del durazno al rojo del carbón. */
  brasa: {
    light: { de: '#ffdcc0', a: '#ff9a7a', punto: '#e8481f', tinta: '#15161c' },
    dark: { de: '#5e2412', a: '#a33a1c', punto: '#ff8a5c', tinta: '#f8f0e8' },
  },
  /** Del mar: del agua clara al azul hondo. */
  mar: {
    light: { de: '#d3effd', a: '#8fbcff', punto: '#2f6bff', tinta: '#15161c' },
    dark: { de: '#12304f', a: '#1d4fa3', punto: '#7fb0ff', tinta: '#f8f0e8' },
  },
  /** Tacos: del maíz al ámbar. */
  tacos: {
    light: { de: '#fff3bf', a: '#ffcf66', punto: '#c98204', tinta: '#15161c' },
    dark: { de: '#4f3a08', a: '#7a5608', punto: '#ffd25c', tinta: '#f8f0e8' },
  },
  /** Postres: del rosa al lila. */
  postres: {
    light: { de: '#ffd9ee', a: '#d4b8ff', punto: '#cf3e9b', tinta: '#15161c' },
    dark: { de: '#561c43', a: '#4b2a8a', punto: '#ff8fd0', tinta: '#f8f0e8' },
  },
  /** Bebidas: menta y cítrico frío. */
  bebidas: {
    light: { de: '#d6fbf2', a: '#7fe0d3', punto: '#0d8f80', tinta: '#15161c' },
    dark: { de: '#0e423d', a: '#13675f', punto: '#5fe0cf', tinta: '#f8f0e8' },
  },
}

// ─── Forma y material ───────────────────────────────────────────────────────

/** Un solo sistema de radios: tarjetas 32, fichas 24, controles 16 y cápsulas completas. */
export const RADIOS = { tarjeta: 32, ficha: 24, control: 16, chico: 10, pildora: 999 } as const

/**
 * Desenfoques, en px. Sólo desenfoca lo que flota SOBRE contenido (la barra, la hoja de ajustes).
 * Las tarjetas no: detrás sólo tienen gradiente (ver app.css, «Cristal lechoso»).
 */
export const DESENFOQUES = { flotante: 30 } as const

/** Saturación de lo que se ve a través del cristal. */
export const SATURACION = 1.35

/** Sombras apiladas, largas y difusas. `S` se sustituye por el color de sombra de la paleta. */
export const SOMBRAS = {
  tarjeta: '0 1px 1px rgb(S / 0.03), 0 3px 6px -1px rgb(S / 0.04), 0 14px 28px -8px rgb(S / 0.07), 0 44px 72px -24px rgb(S / 0.13)',
  flotante: '0 2px 4px rgb(S / 0.05), 0 12px 24px -6px rgb(S / 0.1), 0 32px 64px -16px rgb(S / 0.16), 0 80px 120px -32px rgb(S / 0.22)',
  control: '0 1px 1px rgb(S / 0.06), 0 2px 4px rgb(S / 0.06), 0 8px 16px -6px rgb(S / 0.12)',
  hundido: 'inset 0 2px 5px rgb(S / 0.2), inset 0 1px 1px rgb(S / 0.14)',
} as const

// ─── Material de tarjeta ────────────────────────────────────────────────────
// Lo que usan los bordes de gradiente, el relleno de gradiente, el bisel y el brillo especular
// (styles/partes/materiales.css). Todo sale de la paleta: nada se escribe a mano por paleta.

const aRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
/** Mezcla `a` con `b`: `t` = 0 deja `a`, 1 deja `b`. */
const mezcla = (a: string, b: string, t: number) => {
  const [x, y] = [aRgb(a), aRgb(b)]
  return `#${x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join('')}`
}

/** El tono de `h` con la saturación al menos `s` y la luminosidad `l` (HSL): una versión vívida del mismo color. */
const vivo = (h: string, s: number, l: number) => {
  const [r, g, b] = aRgb(h).map((v) => v / 255)
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const d = mx - mn
  let tono = 0
  if (d) tono = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : mx === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((tono / 60) % 2) - 1))
  const m = l - c / 2
  const [R, G, B] = tono < 60 ? [c, x, 0] : tono < 120 ? [x, c, 0] : tono < 180 ? [0, c, x] : tono < 240 ? [0, x, c] : tono < 300 ? [x, 0, c] : [c, 0, x]
  return `#${[R, G, B].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`
}

/** Luminancia relativa y contraste WCAG entre dos colores #rrggbb. */
const luminancia = (h: string) => {
  const [r, g, b] = aRgb(h).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** Como `vivo`, pero sube la luminosidad desde `l` hasta que `tinta` se lea sobre el color con al menos 4.7:1 (con margen sobre 4.5). */
const vivoLegible = (h: string, s: number, l: number, tinta: string) => {
  let c = vivo(h, s, l)
  for (let x = l; x < 0.95 && contraste(tinta, c) < 4.7; x += 0.01) c = vivo(h, s, x)
  return c
}

/** Por tema: el cristal como terna (el alfa sale de la transparencia), tintas máximas y el bisel. */
export const MATERIAL_TEMA: Record<Tema, Record<string, string>> = {
  light: {
    'cristal-rgb': '255 255 255',
    // Cuánto del alfa se pierde por cada punto de transparencia. Con 1 el alfa es 1 − transparencia (0.6 con 0.4).
    'cristal-pend': '1',
    // Tintas a las que se acercan el texto a medida que la tarjeta se vuelve más transparente (pasa 4.5:1 hasta 0.85).
    'tinta-max': '#08090d',
    'tinta-base': TEMAS.light.tinta,
    'tinta-suave-base': TEMAS.light['tinta-suave'],
    'tinta-tenue-base': TEMAS.light['tinta-tenue'],
    // Bisel: luz arriba a la izquierda, sombra abajo a la derecha y un filo fino.
    'bisel-luz': 'rgb(255 255 255 / 0.95)',
    'bisel-sombra': 'rgb(60 66 110 / 0.22)',
    'bisel-filo': 'rgb(255 255 255 / 0.7)',
    // El destello de arriba (más fuerte que el brillo plano de antes) y su resplandor.
    'brillo-pico': 'rgb(255 255 255 / 1)',
    // Tintas sobre el relleno de gradiente (pastel luminoso).
    'relleno-tinta': '#14151b',
    'relleno-suave': '#2a2e3b',
    'relleno-tenue': '#343949',
    // La luz que recorre el borde: el tono del borde, un poco más claro.
    viaja: 'color-mix(in oklab, var(--a-mat-borde-1), #fff 12%)',
    // La luz del canto bajo el dedo.
    toque: 'var(--a-mat-borde-1)',
    // Canto de metal líquido: luz, medio y sombra (se tiñen con la paleta en materiales.css).
    'metal-luz': '#ffffff',
    'metal-medio': '#b9bdca',
    'metal-sombra': '#6a6f7e',
    // Vidrioso: el canto que refracta (luz y sombra interiores) y el brillo de arriba.
    'vidrio-luz': '255 255 255',
    'vidrio-sombra': '40 44 70',
    'vidrio-brillo': '255 255 255',
  },
  dark: {
    'cristal-rgb': '46 36 30',
    // El oscuro de hoy es 0.56 con 0.4 de transparencia: 1 − 0.4 × 1.1.
    'cristal-pend': '1.1',
    'tinta-max': '#ffffff',
    'tinta-base': TEMAS.dark.tinta,
    'tinta-suave-base': TEMAS.dark['tinta-suave'],
    'tinta-tenue-base': TEMAS.dark['tinta-tenue'],
    'bisel-luz': 'rgb(255 236 220 / 0.42)',
    'bisel-sombra': 'rgb(0 0 0 / 0.5)',
    'bisel-filo': 'rgb(255 232 214 / 0.2)',
    'brillo-pico': 'rgb(255 238 224 / 0.6)',
    // Sobre relleno hondo y brillante.
    'relleno-tinta': '#ffffff',
    'relleno-suave': '#f4eae0',
    'relleno-tenue': '#e8dccf',
    viaja: 'color-mix(in oklab, var(--a-mat-borde-1), #fff 40%)',
    toque: 'rgb(255 236 220 / 0.85)',
    'metal-luz': '#fff4ea',
    'metal-medio': '#8f847b',
    'metal-sombra': '#2f2824',
    'vidrio-luz': '255 238 224',
    'vidrio-sombra': '0 0 0',
    'vidrio-brillo': '255 240 228',
  },
}

/** Colores de borde y relleno de cada paleta, en cada tema. */
export function materialPaleta(id: PaletaId, tema: Tema) {
  const p = PALETAS[id][tema]
  const [, m1, m2, m3] = p.malla
  if (tema === 'light') {
    return {
      // Borde: el mismo tono de las manchas de la malla pero vívido (saturado, a media luz), para que se lea sobre el cristal
      // blanco incluso en las paletas pastel; el tercero es el acento de la paleta.
      'borde-1': vivo(m1, 0.95, 0.56),
      'borde-2': vivo(m2, 0.95, 0.6),
      'borde-3': vivo(p.acento, 0.95, 0.58),
      // Relleno: el gradiente vívido de la paleta, todavía lo bastante claro para la tinta oscura (calendario naranja→rosa).
      'relleno-de': vivoLegible(m1, 0.95, 0.66, MATERIAL_TEMA.light['relleno-tenue']),
      'relleno-a': vivoLegible(m2, 0.95, 0.66, MATERIAL_TEMA.light['relleno-tenue']),
    }
  }
  return {
    'borde-1': mezcla(m1, '#ffffff', 0.55),
    'borde-2': mezcla(m2, '#ffffff', 0.5),
    'borde-3': p.acento,
    // Relleno: la brasa de la paleta, un poco levantada para que se vea al difuminarse sobre el cristal oscuro (la tinta
    // blanca sigue pasando 4.5:1 sobre el color pleno).
    'relleno-de': mezcla(m1, '#ffffff', 0.06),
    'relleno-a': mezcla(m2, '#ffffff', 0.08),
  }
}

// ─── Resortes ───────────────────────────────────────────────────────────────
// Física real (rigidez, amortiguación, masa). De cada uno sale una curva CSS `linear()` con su
// duración (transiciones y entradas, fuera del hilo principal) y los mismos números mueven los gestos.

export type Resorte = { rigidez: number; amortiguacion: number; masa: number }

export const RESORTES = {
  /** Entradas y tarjetas: rebote suave. */
  suave: { rigidez: 170, amortiguacion: 19, masa: 1 },
  /** Controles: corto y con vida. */
  vivo: { rigidez: 380, amortiguacion: 24, masa: 1 },
  /** Sin rebote: lo que debe llegar y quedarse. */
  firme: { rigidez: 300, amortiguacion: 34, masa: 1 },
  /** Lento y amplio: la tarjeta que se despega y flota. */
  flotar: { rigidez: 90, amortiguacion: 14, masa: 1 },
} as const satisfies Record<string, Resorte>

export type ResorteId = keyof typeof RESORTES

/** Posición de un resorte soltado desde 0 hacia 1, en el segundo `t`. */
export function resorteEn({ rigidez, amortiguacion, masa }: Resorte, t: number) {
  const w0 = Math.sqrt(rigidez / masa)
  const z = amortiguacion / (2 * Math.sqrt(rigidez * masa))
  if (z < 1) {
    const wd = w0 * Math.sqrt(1 - z * z)
    return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t))
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t)
}

/** Segundos que tarda en asentarse (la envolvente baja de una milésima). */
export function resorteDura({ rigidez, amortiguacion, masa }: Resorte) {
  const w0 = Math.sqrt(rigidez / masa)
  const z = Math.min(1, amortiguacion / (2 * Math.sqrt(rigidez * masa)))
  return Math.min(2.4, Math.log(1000) / (z * w0))
}

/** `linear()` llegó a Safari en la 17.2: sin él, `element.animate` rechaza la curva con un error (en CSS sólo se ignora). */
const CON_LINEAR = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('transition-timing-function', 'linear(0, 1)')

/** La curva CSS del resorte y su duración en ms. */
export function resorteCss(r: Resorte, puntos = 36) {
  const dura = resorteDura(r)
  if (!CON_LINEAR) {
    // Respaldo con la misma intención: se pasa un poco si el resorte rebota; si no, un ease-out fuerte que llega y se queda.
    const rebota = r.amortiguacion / (2 * Math.sqrt(r.rigidez * r.masa)) < 0.8
    return { curva: rebota ? 'cubic-bezier(0.34, 1.4, 0.64, 1)' : 'cubic-bezier(0.23, 1, 0.32, 1)', ms: Math.round(dura * 1000) }
  }
  const paradas: string[] = []
  for (let i = 0; i <= puntos; i++) paradas.push(i === puntos ? '1' : resorteEn(r, (i / puntos) * dura).toFixed(4))
  return { curva: `linear(${paradas.join(', ')})`, ms: Math.round(dura * 1000) }
}

// ─── Movimiento ─────────────────────────────────────────────────────────────

export const MOVIMIENTOS: Record<Movimiento, { nombre: string; distancia: number; escala: number; desenfoque: number; escalon: number; respira: number; flota: number }> = {
  /** Sólo fundidos: nada se desplaza, el gradiente se queda quieto. Es lo que pide `prefers-reduced-motion`. */
  calma: { nombre: 'Calma', distancia: 0, escala: 1, desenfoque: 0, escalon: 0, respira: 0, flota: 0 },
  normal: { nombre: 'Normal', distancia: 18, escala: 0.94, desenfoque: 12, escalon: 55, respira: 1, flota: 1 },
  viva: { nombre: 'Viva', distancia: 30, escala: 0.9, desenfoque: 16, escalon: 75, respira: 1.7, flota: 1.5 },
}

/** Tiempos de la coreografía, en ms. */
export const TIEMPOS = {
  /** El gradiente sube desde el papel en la primera carga. */
  revelar: 1500,
  /** Las tarjetas empiezan a entrar cuando el gradiente va a esta fracción de su subida. */
  revelarTarjetas: 520,
  /** El gradiente se funde hacia la paleta de la pantalla siguiente. */
  fundir: 1100,
  /** Las tarjetas de la pantalla que se va. */
  salida: 200,
  /** Las cifras empiezan a contar después de que su tarjeta aterriza. */
  conteo: 260,
  /** El vidrio del kit se enciende cuando la pantalla ya se armó (sus tarjetas tardan más o menos esto). */
  vidrio: 900,
} as const

/**
 * La puerta del POS (site/entrada.tsx): la coreografía de entrar con el PIN, en ms desde que el PIN abre. Es rara
 * (una vez por persona y turno), así que puede durar: es el único lugar del POS donde una animación pasa del segundo.
 */
export const PUERTA = {
  /** El gradiente se abre desde el teclado hasta cubrirlo todo. */
  abre: 1600,
  /** Las cuatro cuentas se funden en una gota. */
  funde: 340,
  /** Lo que se espera antes de montar el POS debajo: el saludo ya casi está formado. */
  suelta: 190,
  /** Las piezas (logo, saludo, gota, placa del teclado) salen hacia su lugar en la pantalla de destino… */
  despega: 380,
  /** …y tardan esto en llegar. */
  vuelo: 760,
  /** La pantalla de destino empieza a verse debajo de las piezas en vuelo. */
  asienta: 800,
  /** Sus tarjetas empiezan a entrar. */
  tarjetas: 880,
  /** Todo está en su sitio: la entrada se quita. */
  fin: 1420,
  /** Salir: el gradiente se recoge hacia el teclado. */
  cierra: 1200,
  /** Salir: las piezas vuelven a la entrada. */
  regreso: 720,
  /** En «calma»: un fundido, nada viaja. */
  calma: 320,
  /** PIN equivocado: las cuentas tiemblan y luego se vacían. */
  tiembla: 440,
} as const

/** La carga animada (site/carga.ts; index.html → #arranque), en ms. */
export const CARGA = {
  /** Desde que el ícono empieza a moverse hasta que su «m» queda formada: antes no se va (salvo que la salten). */
  formada: 1800,
  /** Lo más que dura desde que abre, si la entrada ya está lista. */
  tope: 3000,
  /** El ícono se convierte en el logo de la entrada… */
  vuelo: 760,
  /** …mientras el degradado se recoge hacia el teclado. */
  cierra: 900,
  /** El logo quieto: un fundido corto. */
  fundido: 320,
} as const

/** Las curvas de app.css (`--ease-out`, `--ease-in-out`) para lo que se anima desde JS. */
export const CURVAS = {
  /** Lo que entra o se va: arranca rápido y llega suave. */
  salida: 'cubic-bezier(0.23, 1, 0.32, 1)',
  /** Lo que se mueve en pantalla de un lugar a otro. */
  vaiven: 'cubic-bezier(0.77, 0, 0.175, 1)',
} as const

/**
 * El ticket que se imprime (ui/impresion.tsx). El papel avanza a paso constante (una térmica no acelera);
 * todo lo demás va con resortes: la ventana que se abre, el ticket que cae completo al cortarse.
 */
export const IMPRESION = {
  /** px: lo alto de la ventana por donde se ve la última parte de la impresión. */
  ventana: 188,
  /** px: el difuminado de arriba de la ventana (lo ya impreso se pierde hacia arriba). */
  fundido: 56,
  /** px: el margen en blanco del pie del ticket, que sale ya impreso todo lo demás, justo antes del corte. */
  cola: 30,
  /** ms que tarda en salir esa cola. */
  colaMs: 150,
  /** px que se separa el ticket de la ranura al cortarse. */
  hueco: 4,
  /** ms que tarda en irse el ticket anterior cuando se imprime otro (se lo llevan hacia arriba). */
  arranca: 260,
  /** Cuánto tarda en regresar el papel a la ranura si la impresora falla: ms por px, y sus límites. */
  regresaPorPx: 1.15,
  regresaMin: 300,
  regresaMax: 580,
  /** El resorte de la ventana y del ticket que cae completo. */
  resorte: 'firme',
  /** El papel nuevo empieza a salir cuando la ventana lleva esta fracción del resorte (ya casi abierta). */
  abreAntes: 0.45,
} as const satisfies Record<string, number | ResorteId>

/** El fondo de malla: resolución (1 de cada `escala` px), cuadros por segundo y velocidad de la respiración. */
export const FONDO = {
  escala: 6,
  fps: 30,
  velocidad: 0.35,
  lentoBajo: 50,
  /** El grano CSS se multiplica por esto en el estilo «grano» (las tarjetas granuladas de Ron Design Lab lo llevan marcado). */
  granoFuerte: 2.6,
  /** Lo que dura el resplandor de un pulso en el fondo CSS (ms). */
  pulsoCss: 1600,
} as const

// ─── Variables CSS ──────────────────────────────────────────────────────────

const bloque = (selector: string, vars: Record<string, string | number>) =>
  `${selector}{${Object.entries(vars)
    .map(([k, v]) => `--a-${k}:${v}`)
    .join(';')}}`

/** Todo lo de arriba como variables `--a-*`. Lo inyecta app.tsx en un <style> antes de montar React. */
export function tokensCss() {
  const css: string[] = []
  const raiz: Record<string, string | number> = { 'sat-cristal': SATURACION }
  for (const [k, v] of Object.entries(RADIOS)) raiz[`r-${k}`] = `${v}px`
  for (const [k, v] of Object.entries(DESENFOQUES)) raiz[`blur-${k}`] = `${v}px`
  for (const [k, v] of Object.entries(SOMBRAS)) raiz[`sombra-${k}`] = v.replaceAll('S', 'var(--a-sombra)')
  for (const [k, r] of Object.entries(RESORTES)) {
    const { curva, ms } = resorteCss(r)
    raiz[`resorte-${k}`] = curva
    raiz[`resorte-${k}-ms`] = `${ms}ms`
  }
  for (const [k, v] of Object.entries(TIEMPOS)) raiz[`t-${k}`] = `${v}ms`
  for (const [k, v] of Object.entries(PUERTA)) raiz[`t-puerta-${k}`] = `${v}ms`
  raiz['grano-fuerte'] = FONDO.granoFuerte
  raiz['t-pulso-fondo'] = `${FONDO.pulsoCss}ms`
  css.push(bloque(':root', raiz))
  const colores: Readonly<Record<string, Record<Tema, CategoriaColor>>> = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? CATEGORIA_COLORES : { ...CATEGORIA_COLORES, ...COLORES_DE_MENUS }
  for (const tema of ['light', 'dark'] as const) {
    const categorias: Record<string, string> = {}
    for (const [id, suyo] of Object.entries(colores)) for (const [k, v] of Object.entries(suyo[tema])) categorias[`cat-${id}-${k}`] = v
    css.push(bloque(`[data-theme=${tema}]`, { ...TEMAS[tema], ...categorias }))
    for (const id of PALETA_IDS) {
      const p = PALETAS[id][tema]
      css.push(bloque(`[data-theme=${tema}][data-paleta=${id}]`, { papel: p.papel, acento: p.acento, 'acento-tinta': p.acentoTinta, sombra: p.sombra }))
    }
  }
  // `data-categoria` en cualquier elemento le da `--a-cat-de`, `--a-cat-a`, `--a-cat-punto` y `--a-cat-tinta`.
  for (const id of Object.keys(colores))
    css.push(bloque(`[data-categoria=${id}]`, { 'cat-de': `var(--a-cat-${id}-de)`, 'cat-a': `var(--a-cat-${id}-a)`, 'cat-punto': `var(--a-cat-${id}-punto)`, 'cat-tinta': `var(--a-cat-${id}-tinta)` }))
  // Material de tarjeta: lo de cada tema y los colores de cada paleta.
  for (const tema of ['light', 'dark'] as const) {
    css.push(bloque(`[data-theme=${tema}]`, Object.fromEntries(Object.entries(MATERIAL_TEMA[tema]).map(([k, v]) => [`mat-${k}`, v]))))
    for (const id of PALETA_IDS)
      css.push(bloque(`[data-theme=${tema}][data-paleta=${id}]`, Object.fromEntries(Object.entries(materialPaleta(id, tema)).map(([k, v]) => [`mat-${k}`, v]))))
  }
  for (const [id, m] of Object.entries(MOVIMIENTOS))
    css.push(
      bloque(`[data-movimiento=${id}]`, {
        'mov-dist': `${m.distancia}px`,
        'mov-escala': m.escala,
        'mov-blur': `${m.desenfoque}px`,
        'mov-escalon': `${m.escalon}ms`,
        'mov-flota': m.flota,
      }),
    )
  return css.join('\n')
}

/** Las hojas que suben desde abajo en el teléfono: cómo se dejan jalar con el dedo para quitarlas (ui/jalar.ts). */
export const JALAR = {
  /** Lo que el dedo se mueve antes de decidir hacia dónde va, en px. */
  holgura: 8,
  /** Se quita si bajó esta parte de su alto… */
  parte: 1 / 3,
  /** …o si al soltarla iba a esta velocidad hacia abajo, en px por segundo. */
  prisa: 520,
  /** Cuánto cede hacia donde no va: hacia arriba, o hacia abajo cuando no se debe cerrar. */
  cede: 0.16,
  /** Lo más que tarda en irse hasta abajo la que no trae su propia salida, en ms. */
  salida: 220,
  /** Lo que el dedo se queda quieto en los puntitos de una lista para tomar el renglón, en ms. */
  mantiene: 180,
  /** Lo que se espera a que se cierre de verdad; si sigue abierta, regresa. En ms. */
  espera: 90,
} as const
