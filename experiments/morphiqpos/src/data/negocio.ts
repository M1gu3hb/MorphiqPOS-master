import { MOTOR } from '~/site/datos/encendido'

// Lo que el negocio dice de sí mismo: cómo se llama, su logo, dónde está, cómo encontrarlo, a qué horas abre, su RFC,
// cuánto quiere vender al día y a qué hora cambia el día. Lo cambia la dueña en «El negocio» (site/negocio-vivo.ts lo guarda) y lo leen el
// letrero de la configuración, los papeles y lo que dice la app de dónde está (`NEGOCIO`, en restaurante.ts).

/** Un logo en sus tres fondos: sobre claro, sobre oscuro y en una tinta. Cada uno es una imagen que viaja dentro. */
export type LogoNegocio = Readonly<{
  claro: string
  oscuro: string
  tinta: string
  /** Ancho entre alto. El del ticket lleva la suya: se puede cambiar solo. */
  forma: number
  formaTinta: number
  /** En una tinta se entiende. Si no, «El negocio» propone dejar sólo el nombre en el papel. */
  seLee: boolean
  /** Su dirección en el servidor. Sin ella, sólo está en este aparato. */
  de?: string
}>
export type FondoLogo = 'claro' | 'oscuro' | 'tinta'
export const FONDOS_LOGO: readonly FondoLogo[] = ['claro', 'oscuro', 'tinta']

/** Lo que llevan las tarjetas de la carta: el color de su sección, la foto del platillo, o sólo los colores de esa foto. */
export type FotosDeLaCarta = 'sin' | 'foto' | 'mancha'
export const FOTOS_DE_LA_CARTA: readonly FotosDeLaCarta[] = ['foto', 'mancha', 'sin']

export type Negocio = Readonly<{
  nombre: string
  /** Con el motor, cómo se llama la sucursal. En la demostración es lo que va después de la calle (`NEGOCIO.sucursal`). */
  sucursal?: string
  /** Como se escribe, de corrido: «Orizaba 118, Roma Norte». Hasta la primera coma es la calle. */
  domicilio: string
  telefono: string
  correo: string
  rfc: string
  /** Como se lee en la puerta: «13:00 a 23:00». */
  horario: string
  /** En centavos. Cero: no la ha puesto (sólo con el motor). */
  metaDia: number
  /** La hora en que empieza un día nuevo: lo de antes cuenta como ayer. */
  cambioDia: number
  fotos: FotosDeLaCarta
  logo: LogoNegocio | null
  /** Su logo ya trae el nombre escrito: no se repite a un lado. */
  logoConNombre: boolean
  /** Ya puso algo suyo: desde ahí sus papeles llevan su propia cabeza (nombre, dirección, teléfono, correo y RFC). */
  propio: boolean
}>
export type TextoNegocio = 'nombre' | 'telefono' | 'domicilio' | 'rfc' | 'correo' | 'horario'

export const LARGO: Readonly<Record<TextoNegocio, number>> = { nombre: 60, telefono: 24, domicilio: 90, rfc: 13, correo: 60, horario: 24 }
export const META = { min: 100, max: 9_999_999_900, paso: 50_000 } as const
export const CAMBIO_DIA = { min: 0, max: 9 } as const

/** El restaurante de muestra. Abre con foto; un negocio de verdad empieza sin ella y la enciende cuando tenga las suyas. */
const DE_MUESTRA: Negocio = {
  nombre: 'MorphiqPOS',
  domicilio: 'Orizaba 118, Roma Norte',
  telefono: '55 5550 0142',
  correo: 'hola@example.com',
  rfc: 'XAXX010101000',
  horario: '13:00 a 23:00',
  metaDia: 6_500_000,
  cambioDia: 5,
  fotos: MOTOR ? 'sin' : 'foto',
  logo: null,
  logoConNombre: false,
  propio: false,
}
/** Con el motor no hay muestra: cada dato está en blanco hasta que el negocio lo ponga, y sus papeles llevan su propia cabeza. */
export const NEGOCIO_DE_FABRICA: Negocio = MOTOR ? { ...DE_MUESTRA, nombre: '', domicilio: '', telefono: '', correo: '', rfc: '', horario: '', metaDia: 0, propio: true } : DE_MUESTRA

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
export const conMarca = (n: Negocio = vivo) => !MOTOR && !n.logo && n.nombre === NEGOCIO_DE_FABRICA.nombre

/** El logo que se está usando ya dice cómo se llama el negocio. */
export const logoDiceNombre = (n: Negocio = vivo) => conMarca(n) || (n.logo !== null && n.logoConNombre)

/** Lo que se puede escribir en cada dato. El RFC va en mayúsculas y sin espacios ni guiones; el correo, sin espacios. */
export function escrito(cual: TextoNegocio, texto: string): string {
  const t = texto.replace(/[\u0000-\u001f\u007f]/g, ' ')
  if (cual === 'rfc') return t.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '').slice(0, LARGO.rfc)
  if (cual === 'telefono') return t.replace(/[^\d\s()+\-./extEXT]/g, '').slice(0, LARGO.telefono)
  if (cual === 'correo') return t.replace(/\s/g, '').slice(0, LARGO.correo)
  return t.slice(0, LARGO[cual])
}

const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const entero = (v: unknown, { min, max }: { min: number; max: number }, si: number) => (typeof v === 'number' && Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : si)
const imagen = (v: unknown): v is string => typeof v === 'string' && /^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)

const esForma = (v: unknown): v is number => typeof v === 'number' && v > 0.05 && v < 40

/** Un logo guardado, revisado: sólo imágenes que viajan dentro, y las tres. */
export function leerLogo(crudo: unknown): LogoNegocio | null {
  const l = objeto(crudo)
  const { claro, oscuro, tinta, forma, formaTinta = forma, seLee, de } = l
  if (!imagen(claro) || !imagen(oscuro) || !imagen(tinta) || !esForma(forma) || !esForma(formaTinta)) return null
  return { claro, oscuro, tinta, forma, formaTinta, seLee: seLee !== false, ...(typeof de === 'string' && de && { de }) }
}

/** Lo guardado, revisado: lo que no sirve vuelve a lo de fábrica. */
export function leerNegocio(crudo: unknown, logo: unknown = null): Negocio {
  const c = objeto(crudo)
  const f = NEGOCIO_DE_FABRICA
  const texto = (k: TextoNegocio) => (typeof c[k] === 'string' ? escrito(k, c[k]) : f[k])
  // Lo que ya era suyo antes de que hubiera correo y horario: van en blanco, no con los de la muestra.
  const nuevo = (k: 'correo' | 'horario') => (c.propio === true && !(k in c) ? '' : texto(k))
  return {
    nombre: texto('nombre').trim() || f.nombre,
    domicilio: texto('domicilio'),
    telefono: texto('telefono'),
    correo: nuevo('correo'),
    rfc: texto('rfc'),
    horario: nuevo('horario'),
    metaDia: entero(c.metaDia, META, f.metaDia),
    cambioDia: entero(c.cambioDia, CAMBIO_DIA, f.cambioDia),
    // El que ya era suyo antes de que hubiera fotos no las estrena sin pedirlas.
    fotos: FOTOS_DE_LA_CARTA.find((x) => x === c.fotos) ?? (c.propio === true ? 'sin' : f.fotos),
    logo: leerLogo(logo),
    logoConNombre: c.logoConNombre === true,
    propio: c.propio === true,
  }
}
