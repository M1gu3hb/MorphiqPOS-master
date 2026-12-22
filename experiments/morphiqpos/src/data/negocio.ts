// Lo que el negocio dice de sí mismo: cómo se llama, su logo, dónde está, su teléfono, su RFC, cuánto quiere vender al
// día y a qué hora cambia el día. Lo cambia la dueña en «El negocio» (site/negocio-vivo.ts lo guarda) y lo leen el
// letrero de la configuración, los papeles y lo que dice la app de dónde está (`NEGOCIO`, en restaurante.ts).

/** Un logo en sus tres fondos: sobre claro, sobre oscuro y en una tinta. Cada uno es una imagen que viaja dentro. */
export type LogoNegocio = Readonly<{
  claro: string
  oscuro: string
  tinta: string
  /** Ancho entre alto. El del ticket lleva la suya: se puede cambiar solo. */
  forma: number
  formaTinta: number
}>
export type FondoLogo = 'claro' | 'oscuro' | 'tinta'
export const FONDOS_LOGO: readonly FondoLogo[] = ['claro', 'oscuro', 'tinta']

export type Negocio = Readonly<{
  nombre: string
  /** Como se escribe, de corrido: «Orizaba 118, Roma Norte». Hasta la primera coma es la calle. */
  domicilio: string
  telefono: string
  rfc: string
  /** En centavos. */
  metaDia: number
  /** La hora en que empieza un día nuevo: lo de antes cuenta como ayer. */
  cambioDia: number
  logo: LogoNegocio | null
  /** Ya puso algo suyo: desde ahí sus papeles llevan su propia cabeza (nombre, dirección, teléfono y RFC). */
  propio: boolean
}>
export type TextoNegocio = 'nombre' | 'telefono' | 'domicilio' | 'rfc'

export const LARGO: Readonly<Record<TextoNegocio, number>> = { nombre: 60, telefono: 24, domicilio: 90, rfc: 13 }
export const META = { min: 3_000_000, max: 10_000_000, paso: 500_000 } as const
export const CAMBIO_DIA = { min: 0, max: 9 } as const

/** El restaurante de muestra. */
export const NEGOCIO_DE_FABRICA: Negocio = {
  nombre: 'MorphiqPOS',
  domicilio: 'Orizaba 118, Roma Norte',
  telefono: '55 5550 0142',
  rfc: 'XAXX010101000',
  metaDia: 6_500_000,
  cambioDia: 5,
  logo: null,
  propio: false,
}

let vivo: Negocio = NEGOCIO_DE_FABRICA
export const negocio = () => vivo
export const ponerNegocio = (n: Negocio) => {
  vivo = n
}

/** «Orizaba 118, Roma Norte» → la calle con su número, y lo demás. */
export function partesDeDomicilio(domicilio: string) {
  const [calle = '', ...resto] = domicilio.split(',')
  return { calle: calle.trim(), zona: resto.map((r) => r.trim()).filter(Boolean).join(', ') }
}
/** El domicilio para leerse: sin comas sueltas ni espacios de más. */
export const domicilioLimpio = (domicilio: string) => {
  const { calle, zona } = partesDeDomicilio(domicilio)
  return [calle, zona].filter(Boolean).join(', ')
}

/** El logo de la marca es del restaurante de muestra: en cuanto el nombre es otro, ya no va. */
export const conMarca = (n: Negocio = vivo) => !n.logo && n.nombre === NEGOCIO_DE_FABRICA.nombre

/** Lo que se puede escribir en cada dato. El RFC va en mayúsculas y sin espacios ni guiones. */
export function escrito(cual: TextoNegocio, texto: string): string {
  const t = texto.replace(/[\u0000-\u001f\u007f]/g, ' ')
  if (cual === 'rfc') return t.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '').slice(0, LARGO.rfc)
  if (cual === 'telefono') return t.replace(/[^\d\s()+\-./extEXT]/g, '').slice(0, LARGO.telefono)
  return t.slice(0, LARGO[cual])
}

const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const entero = (v: unknown, { min, max }: { min: number; max: number }, si: number) => (typeof v === 'number' && Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : si)
const imagen = (v: unknown): v is string => typeof v === 'string' && /^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)

const esForma = (v: unknown): v is number => typeof v === 'number' && v > 0.05 && v < 40

/** Un logo guardado, revisado: sólo imágenes que viajan dentro, y las tres. */
export function leerLogo(crudo: unknown): LogoNegocio | null {
  const l = objeto(crudo)
  const { claro, oscuro, tinta, forma, formaTinta = forma } = l
  if (!imagen(claro) || !imagen(oscuro) || !imagen(tinta) || !esForma(forma) || !esForma(formaTinta)) return null
  return { claro, oscuro, tinta, forma, formaTinta }
}

/** Lo guardado, revisado: lo que no sirve vuelve a lo de fábrica. */
export function leerNegocio(crudo: unknown, logo: unknown = null): Negocio {
  const c = objeto(crudo)
  const f = NEGOCIO_DE_FABRICA
  const texto = (k: TextoNegocio) => (typeof c[k] === 'string' ? escrito(k, c[k]) : f[k])
  return {
    nombre: texto('nombre').trim() || f.nombre,
    domicilio: texto('domicilio'),
    telefono: texto('telefono'),
    rfc: texto('rfc'),
    metaDia: entero(c.metaDia, META, f.metaDia),
    cambioDia: entero(c.cambioDia, CAMBIO_DIA, f.cambioDia),
    logo: leerLogo(logo),
    propio: c.propio === true,
  }
}
