import { nombreLimpio } from './personal'

// LAS CAJAS DEL NEGOCIO (P05, aprobada el 22-12-2026): cuáles hay, cómo se llaman, de qué color son, con cuánto abren y las
// reglas de su dinero. Son del negocio, no del aparato: cada aparato cobra en una a la vez, y la caja conserva su nombre
// aunque pase a otro. Aquí, puras cuentas: cada cambio recibe cómo están y contesta cómo quedan, o por qué no se puede.
// El dinero va en centavos enteros.

export type CajaDelNegocio = Readonly<{
  id: string
  nombre: string
  color: string
  /** Con cuánto abre ella sola. Sin él, con lo de todas. */
  montoCentavos?: number
}>
export type Reglas = Readonly<{
  /** Desde cuánto pide PIN un retiro. 0: siempre. */
  retiroCentavos: number
  pagan: 'ambos' | 'caja' | 'almacen' | 'gerencia'
  cancela: 'pin' | 'gerencia'
  /** Qué parte de la propina va a cocina, en porcentaje. */
  cocina: number
  /** Lo que cobra el banco por la terminal, en centésimas de punto: 350 es 3.5 %. `null`: no se ha escrito, y no se enseña. */
  comision: number | null
  sale: 'ambos' | 'papel' | 'pdf'
  costos: boolean
  /** Quien lleva la caja la cuenta sin ver cuánto debe haber. La dueña siempre lo ve. */
  aCiegas: boolean
}>
export type CajasDelNegocio = Readonly<{
  cajas: readonly CajaDelNegocio[]
  /** Con cuánto abren todas. Casi todos los negocios usan siempre el mismo. */
  montoCentavos: number
  reglas: Reglas
  /** Las que se quitaron: su nombre sigue en sus cortes, y su `id` no se usa otra vez. */
  quitadas: readonly CajaDelNegocio[]
}>

export const CAJAS_DE_FABRICA: CajasDelNegocio = {
  cajas: [
    { id: 'barra', nombre: 'Barra', color: '#2f7d74' },
    { id: 'salon', nombre: 'Salón', color: '#f2743a' },
    { id: 'terraza', nombre: 'Terraza', color: '#f0b23c' },
    { id: 'llevar', nombre: 'Para llevar', color: '#4a6cf0' },
  ],
  montoCentavos: 2000_00,
  reglas: { retiroCentavos: 500_00, pagan: 'ambos', cancela: 'pin', cocina: 30, comision: null, sale: 'ambos', costos: false, aCiegas: false },
  quitadas: [],
}

/** Las que caben en una sucursal: así las guarda el motor. */
export const TOPE_CAJAS = 4
/** Lo más que se teclea en un fondo: el teclado llega a seis cifras, con sus centavos. */
export const TOPE_FONDO = 999_999
const TOPE_CENTAVOS = TOPE_FONDO * 100 + 99
const LARGO_NOMBRE = 40
/** Lo más que se le puede dar a cocina: hasta ahí llega la barra del corte. */
const TOPE_COCINA = 50
/** Lo más que cobra una terminal, en centésimas de punto: 10 %. El servidor guarda con el mismo tope. */
export const TOPE_COMISION = 10_00
export const COLORES_DE_CAJA = ['#2f7d74', '#f2743a', '#f0b23c', '#4a6cf0', '#cf4f7d', '#7d5bd8', '#3f9fd6', '#7b8a3c'] as const
/** Lugares, no números: el siguiente que no se ha usado. */
const LUGARES = ['Barra', 'Salón', 'Terraza', 'Para llevar', 'Entrada'] as const

// ─── Lo guardado ────────────────────────────────────────────────────────────

const entero = (v: unknown, desde: number, hasta: number): v is number => Number.isSafeInteger(v) && (v as number) >= desde && (v as number) <= hasta
const esMonto = (v: unknown): v is number => entero(v, 1, TOPE_CENTAVOS)
const esColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const unaDe =
  <T extends string>(...cuales: readonly T[]) =>
  (v: unknown): v is T => cuales.includes(v as T)

/** Lo que se puede guardar en cada regla. */
const SIRVE: { [K in keyof Reglas]: (v: unknown) => boolean } = {
  retiroCentavos: (v) => entero(v, 0, TOPE_CENTAVOS),
  pagan: unaDe('ambos', 'caja', 'almacen', 'gerencia'),
  cancela: unaDe('pin', 'gerencia'),
  cocina: (v) => entero(v, 0, TOPE_COCINA),
  comision: (v) => v === null || entero(v, 0, TOPE_COMISION),
  sale: unaDe('ambos', 'papel', 'pdf'),
  costos: (v) => typeof v === 'boolean',
  aCiegas: (v) => typeof v === 'boolean',
}

const comoObjeto = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>

function leerCaja(v: unknown): CajaDelNegocio[] {
  const { id, nombre, color, montoCentavos } = comoObjeto(v)
  if (typeof id !== 'string' || id === '' || typeof nombre !== 'string' || nombre.trim() === '' || !esColor(color)) return []
  return [{ id, nombre, color, ...(esMonto(montoCentavos) && { montoCentavos }) }]
}
const leerLista = (v: unknown) => (Array.isArray(v) ? v.flatMap(leerCaja).filter((c, i, todas) => todas.findIndex((x) => x.id === c.id) === i) : [])

/** Lo que haya guardado, si sirve; lo que falte, de `si`. Un negocio siempre tiene al menos una caja. Antes de P05, `monto` iba en pesos. */
export function leerCajas(guardado: unknown, si: CajasDelNegocio = CAJAS_DE_FABRICA): CajasDelNegocio {
  const { cajas, monto, montoCentavos, reglas, quitadas } = comoObjeto(guardado)
  const buenas = leerLista(cajas)
  const puestas = buenas.length ? buenas : si.cajas
  const de = montoCentavos ?? (typeof monto === 'number' ? Math.round(monto * 100) : undefined)
  const suyas = comoObjeto(reglas)
  return {
    cajas: puestas,
    montoCentavos: esMonto(de) ? de : si.montoCentavos,
    reglas: Object.fromEntries(Object.entries(si.reglas).map(([k, v]) => [k, SIRVE[k as keyof Reglas](suyas[k]) ? suyas[k] : v])) as Reglas,
    quitadas: leerLista(quitadas).filter((q) => !puestas.some((c) => c.id === q.id)),
  }
}

export const mismasCajas = (a: CajasDelNegocio, b: CajasDelNegocio) => a === b || JSON.stringify(leerCajas(a)) === JSON.stringify(leerCajas(b))
/** Con cuánto abre una: con lo suyo o con lo de todas. */
export const montoDeCaja = (c: CajasDelNegocio, id: string | null) => c.cajas.find((x) => x.id === id)?.montoCentavos ?? c.montoCentavos

// ─── Los cambios ────────────────────────────────────────────────────────────

/** Quién tiene abierta una caja. `dia`: se quedó abierta de otro día. */
export type Tiene = Readonly<{ quien: string; desde: string; dia?: string }>
export type NoSePuede = Readonly<{ ok: false; porque: string; tiene?: Tiene }>
export type CambioDeCajas = Readonly<{ ok: true; queda: CajasDelNegocio; id?: string }> | NoSePuede

const no = (porque: string, tiene?: Tiene): NoSePuede => ({ ok: false, porque, ...(tiene && { tiene }) })
const NO_ESTA = 'Esa caja ya se quitó.'
const NO_ES_MONTO = 'Escribe con cuánto abre.'
const igual = (a: string, b: string) => nombreLimpio(a).localeCompare(nombreLimpio(b), 'es', { sensitivity: 'base' }) === 0

/** Cambia una caja, si está. */
function conOtra(c: CajasDelNegocio, id: string, cambia: (caja: CajaDelNegocio) => CajaDelNegocio): CambioDeCajas {
  if (!c.cajas.some((x) => x.id === id)) return no(NO_ESTA)
  return { ok: true, id, queda: { ...c, cajas: c.cajas.map((x) => (x.id === id ? cambia(x) : x)) } }
}

export const conMonto = (c: CajasDelNegocio, centavos: number): CambioDeCajas => (esMonto(centavos) ? { ok: true, queda: { ...c, montoCentavos: centavos } } : no(NO_ES_MONTO))

/** `null`: como todas. */
export function conMontoDe(c: CajasDelNegocio, id: string, centavos: number | null): CambioDeCajas {
  if (centavos !== null && !esMonto(centavos)) return no(NO_ES_MONTO)
  return conOtra(c, id, ({ montoCentavos: _, ...caja }) => (centavos === null ? caja : { ...caja, montoCentavos: centavos }))
}

/** Una más, al final, con el lugar y el color que siguen. `suId`: el que le toca, si no lo pone este aparato. */
export function conUnaMas(c: CajasDelNegocio, suId?: string): CambioDeCajas {
  if (c.cajas.length >= TOPE_CAJAS) return no(`Caben ${TOPE_CAJAS} cajas.`)
  const libre = (n: string) => !c.cajas.some((x) => igual(x.nombre, n))
  const nombre = [...LUGARES, ...Array.from({ length: TOPE_CAJAS }, (_, i) => `Caja ${i + 1}`)].find(libre)!
  const color = COLORES_DE_CAJA.find((k) => !c.cajas.some((x) => x.color.toLowerCase() === k)) ?? COLORES_DE_CAJA[0]
  const id = suId ?? `c${Math.max(0, ...[...c.cajas, ...c.quitadas].map((x) => Number(/^c(\d+)$/.exec(x.id)?.[1] ?? 0))) + 1}`
  return { ok: true, id, queda: { ...c, cajas: [...c.cajas, { id, nombre, color }], quitadas: c.quitadas.filter((q) => q.id !== id) } }
}

/** Por qué no se puede llamar así, o `null` si sirve. En el corte y en el ticket se distinguen por su nombre. */
export function malNombre(c: CajasDelNegocio, id: string, nombre: string): string | null {
  const limpio = nombreLimpio(nombre)
  if (!limpio) return 'Escribe cómo se llama.'
  if (limpio.length > LARGO_NOMBRE) return `Hasta ${LARGO_NOMBRE} letras.`
  const otra = c.cajas.find((x) => x.id !== id && igual(x.nombre, limpio))
  return otra ? `Ya hay una caja que se llama «${otra.nombre}».` : null
}
export function conNombre(c: CajasDelNegocio, id: string, nombre: string): CambioDeCajas {
  const mal = malNombre(c, id, nombre)
  return mal ? no(mal) : conOtra(c, id, (x) => ({ ...x, nombre: nombreLimpio(nombre) }))
}

export const conColor = (c: CajasDelNegocio, id: string, color: string): CambioDeCajas => (esColor(color) ? conOtra(c, id, (x) => ({ ...x, color })) : no('Ese color no sirve.'))

/** `a`: en qué lugar queda, desde 0. Fuera de la lista, se queda en la orilla. */
export function enOtroLugar(c: CajasDelNegocio, id: string, a: number): CambioDeCajas {
  const suya = c.cajas.find((x) => x.id === id)
  if (!suya) return no(NO_ESTA)
  const demas = c.cajas.filter((x) => x.id !== id)
  const en = Math.min(demas.length, Math.max(0, Math.round(a) || 0))
  return { ok: true, id, queda: { ...c, cajas: [...demas.slice(0, en), suya, ...demas.slice(en)] } }
}

/** «Itzel la tiene abierta desde las 13:00.» */
export function quienLaTiene({ quien, desde, dia }: Tiene, hoy = new Date()) {
  const [corto] = nombreLimpio(quien).split(' ')
  return `${corto} la tiene abierta desde ${dia ? otroDia(dia, hoy).corto : `las ${desde}`}.`
}
/** `tiene`: quién la tiene abierta, si alguien. Con turno no se quita: primero su corte. */
export function sinCaja(c: CajasDelNegocio, id: string, tiene?: Tiene): CambioDeCajas {
  const suya = c.cajas.find((x) => x.id === id)
  if (!suya) return no(NO_ESTA)
  if (tiene) return no(quienLaTiene(tiene), tiene)
  if (c.cajas.length === 1) return no('Siempre queda al menos una caja.')
  return { ok: true, id, queda: { ...c, cajas: c.cajas.filter((x) => x.id !== id), quitadas: [...c.quitadas, suya] } }
}

export function conRegla<K extends keyof Reglas>(c: CajasDelNegocio, cual: K, valor: Reglas[K]): CambioDeCajas {
  if (SIRVE[cual](valor)) return { ok: true, queda: { ...c, reglas: { ...c.reglas, [cual]: valor } } }
  return no(cual === 'comision' && Number(valor) > TOPE_COMISION ? `La comisión llega hasta ${TOPE_COMISION / 100} %.` : 'Ese valor no sirve.')
}

/** Regresa a como estaban `antes`. Las que ya no quedan cuentan como quitadas: si alguna se usó, sus cortes siguen siendo suyos. */
export function deVuelta(antes: CajasDelNegocio, ahora: CajasDelNegocio): CajasDelNegocio {
  const estan = new Set(antes.cajas.map((c) => c.id))
  return { ...antes, quitadas: leerLista([...ahora.cajas, ...ahora.quitadas]).filter((c) => !estan.has(c.id)) }
}

// ─── Cómo se ven ────────────────────────────────────────────────────────────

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
