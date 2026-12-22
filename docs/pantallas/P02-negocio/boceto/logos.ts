import { ARCHIVOS_LOGO } from '~/ui/logo'

// Los negocios de muestra del boceto. MorphiqPOS trae su logo de verdad; los otros dos son inventados, los mismos que
// salieron en la portada.

export type Logo = {
  /** Sobre claro, sobre oscuro y en una tinta. */
  claro: string
  oscuro: string
  tinta: string
  /** Trae el nombre escrito: el letrero no lo repite. */
  conNombre: boolean
  /** Ancho entre alto. */
  forma: number
}
export type DatosNegocio = { nombre: string; calle: string; colonia: string; telefono: string; rfc: string; logo: Logo | null }

const svg = (w: number, h: number, dentro: string) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}">${dentro}</svg>`)
const hoja = (c: string) => `<path d="M100 188C52 160 40 96 100 14c60 82 48 146 0 174z" fill="${c}"/><path d="M92 190C40 196 8 158 14 92c50 8 80 46 78 98zM108 190c52 6 84-32 78-98-50 8-80 46-78 98z" fill="${c}" opacity=".62"/>`
const flama = (c: string, ojo: string) => `<path d="M104 10c10 44 62 62 62 118 0 38-30 62-66 62s-66-24-66-60c0-34 26-46 32-78 14 8 22 20 24 36 12-20 18-44 14-78z" fill="${c}"/><circle cx="100" cy="142" r="22" fill="${ojo}"/>`
// Un logo muy ancho: olas de lado a lado.
const olas = (c: string) => [0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${20 + i * 160} 100c40-90 80-90 120 0" fill="none" stroke="${c}" stroke-width="26" stroke-linecap="round"/><circle cx="${80 + i * 160}" cy="120" r="17" fill="${c}"/>`).join('')

const solo = (pinta: (c: string) => string, claro: string, oscuro: string, w = 200, h = 200): Logo => ({ claro: svg(w, h, pinta(claro)), oscuro: svg(w, h, pinta(oscuro)), tinta: svg(w, h, pinta('#17131f')), conNombre: false, forma: w / h })

const C = ARCHIVOS_LOGO.carpeta
export const LOGO_MORPHIQ: Logo = { claro: C + ARCHIVOS_LOGO.ui('full', 'clara'), oscuro: C + ARCHIVOS_LOGO.ui('full', 'oscura'), tinta: C + ARCHIVOS_LOGO.ticket('full'), conNombre: true, forma: 3 }
export const LOGO_MAIZ = solo(hoja, '#d99a06', '#ffd451')
export const LOGO_LUMBRE: Logo = { ...solo((c) => flama(c, '#2a0c14'), '#e8622a', '#ff8f45'), tinta: svg(200, 200, flama('#17131f', '#ffffff')) }
export const LOGO_ANCHO = solo(olas, '#1c6f9c', '#7fd0ff', 1160, 150)

export const NEGOCIOS: Record<string, DatosNegocio> = {
  morphiq: { nombre: 'MorphiqPOS', calle: 'Orizaba 118', colonia: 'Roma Norte', telefono: '55 5550 0142', rfc: 'XAXX010101000', logo: LOGO_MORPHIQ },
  maiz: { nombre: 'Fonda Maíz', calle: 'Reforma 24', colonia: 'Puebla', telefono: '222 555 0118', rfc: 'XAXX010101000', logo: LOGO_MAIZ },
  lumbre: { nombre: 'La Lumbre', calle: 'Morelos 310', colonia: 'Oaxaca', telefono: '951 555 0173', rfc: 'XAXX010101000', logo: LOGO_LUMBRE },
  largo: { nombre: 'Mariscos y Antojitos La Perla del Pacífico de Doña Socorro', calle: 'Av. Insurgentes Sur 1421 Local 3-B', colonia: 'Extremadura Insurgentes', telefono: '55 5550 0190', rfc: 'XAXX010101000', logo: LOGO_MAIZ },
  ancho: { nombre: 'Marea Alta', calle: 'Malecón 77', colonia: 'Veracruz', telefono: '229 555 0164', rfc: 'XAXX010101000', logo: LOGO_ANCHO },
}
