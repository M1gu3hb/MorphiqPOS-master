// LAS CAJAS DEL NEGOCIO: cuáles hay, cómo se llaman, de qué color son y con cuánto abren. Son del negocio, no del
// aparato: cada aparato cobra en una a la vez, y la caja conserva su nombre aunque pase a otro.

export type CajaDelNegocio = Readonly<{ id: string; nombre: string; color: string }>
/** `monto`: con cuánto abren todas, en pesos. Casi todos los negocios usan siempre el mismo. */
export type CajasDelNegocio = Readonly<{ cajas: readonly CajaDelNegocio[]; monto: number }>

export const CAJAS_DE_FABRICA: CajasDelNegocio = {
  cajas: [
    { id: 'barra', nombre: 'Barra', color: '#2f7d74' },
    { id: 'salon', nombre: 'Salón', color: '#f2743a' },
    { id: 'terraza', nombre: 'Terraza', color: '#f0b23c' },
    { id: 'llevar', nombre: 'Para llevar', color: '#4a6cf0' },
  ],
  monto: 2000,
}

/** Lo más que se teclea en un fondo: el teclado llega a seis cifras. */
export const TOPE_FONDO = 999_999

const esCaja = (c: unknown): c is CajaDelNegocio => {
  if (!c || typeof c !== 'object') return false
  const { id, nombre, color } = c as Record<string, unknown>
  return typeof id === 'string' && id !== '' && typeof nombre === 'string' && nombre.trim() !== '' && typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
}

/** Lo que haya guardado, si sirve. Un negocio siempre tiene al menos una caja. */
export function leerCajas(guardado: unknown): CajasDelNegocio {
  const { cajas, monto } = (guardado && typeof guardado === 'object' ? guardado : {}) as Record<string, unknown>
  const buenas = Array.isArray(cajas) ? cajas.filter(esCaja).filter((c, i, todas) => todas.findIndex((x) => x.id === c.id) === i) : []
  return {
    cajas: buenas.length ? buenas : CAJAS_DE_FABRICA.cajas,
    monto: typeof monto === 'number' && monto > 0 && monto <= TOPE_FONDO ? monto : CAJAS_DE_FABRICA.monto,
  }
}

const DE_SIEMPRE = [1000, 2000, 3000] as const
/** Las tres cantidades a un toque: las de siempre, con la del negocio entre ellas. */
export function montosDe(monto: number): readonly number[] {
  if ((DE_SIEMPRE as readonly number[]).includes(monto)) return DE_SIEMPRE
  const cerca = [...DE_SIEMPRE].sort((a, b) => Math.abs(a - monto) - Math.abs(b - monto)).slice(0, 2)
  return [monto, ...cerca].sort((a, b) => a - b)
}

export const inicialesDe = (nombre: string) => {
  const [primera = '', segunda = ''] = nombre.trim().split(/\s+/)
  return `${primera.charAt(0)}${segunda.charAt(0)}`.toUpperCase()
}

// ─── La que se quedó abierta de otro día ────────────────────────────────────

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const
const UN_DIA = 86_400_000
const dos = (n: number) => String(n).padStart(2, '0')
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** El día como se guarda: «2026-12-21». */
export const diaDe = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`

export type OtroDia = Readonly<{
  /** En grande: «Ayer», «Viernes», «12 dic». */
  grande: string
  /** En una frase: «ayer», «el viernes», «el 12 dic». */
  corto: string
  /** Completo: «el domingo 20-12». */
  completo: string
  /** Lo que se lee en su tira de papel. */
  papel: readonly [dia: string, mes: string]
}>

/** Cómo se dice un día que ya pasó: ayer, por su nombre si es de esta semana, o con su fecha. */
export function otroDia(dia: string, hoy: Date): OtroDia {
  const [a = 0, m = 1, d = 1] = dia.split('-').map(Number)
  const suyo = new Date(a, m - 1, d)
  const hace = Math.round((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime() - suyo.getTime()) / UN_DIA)
  const nombre = DIAS[suyo.getDay()]
  const fecha = `${d} ${MESES[m - 1]}`
  return {
    grande: hace <= 1 ? 'Ayer' : hace < 7 ? mayuscula(nombre) : fecha,
    corto: hace <= 1 ? 'ayer' : hace < 7 ? `el ${nombre}` : `el ${fecha}`,
    completo: `el ${nombre} ${dos(d)}-${dos(m)}`,
    papel: [String(d), MESES[m - 1].toUpperCase()],
  }
}
