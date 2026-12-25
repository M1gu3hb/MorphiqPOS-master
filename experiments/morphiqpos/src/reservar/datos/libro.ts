import { acabaA, conReserva, conTelefono, deTelefono, dineroDe, empieza, estadoDe, huella, no, ocupado, plazo, suDinero, viva, type Base, type Ctx, type Queda, type Reserva } from './base'
import { entreDias } from './fechas'
import { alSoltarla, carga, porArreglar, type ConDinero, type Mueve } from './pagos'
import { seEncima } from './reglas'
import { DIA_ENTERO, TOPES } from './topes'
import type { DelLibro, Dia, Min, No, PorqueNo } from './tipos'

// EL LIBRO DEL RESTAURANTE. Aquí sí se ve quién viene, su teléfono y si ya ha faltado: sólo con sesión. Faltar es algo que dice una
// persona, nunca el sistema.

const UN_ANO = 365 * DIA_ENTERO
type Hecho = Readonly<{ ok: true } & ConDinero> | No
const hecho = (base: Base, mueve: readonly Mueve[] = []): Queda<Hecho> => ({ base, sale: { ok: true, ...(mueve.length && { mueve }) } })
const nada = (base: Base, porque: PorqueNo): Queda<Hecho> => ({ base, sale: no(porque) })
type Con = { id: string }
const deId = (b: Base, id: unknown) => b.reservas.find((r) => r.id === id)

const VACIOS: readonly string[] = ['cancelada', 'rechazada', 'vencida']
/** Los últimos cuatro, para quien atiende el piso. */
const tapado = (t: string) => (t ? `•••• ${t.slice(-4)}` : '')

export function delLibro(r: Reserva, b: Base, c: Ctx, completo = false): DelLibro {
  const { faltas, visitas } = deTelefono(b, r.telefono)
  const mesa = c.plano.mesas.find((m) => m.id === r.mesa)
  const { neto: pagado, devuelto, garantizada, ...su } = suDinero(b, r, c.ahora)
  // Pasó su día y nadie dijo si llegó: lo que dejó lo tiene que ver una persona, o no saldría en ningún lado.
  const dinero = pagado > 0 && r.estado === 'confirmada' && r.dia < c.pared.dia ? 'por-revisar' : su.dinero
  return {
    id: r.id, folio: r.folio, estado: estadoDe(r, c.ahora), dia: r.dia, min: r.min, dura: r.hasta - r.min, personas: r.personas, nombre: r.nombre, telefono: completo ? r.telefono : tapado(r.telefono), respuestas: r.respuestas,
    zona: c.plano.zonas.find((z) => z.id === r.zona)?.nombre ?? '', mesa: mesa ? { id: mesa.id, nombre: mesa.nombre } : null, laEligio: r.laEligio, pide: r.pide, pagado, garantizada, devuelto, dinero, revisa: porArreglar(b, r, c.ahora),
    hasta: r.vence, faltas, visitas, creada: r.creada, enCorte: !!r.corte,
  }
}
/** `completo`: el teléfono entero, sólo para dueña, administración y gerencia. */
export const libro = (b: Base, c: Ctx, { dia, completo }: { dia: Dia; completo?: boolean }): readonly DelLibro[] =>
  b.reservas
    // Quien no pagó a tiempo no le interesa a nadie, salvo que haya dinero por arreglar.
    .filter((r) => r.dia === dia && !(estadoDe(r, c.ahora) === 'vencida' && r.estado === 'por-pagar' && suDinero(b, r, c.ahora).dinero === 'bien'))
    .sort((x, y) => x.min - y.min || x.creada - y.creada)
    .map((r) => delLibro(r, b, c, completo))
/** Lo que espera respuesta, de cualquier día: lo que antes se vence, primero. */
export const porContestar = (b: Base, c: Ctx, { completo }: { completo?: boolean } = {}): readonly DelLibro[] => b.reservas.filter((r) => estadoDe(r, c.ahora) === 'por-contestar').sort((x, y) => x.vence! - y.vence!).map((r) => delLibro(r, b, c, completo))
/** El dinero que alguien tiene que ver, de cualquier día. */
export const porRevisar = (b: Base, c: Ctx, { completo }: { completo?: boolean } = {}): readonly DelLibro[] => b.reservas.map((r) => delLibro(r, b, c, completo)).filter((r) => r.dinero === 'por-revisar')
/** Cuántas quedan en pie cada día: para el renglón de días del libro. */
export const cuentaDias = (b: Base, c: Ctx, { dias }: { dias: readonly Dia[] }): readonly Readonly<{ dia: Dia; reservas: number; personas: number }>[] =>
  dias.map((dia) => {
    const suyas = b.reservas.filter((r) => r.dia === dia && !VACIOS.includes(estadoDe(r, c.ahora)) && r.estado !== 'por-pagar')
    return { dia, reservas: suyas.length, personas: suyas.reduce((t, r) => t + r.personas, 0) }
  })

export function acepta(b: Base, c: Ctx, _: unknown, { id }: Con): Queda<Hecho> {
  const r = deId(b, id)
  if (!r || estadoDe(r, c.ahora) !== 'por-contestar') return nada(b, 'ya-no-se-puede')
  return hecho(conReserva(b, !dineroDe(b, r).cubierta ? { ...r, estado: 'por-pagar', vence: plazo(r, c, TOPES.pagarYaAceptada) } : { ...r, estado: 'confirmada', vence: null }))
}
function suelta(b: Base, c: Ctx, id: string, estado: 'rechazada' | 'cancelada', desde: readonly string[]): Queda<Hecho> {
  const r = deId(b, id)
  if (!r || !desde.includes(estadoDe(r, c.ahora))) return nada(b, 'ya-no-se-puede')
  const d = alSoltarla(b, r, false)
  return hecho(conReserva(d.base, { ...r, estado, vence: null, cerrada: c.ahora }), d.mueve)
}
export const rechaza = (b: Base, c: Ctx, _: unknown, { id }: Con) => suelta(b, c, id, 'rechazada', ['por-contestar'])
/** La cancela el restaurante: se devuelve completo a cualquier hora. */
export const cancelaCasa = (b: Base, c: Ctx, _: unknown, { id }: Con) => suelta(b, c, id, 'cancelada', ['por-contestar', 'por-pagar', 'confirmada'])

type Cita = Readonly<{ dia: Dia; desde: Min; hasta: Min }>
const citaDe = (r: Reserva): Cita => ({ dia: r.dia, desde: r.min, hasta: r.hasta })
/** ¿Esa mesa ya tiene a alguien en ese rato? `menos`: la que se está moviendo. */
const tomada = (b: Base, c: Ctx, mesa: string, cita: Cita, menos?: string) => ocupado(b, c, menos).some((o) => o.mesa === mesa && seEncima(o, cita))
/** Las reservas que tienen esa mesa en ese rato, sin contar a la gente que está ahí ahora. */
const deReservas = (b: Base, c: Ctx, mesa: string, cita: Cita, menos?: string) => b.reservas.filter((r) => r.id !== menos && r.mesa === mesa && viva(r, c.ahora) && seEncima(citaDe(r), cita))
/** De las que ya no se esperan, el dinero que se queda en la casa y todavía no sale en ningún corte. */
export const seQuedan = (b: Base) =>
  b.reservas.flatMap((r) => {
    const { neto } = dineroDe(b, r)
    if (!neto || r.cerrada === undefined || r.corte || (r.estado !== 'no-llego' && r.estado !== 'cancelada')) return []
    return [{ folio: r.folio, quien: r.nombre || r.folio, monto: neto, porque: r.estado }]
  })
/** Ya salieron en un corte: ahí quedan, y en ningún otro. */
export const salioEnCorte = (b: Base, _: Ctx, __: unknown, { folios, corte }: { folios: readonly string[]; corte: string }): Queda<Hecho> =>
  hecho({ ...b, reservas: b.reservas.map((r) => (folios.includes(r.folio) && !r.corte ? { ...r, corte } : r)) })
/** La reserva en línea que ya tiene esa mesa hoy a esa hora. La casa le pregunta antes de apartarla por su lado. */
export function yaTiene(b: Base, c: Ctx, { mesa, min, personas, menos }: { mesa: string; min: Min; personas: number; menos?: string }): Reserva | null {
  const cita = { dia: c.pared.dia, desde: min, hasta: acabaA(c, min, personas) }
  return deReservas(b, c, mesa, cita, menos).find((r) => r.estado !== 'sentada') ?? null
}
/** ¿Se le puede dar esa mesa a la hora de su reserva? */
export const seLePuedeDar = (b: Base, c: Ctx, { id, mesa }: Con & { mesa: string }): boolean => {
  const r = deId(b, id)
  return !!r && !tomada(b, c, mesa, citaDe(r), r.id)
}

/** Cualquier mesa, también las que no se dan en línea. Cuántos caben lo decide quien la pone. */
export function poneMesa(b: Base, c: Ctx, _: unknown, { id, mesa }: Con & { mesa: string }): Queda<Hecho> {
  const [r, m] = [deId(b, id), c.plano.mesas.find((x) => x.id === mesa)]
  if (!r || !m || !viva(r, c.ahora) || r.estado === 'sentada') return nada(b, 'ya-no-se-puede')
  if (tomada(b, c, m.id, citaDe(r), r.id)) return nada(b, 'ocupada')
  return hecho(conReserva(b, { ...r, mesa: m.id, zona: m.zona }))
}
/** Llegaron. `mesa`: en otra que no era la suya. `ya`: son los que ya están sentados ahí, así que nadie les gana el lugar. */
export function sienta(b: Base, c: Ctx, _: unknown, { id, mesa, ya }: Con & { mesa?: string; ya?: boolean }): Queda<Hecho> {
  const r = deId(b, id)
  if (r?.estado !== 'confirmada' || r.dia !== c.pared.dia) return nada(b, 'ya-no-se-puede')
  const m = c.plano.mesas.find((x) => x.id === (mesa ?? r.mesa))
  if (!m) return nada(b, 'ya-no-se-puede')
  if (m.id !== r.mesa && !ya && tomada(b, c, m.id, citaDe(r), r.id)) return nada(b, 'ocupada')
  return hecho(conTelefono(conReserva(b, { ...r, estado: 'sentada', mesa: m.id, zona: m.zona, ...(m.id !== r.mesa && { tenia: r.mesa }) }), r.telefono, { visitas: deTelefono(b, r.telefono).visitas + 1, ultima: c.ahora }))
}
/** Vuelve a esperarse en su mesa. Si mientras la tomó otra reserva, se queda sin mesa y se le pone otra. */
function espera(b: Base, c: Ctx, { tenia, cerrada: _, ...r }: Reserva): Base {
  const m = c.plano.mesas.find((x) => x.id === (tenia === undefined ? r.mesa : tenia))
  const suya = m && !deReservas(b, c, m.id, citaDe(r), r.id).length ? m : null
  return conReserva(b, { ...r, estado: 'confirmada', mesa: suya?.id ?? null, zona: suya?.zona ?? r.zona })
}
/** No eran ellos, o se deshizo el sentarla. */
export function levanta(b: Base, c: Ctx, _: unknown, { id }: Con): Queda<Hecho> {
  const r = deId(b, id)
  if (r?.estado !== 'sentada' || r.dia !== c.pared.dia) return nada(b, 'ya-no-se-puede')
  return hecho(conTelefono(espera(b, c, r), r.telefono, { visitas: Math.max(0, deTelefono(b, r.telefono).visitas - 1) }))
}
/** Sólo pasada la tolerancia. */
export function noLlego(b: Base, c: Ctx, _: unknown, { id }: Con): Queda<Hecho> {
  const r = deId(b, id)
  if (!r || r.estado !== 'confirmada') return nada(b, 'ya-no-se-puede')
  if (c.ahora < empieza(r, c.zona) + c.ajustes.tolerancia * 60_000) return nada(b, 'muy-pronto')
  return hecho(conTelefono(conReserva(b, { ...r, estado: 'no-llego', cerrada: c.ahora }), r.telefono, { faltas: deTelefono(b, r.telefono).faltas + 1, ultima: c.ahora }))
}
/** Se marcó por error, o llegó tarde. Ese mismo día, si no se le ha cobrado y si su anticipo no salió ya en un corte. */
export function siLlego(b: Base, c: Ctx, _: unknown, { id }: Con): Queda<Hecho> {
  const r = deId(b, id)
  const seLeCobro = b.pagos.some((p) => p.reserva === id && (p.estado === 'por-cobrar' || p.estado === 'cobrado' || p.falta === 'cobrar'))
  if (r?.estado !== 'no-llego' || r.corte || seLeCobro || r.dia !== c.pared.dia) return nada(b, 'ya-no-se-puede')
  return hecho(conTelefono(espera(b, c, r), r.telefono, { faltas: Math.max(0, deTelefono(b, r.telefono).faltas - 1) }))
}
export function cobraGarantia(b: Base, c: Ctx, __: unknown, { id }: Con): Queda<Hecho> {
  const r = deId(b, id)
  const { base, mueve } = r?.estado === 'no-llego' ? carga(b, r) : { base: b, mueve: [] }
  return r && mueve.length ? hecho(conReserva(base, { ...r, cerrada: c.ahora }), mueve) : nada(b, 'ya-no-se-puede')
}

export function bloquea(b: Base, c: Ctx, _: unknown, { id }: Con): Queda<Hecho> {
  const r = deId(b, id)
  return r?.telefono ? hecho(conTelefono(b, r.telefono, { bloqueado: c.ahora, ultima: c.ahora })) : nada(b, 'no-encontrada')
}
export function desbloquea(b: Base, _: Ctx, __: unknown, { bloqueo }: { bloqueo: string }): Queda<Hecho> {
  const t = b.telefonos[bloqueo]
  return t ? hecho({ ...b, telefonos: { ...b.telefonos, [bloqueo]: { ...t, bloqueado: null } } }) : nada(b, 'no-encontrada')
}
export type Bloqueado = Readonly<{ bloqueo: string; quien: string; desde: number }>
/** A quién se bloqueó. Si sus datos ya se borraron, sólo queda la fecha. */
export const bloqueados = (b: Base): readonly Bloqueado[] =>
  Object.entries(b.telefonos)
    .filter(([, t]) => t.bloqueado !== null)
    .map(([k, t]) => ({ bloqueo: k, quien: [...b.reservas].reverse().find((r) => r.telefono && huella(r.telefono) === k)?.nombre ?? '', desde: t.bloqueado! }))
    .sort((x, y) => y.desde - x.desde)

/** Pasada la fecha, quedan el día, las personas y el dinero, sin decir de quién eran. */
export function limpiaViejos(b: Base, c: Ctx): Queda<{ ok: true }> {
  const vieja = (r: Reserva) => entreDias(r.dia, c.pared.dia) > c.ajustes.guardaDias
  // Las alergias son de salud: se borran al día siguiente, no con lo demás.
  const sinSalud = (r: Reserva): Reserva => {
    const { alergias, ...respuestas } = r.respuestas
    return alergias && entreDias(r.dia, c.pared.dia) > 0 ? { ...r, respuestas } : r
  }
  const reservas = b.reservas.map((r) => (r.telefono && vieja(r) ? { ...r, nombre: '', telefono: '', respuestas: {}, llave: '' } : sinSalud(r)))
  const quedan = new Set(reservas.filter((r) => r.telefono).map((r) => r.id))
  return {
    base: {
      ...b, reservas, codigos: b.codigos.filter((x) => x.vence > c.ahora), aparatos: b.aparatos.filter((x) => x.vence > c.ahora), golpes: b.golpes.filter((g) => g.cuando > c.ahora - DIA_ENTERO),
      intentos: Object.fromEntries(Object.entries(b.intentos).filter(([, id]) => quedan.has(id))),
      // Las faltas se olvidan al año. Un bloqueo sigue hasta que lo quiten.
      telefonos: Object.fromEntries(Object.entries(b.telefonos).filter(([, t]) => t.bloqueado !== null || t.ultima > c.ahora - UN_ANO)),
    },
    sale: { ok: true },
  }
}
