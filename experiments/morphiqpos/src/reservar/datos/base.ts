import { instanteDe, type Pared } from './fechas'
import { duraPara, planoEnLinea, type Ocupa } from './reglas'
import { DIA_ENTERO, TOPES } from './topes'
import type { Ajustes, Centavos, ConQue, Dia, Dinero, Estado, Mia, Min, No, Pide, Plano, PorqueNo, Publicacion, Respuestas } from './tipos'

// LO QUE EL SERVIDOR DE EJEMPLO SABE. Es una foto que nunca se cambia por dentro: cada acción contesta cómo queda la foto y qué
// sale. En el de verdad cada lista es una tabla (firmas/RL.ts) y las huellas llevan una llave del servidor.

export type Reserva = Readonly<{
  id: string; llave: string; folio: string; estado: Estado
  dia: Dia; min: Min; hasta: Min; personas: number; zona: string; mesa: string | null; laEligio: boolean
  nombre: string; telefono: string; respuestas: Respuestas
  /** Lo que se le pidió ese día y cómo se cancela. Si cambian las reglas, a ésta no. */
  pide: Pide
  cancela: Ajustes['cancela']
  /** Hasta cuándo se guarda la mesa si falta contestar o pagar. */
  vence: number | null
  cambios: number; creada: number
  /** Cuándo se dejó de esperar: no llegó, o se canceló. */
  cerrada?: number
  /** La mesa que tenía antes de sentarla en otra: si no eran ellos, ahí vuelve a esperarse. */
  tenia?: string | null
  /** El corte en que salió el dinero que dejó y se quedó: sale una sola vez. */
  corte?: string
}>
export type Codigo = Readonly<{ envio: string; telefono: string; codigo: string; intentos: number; vence: number; usado: boolean; creado: number; /** Con la misma clave se contesta el mismo, sin mandar otro. */ intento: string }>
export type Aparato = Readonly<{ llave: string; telefono: string; nombre: string; vence: number }>
export type DeTelefono = Readonly<{ faltas: number; visitas: number; bloqueado: number | null; /** La última vez que vino, faltó o se bloqueó. */ ultima: number }>
/** `por-…`: ya se pidió y falta que el proveedor conteste. `raro`: llegó otro monto. `atorado`: el proveedor dijo que no. */
export type EstadoDePago = 'abierto' | 'cerrado' | 'no-paso' | 'pagado' | 'guardada' | 'suelta' | 'por-devolver' | 'devuelto' | 'por-cobrar' | 'cobrado' | 'raro' | 'atorado'
export type Pago = Readonly<{ referencia: string; reserva: string; suyo: string | null; tipo: 'anticipo' | 'garantia'; con: ConQue; monto: Centavos; estado: EstadoDePago; /** Qué no pudo hacer, para volver a intentarlo. */ falta?: 'devolver' | 'cobrar' }>
/** Lo que dice el proveedor. `referencia` es la nuestra: si no la manda, se busca por la suya. */
export type AvisoDePago = Readonly<{ evento: string; referencia?: string; suyo: string; que: 'pagado' | 'guardada' | 'no-paso'; monto: Centavos }>
export type Base = Readonly<{
  reservas: readonly Reserva[]
  codigos: readonly Codigo[]
  aparatos: readonly Aparato[]
  telefonos: Readonly<Record<string, DeTelefono>>
  pagos: readonly Pago[]
  avisos: readonly string[]
  /** Avisos que llegaron antes de saber de qué pago eran. */
  sueltos: readonly AvisoDePago[]
  /** Lo que se cuenta para los topes. */
  golpes: readonly Readonly<{ de: string; cuando: number }>[]
  intentos: Readonly<Record<string, string>>
}>
export const BASE_VACIA: Base = { reservas: [], codigos: [], aparatos: [], telefonos: {}, pagos: [], avisos: [], sueltos: [], golpes: [], intentos: {} }

/** De dónde viene la petición. En el servidor: la dirección de red y la cookie. */
export type Quien = Readonly<{ red: string; aparato: string | null }>
export type Ctx = Readonly<{
  ahora: number
  pared: Pared
  zona: string
  ajustes: Ajustes
  publicacion: Publicacion
  plano: Plano
  /** Lo que ya ocupan las mesas con gente y las reservas de la casa. */
  piso: readonly Ocupa[]
  azar: (bytes: number) => Uint8Array
  /** El reto contra robots, comprobado con su proveedor. */
  reto: (respuesta: string) => boolean
}>
export type Queda<T> = Readonly<{ base: Base; sale: T }>

export const no = (porque: PorqueNo, mas: Partial<No> = {}): No => ({ ok: false, porque, ...mas })
export const cierra = (c: Ctx) => c.publicacion.estado !== 'publicada'

// ─── Llaves, folios y huellas ───────────────────────────────────────────────

const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
/** 32 bytes al azar. */
export function llaveNueva(c: Ctx): string {
  const bits = [...c.azar(32)].map((b) => b.toString(2).padStart(8, '0')).join('')
  return (bits.match(/.{1,6}/g) ?? []).map((x) => LETRAS[parseInt(x.padEnd(6, '0'), 2)]).join('')
}
/** Sin las que se confunden al decirlas: 0 y O, 1, I y L. */
const DEL_FOLIO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export function folioNuevo(c: Ctx, usados: readonly string[]): string {
  const parejas = 256 - (256 % DEL_FOLIO.length)
  for (;;) {
    const f = [...c.azar(24)].filter((b) => b < parejas).slice(0, 7).map((b) => DEL_FOLIO[b % DEL_FOLIO.length]).join('')
    if (f.length === 7 && !usados.includes(f)) return f
  }
}
export function codigoNuevo(c: Ctx): string {
  for (;;) {
    const n = c.azar(4).reduce((s, b) => s * 256 + b, 0)
    if (n < 4_294_000_000) return String(n % 10 ** TOPES.codigo.cifras).padStart(TOPES.codigo.cifras, '0')
  }
}
/** En la demostración, sólo para no dejar escrito el número. En el servidor es un HMAC con su llave. */
export function huella(texto: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (const x of texto) {
    a = Math.imul(a ^ x.codePointAt(0)!, 2654435761)
    b = Math.imul(b ^ x.codePointAt(0)!, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `h${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`
}

/** Las diez cifras de un teléfono de México, o `null`. */
export function telefonoDe(x: unknown): string | null {
  if (typeof x !== 'string' || x.length > 30) return null
  const t = x.replace(/[\s().-]/g, '')
  const n = /^(?:\+?52)1?(\d{10})$/.exec(t)?.[1] ?? t
  return /^[2-9]\d{9}$/.test(n) ? n : null
}
export const esId = (x: unknown): x is string => typeof x === 'string' && /^[\w.:-]{1,64}$/.test(x)

// ─── Los topes ──────────────────────────────────────────────────────────────

export const cuantos = (b: Base, de: string, ahora: number, rato: number) => b.golpes.filter((g) => g.de === de && g.cuando > ahora - rato).length
export const golpea = (b: Base, ahora: number, ...de: readonly string[]): Base => ({ ...b, golpes: [...b.golpes.filter((g) => g.cuando > ahora - DIA_ENTERO), ...de.map((x) => ({ de: x, cuando: ahora }))] })
/** Segundos para que se desocupe un lugar en ese tope. */
export const enCuanto = (b: Base, de: string, ahora: number, rato: number) => Math.max(1, Math.ceil((Math.min(...b.golpes.filter((g) => g.de === de && g.cuando > ahora - rato).map((g) => g.cuando)) + rato - ahora) / 1000))

// ─── Las reservas ───────────────────────────────────────────────────────────

/** Lo que falta contestar o pagar se vence solo: se revisa al leer, nadie tiene que barrer. */
export const estadoDe = (r: Reserva, ahora: number): Estado => (r.vence !== null && r.vence <= ahora ? 'vencida' : r.estado)
const VIVAS: readonly Estado[] = ['por-pagar', 'por-contestar', 'confirmada', 'sentada']
export const viva = (r: Reserva, ahora: number) => VIVAS.includes(estadoDe(r, ahora))
export const empieza = (r: Pick<Reserva, 'dia' | 'min'>, zona: string) => instanteDe(r.dia, r.min, zona)
/** Hasta cuándo se cancela gratis. `null`: siempre. */
export const cancelaHasta = (r: Reserva, zona: string) => (r.cancela.cobra && r.pide.cobro !== 'nada' ? empieza(r, zona) - r.cancela.horas * 3_600_000 : null)

/** Todo lo que ocupa lugar. `menos`: la que se está cambiando. */
export const ocupado = (b: Base, c: Ctx, menos?: string): readonly Ocupa[] => [
  ...c.piso,
  ...b.reservas.filter((r) => r.id !== menos && viva(r, c.ahora)).map((r) => ({ mesa: r.mesa, dia: r.dia, desde: r.min, hasta: r.hasta, personas: r.personas, enLinea: true })),
]
export const conReserva = (b: Base, r: Reserva): Base => ({ ...b, reservas: b.reservas.some((x) => x.id === r.id) ? b.reservas.map((x) => (x.id === r.id ? r : x)) : [...b.reservas, r] })
export const deLlave = (b: Base, llave: unknown) => (typeof llave === 'string' && llave.length > 20 ? b.reservas.find((r) => r.llave === llave) : undefined)
const SIN_HISTORIA: DeTelefono = { faltas: 0, visitas: 0, bloqueado: null, ultima: 0 }
export const deTelefono = (b: Base, telefono: string) => b.telefonos[huella(telefono)] ?? SIN_HISTORIA
export const conTelefono = (b: Base, telefono: string, cambia: Partial<DeTelefono>): Base => ({ ...b, telefonos: { ...b.telefonos, [huella(telefono)]: { ...deTelefono(b, telefono), ...cambia } } })
export const aparatoDe = (b: Base, q: Quien, ahora: number) => (q.aparato ? b.aparatos.find((a) => a.llave === huella(q.aparato!) && a.vence > ahora) : undefined)

/** Hasta cuándo se espera a que contesten o paguen: su plazo, y nunca pegado a la hora de llegar. */
export const plazo = (r: Pick<Reserva, 'dia' | 'min'>, c: Ctx, cuanto: number) => Math.max(c.ahora + TOPES.apartado, Math.min(c.ahora + cuanto, empieza(r, c.zona) - TOPES.aTiempo))

// ─── Su dinero ──────────────────────────────────────────────────────────────

const ENTRO: readonly EstadoDePago[] = ['pagado', 'por-devolver', 'devuelto', 'cobrado']
const suma = (p: readonly Pago[]) => p.reduce((t, x) => t + x.monto, 0)
/** Todo sale de sus pagos, uno por uno: nada se anota dos veces. */
export function dineroDe(b: Base, r: Reserva): Readonly<{ pagado: Centavos; devuelto: Centavos; /** Lo que sigue aquí. */ neto: Centavos; garantizada: boolean; cubierta: boolean; dinero: Dinero }> {
  const suyos = b.pagos.filter((p) => p.reserva === r.id)
  const en = (...e: readonly EstadoDePago[]) => suyos.filter((p) => e.includes(p.estado))
  const neto = suma(en('pagado', 'cobrado'))
  const garantizada = en('guardada', 'por-cobrar').length > 0
  return {
    pagado: suma(en(...ENTRO)) + suma(suyos.filter((p) => p.estado === 'atorado' && p.falta === 'devolver')), devuelto: suma(en('devuelto')), neto, garantizada,
    cubierta: r.pide.cobro === 'nada' || neto >= r.pide.total || (r.pide.cobro === 'garantia' && garantizada),
    dinero: en('raro', 'atorado').length ? 'por-revisar' : en('por-devolver', 'por-cobrar').length ? 'en-camino' : 'bien',
  }
}

/** Cómo va hoy: lo que se quedó en una que nadie contestó también lo tiene que ver una persona. */
export function suDinero(b: Base, r: Reserva, ahora: number): ReturnType<typeof dineroDe> {
  const d = dineroDe(b, r)
  return d.neto > 0 && estadoDe(r, ahora) === 'vencida' ? { ...d, dinero: 'por-revisar' } : d
}

/** La reserva como la ve quien la hizo: sin su teléfono y sin nada de cómo trabaja el restaurante. */
export function laMia(b: Base, r: Reserva, c: Ctx): Mia {
  const estado = estadoDe(r, c.ahora)
  const [mesa, zona] = [r.mesa ? c.plano.mesas.find((m) => m.id === r.mesa) : undefined, c.plano.zonas.find((z) => z.id === r.zona)]
  const falta = empieza(r, c.zona) > c.ahora
  const espera = estado === 'por-pagar' || estado === 'por-contestar' || estado === 'confirmada'
  const { pagado, devuelto, neto, garantizada, dinero } = suDinero(b, r, c.ahora)
  const yaPuso = neto > 0 || garantizada
  const gratis = cancelaHasta(r, c.zona)
  const aTiempo = gratis === null || c.ahora <= gratis
  const bloqueada = !!r.telefono && deTelefono(b, r.telefono).bloqueado !== null
  return {
    llave: r.llave, folio: r.folio, estado, personas: r.personas, dia: r.dia, min: r.min, dura: r.hasta - r.min,
    lugar: zona ? { zona: zona.nombre, ...(r.laEligio && mesa && { mesa: mesa.nombre, mesaId: mesa.id }) } : null,
    nombre: r.nombre, pide: r.pide, pagado, garantizada, hasta: espera ? r.vence : null, cancelaHasta: gratis, devuelto, dinero,
    puede: { cambiar: falta && !bloqueada && (estado === 'confirmada' || estado === 'por-contestar') && r.cambios < TOPES.cambiosPorReserva && (!yaPuso || (aTiempo && !c.ajustes.siempre.revisa)), cancelar: falta && espera, pagar: estado === 'por-pagar' },
  }
}
export const acabaA = (c: Ctx, min: Min, personas: number) => min + duraPara(c.ajustes, personas)
export const deLaCasa = (c: Ctx) => planoEnLinea(c.ajustes, c.plano)
