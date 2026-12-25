import { diaDeSemana, entreDias, instanteDe, sumaDias, type Pared } from './fechas'
import { TOPES } from './topes'
import type { Ajustes, Centavos, Cuando, Dia, DiaLibre, HoraLibre, Lugar, Lugares, MesaDelPlano, Min, Monto, Parecida, Pide, Plano, PorqueNo, Trato } from './tipos'

// QUÉ HAY Y QUÉ SE PIDE. Puras cuentas: reciben lo que el negocio eligió, su plano y lo que ya está ocupado, y contestan. No leen
// el reloj ni guardan nada. Las usa la demostración y las puede usar el servidor tal cual.

export { TOPES } from './topes'

/** Lo menos que queda de servicio para dar una mesa. */
const PARA_CENAR: Min = 60
/** Con estas mesas o menos, se dice que quedan pocas. */
const POCAS = 2

/** Algo que ocupa lugar. `mesa` en `null`: todavía no la tiene. `enLinea`: gasta de los lugares que se dan en línea. */
export type Ocupa = Readonly<{ mesa: string | null; dia: Dia; desde: Min; hasta: Min; personas: number; enLinea: boolean }>
type Donde = Readonly<{ ajustes: Ajustes; plano: Plano; ocupa: readonly Ocupa[] }>
type Reloj = Readonly<{ ahora: Pared; zona: string }>

// ─── Qué se pide ────────────────────────────────────────────────────────────

const toca = (c: Cuando, { personas, dia, min }: { personas: number; dia: Dia; min: Min }) =>
  c.tipo === 'personas' ? personas >= c.desde : c.tipo === 'dias' ? c.dias.includes(diaDeSemana(dia)) : c.tipo === 'fecha' ? c.dia === dia : min >= c.desde
const totalDe = (m: Monto, personas: number): Centavos => Math.min(TOPES.montoMaximo, m.por === 'persona' ? m.centavos * personas : m.centavos)

/** Lo que se le pide a esta reserva. Si le tocan varias reglas, se suman: de los montos queda el mayor. */
export function quePide(a: Ajustes, p: { personas: number; dia: Dia; min: Min; faltas: number }): Pide {
  const falto = p.faltas >= a.siFalto.desde && a.siFalto.pide !== 'nada'
  const delQueFalto: Trato = a.siFalto.pide === 'reviso' ? { revisa: true, cobro: 'nada' } : { revisa: false, cobro: 'anticipo', monto: a.siFalto.monto }
  const tratos: readonly (readonly [Pide['porque'], Trato])[] = [
    ['siempre', a.siempre],
    ...a.reglas.filter((r) => toca(r.cuando, p)).map((r) => ['regla', r.trato] as const),
    ...(falto ? [['falto', delQueFalto] as const] : []),
  ]
  const nada: Pide = { revisa: false, cobro: 'nada', total: 0, porque: 'siempre' }
  return tratos.reduce<Pide>((hay, [porque, t]) => {
    const total = t.cobro === 'nada' ? 0 : totalDe(t.monto, p.personas)
    // Un anticipo le gana a una garantía del mismo monto: ya está pagado.
    const gana = total > hay.total || (total > 0 && total === hay.total && t.cobro === 'anticipo' && hay.cobro === 'garantia')
    const cambia = gana || (t.revisa && !hay.revisa)
    return { revisa: hay.revisa || t.revisa, cobro: gana ? t.cobro : hay.cobro, total: gana ? total : hay.total, porque: cambia ? porque : hay.porque }
  }, nada)
}

// ─── A qué horas ────────────────────────────────────────────────────────────

export const duraPara = (a: Ajustes, personas: number): Min => (personas >= a.dura.grandeDesde ? a.dura.grande : a.dura.chica)
/** Las horas de ese día, sin ver si hay lugar. */
export const horasDelDia = (a: Ajustes, dia: Dia): readonly Min[] =>
  a.cerrados.includes(dia)
    ? []
    : a.semana[diaDeSemana(dia)].flatMap((t) => {
        const primera = Math.ceil(t.desde / a.cada) * a.cada
        return Array.from({ length: Math.max(0, Math.floor((t.hasta - PARA_CENAR - primera) / a.cada) + 1) }, (_, i) => primera + i * a.cada)
      })
/** Minutos que faltan para esa hora. */
export const faltanPara = ({ ahora, zona }: Reloj, dia: Dia, min: Min) => {
  const dias = entreDias(ahora.dia, dia)
  // De lejos no importa una hora de más o de menos; de cerca, sí: ahí se mide con el reloj de verdad.
  return Math.abs(dias) > 8 ? dias * 1440 + min - ahora.min : Math.round((instanteDe(dia, min, zona) - instanteDe(ahora.dia, ahora.min, zona)) / 60_000)
}
/** Por qué no se da esa hora, sin ver si hay lugar. `null`: sí se da. */
export function porqueNoEsHora(a: Ajustes, reloj: Reloj, dia: Dia, min: Min): PorqueNo | null {
  if (entreDias(reloj.ahora.dia, dia) > a.antes.maximoDias) return 'muy-lejos'
  if (!horasDelDia(a, dia).includes(min)) return 'dia-cerrado'
  const faltan = faltanPara(reloj, dia, min)
  return faltan <= 0 || faltan < a.antes.minimo ? 'muy-pronto' : null
}

// ─── Qué mesas ──────────────────────────────────────────────────────────────

/** El plano sin lo que no se da en línea. */
export function planoEnLinea(a: Ajustes, p: Plano): Plano {
  const zonas = p.zonas.filter((z) => !a.zonasFuera.includes(z.id))
  const mesas = p.mesas.filter((m) => !a.mesasFuera.includes(m.id) && zonas.some((z) => z.id === m.zona))
  return { pisos: p.pisos.filter((x) => zonas.some((z) => z.piso === x.id)), zonas, mesas }
}
/** Caben, y no se quedan con una mesa enorme: dos personas no se llevan la de ocho. */
export const cabe = (m: MesaDelPlano, personas: number) => m.sillas >= personas && m.sillas <= Math.max(4, personas * 2)

type Rato = Readonly<{ dia: Dia; desde: Min; hasta: Min }>
/** Lo que pasa cerca de ese día, contado desde sus doce de la noche: lo que se alarga de un día al otro sigue ocupando. */
function cercaDe<T extends Rato>(ocupa: readonly T[], dia: Dia): readonly T[] {
  const [ayer, manana] = [sumaDias(dia, -1), sumaDias(dia, 1)]
  return ocupa.flatMap((o) => {
    if (o.dia === dia) return [o]
    const corre = o.dia === ayer ? -1440 : o.dia === manana ? 1440 : 0
    return corre ? [{ ...o, dia, desde: o.desde + corre, hasta: o.hasta + corre }] : []
  })
}
const sePisan = (a: Rato, b: Rato) => a.desde < b.hasta && b.desde < a.hasta
/** ¿Se pisan estos dos ratos? Con la hora de verdad: las 5:00 de esta noche van justo antes de las 6:00 de mañana. */
export const seEncima = (a: Rato, b: Rato): boolean => cercaDe([a], b.dia).some((x) => sePisan(x, b))

type Cita = Donde & Readonly<{ dia: Dia; min: Min; personas: number }>
/** Las mesas que se pueden dar en esa cita. */
function libresEn({ ajustes: a, plano, ocupa, dia, min, personas }: Cita): readonly MesaDelPlano[] {
  const hasta = min + duraPara(a, personas)
  const tomadas = new Set(cercaDe(ocupa, dia).filter((o) => sePisan(o, { dia, desde: min, hasta })).map((o) => o.mesa))
  return planoEnLinea(a, plano).mesas.filter((m) => cabe(m, personas) && !tomadas.has(m.id))
}
/** Los lugares que quedan en línea durante toda esa cita. */
export function lugaresQueQuedan({ ajustes: a, ocupa, dia, min, personas }: Omit<Cita, 'plano'>): number {
  const hasta = min + duraPara(a, personas)
  const en = cercaDe(ocupa.filter((o) => o.enLinea), dia).filter((o) => sePisan(o, { dia, desde: min, hasta }))
  // Lo más lleno que llega a estar pasa justo cuando alguien se sienta.
  const lleno = [min, ...en.map((o) => Math.max(min, o.desde))].map((t) => en.reduce((s, o) => s + (o.desde <= t && t < o.hasta ? o.personas : 0), 0))
  return a.enLinea - Math.max(0, ...lleno)
}
/** El banco de la barra es de quien viene solo y lo escogió. */
const deAsiento = (m: MesaDelPlano) => m.forma !== 'banco'

/** La mesa que se le daría: la más justa. `seccion`: sólo en ésa. (No `zona`: así se llama también la zona horaria.) */
export const mesaPara = (c: Cita & { seccion?: string }): MesaDelPlano | null =>
  [...libresEn(c)].filter((m) => (c.seccion ? m.zona === c.seccion : deAsiento(m))).sort((x, y) => x.sillas - y.sillas)[0] ?? null

/** Libre u ocupada, y nada más. */
export function lugaresDe(c: Cita): Lugares {
  const hay = lugaresQueQuedan(c) >= c.personas
  const libres = hay ? libresEn(c) : []
  const p = planoEnLinea(c.ajustes, c.plano)
  return { mesas: p.mesas.map(({ id }) => ({ id, libre: libres.some((m) => m.id === id) })), zonas: p.zonas.map(({ id }) => ({ id, libre: libres.some((m) => m.zona === id) })) }
}

const cuantoHay = (c: Cita): HoraLibre['hay'] => {
  if (lugaresQueQuedan(c) < c.personas) return 'no'
  const n = libresEn(c).filter((m) => c.ajustes.elige !== 'asignan' || deAsiento(m)).length
  return n === 0 ? 'no' : n <= POCAS ? 'pocas' : 'si'
}
type Consulta = Donde & Reloj & Readonly<{ personas: number }>
export const horasDe = (c: Consulta & { dia: Dia; faltas: number }): readonly HoraLibre[] =>
  horasDelDia(c.ajustes, c.dia)
    .filter((min) => porqueNoEsHora(c.ajustes, c, c.dia, min) === null)
    .map((min) => ({ min, hay: cuantoHay({ ...c, min }), pide: quePide(c.ajustes, { ...c, min }) }))

export const diasDe = (c: Consulta): readonly DiaLibre[] =>
  Array.from({ length: c.ajustes.antes.maximoDias + 1 }, (_, i) => {
    const dia = sumaDias(c.ahora.dia, i)
    const horas = horasDelDia(c.ajustes, dia).filter((min) => porqueNoEsHora(c.ajustes, c, dia, min) === null)
    return { dia, hay: !horas.length ? 'cerrado' : horas.some((min) => cuantoHay({ ...c, dia, min }) !== 'no') ? 'si' : 'lleno' }
  })

// ─── Lo más parecido ────────────────────────────────────────────────────────

const mesaONombre = (m: MesaDelPlano) => (/^\d+$/.test(m.nombre) ? `Mesa ${m.nombre}` : m.nombre)
const nombreDeZona = (p: Plano, id: string) => p.zonas.find((z) => z.id === id)?.nombre ?? ''
export const nombreDeMesa = (p: Plano, m: MesaDelPlano) => [mesaONombre(m), nombreDeZona(p, m.zona)].filter(Boolean).join(', ')

/** Cuando lo que quería ya no se puede: otra mesa a esa hora, las horas de junto y otro día. Tres, y ninguna obliga a empezar de nuevo. */
export function parecidasA(c: Consulta & { dia: Dia; min: Min; faltas: number; lugar: Lugar }): readonly Parecida[] {
  const { ajustes: a, plano, lugar } = c
  const seccion = lugar && 'zona' in lugar ? lugar.zona : lugar ? plano.mesas.find((m) => m.id === lugar.mesa)?.zona : undefined
  const cita = (dia: Dia, min: Min): Parecida | null => {
    if (porqueNoEsHora(a, c, dia, min) || cuantoHay({ ...c, dia, min }) === 'no') return null
    if (a.elige === 'asignan') return { dia, min, lugar: null, nombre: '' }
    const m = (seccion && mesaPara({ ...c, dia, min, seccion })) || mesaPara({ ...c, dia, min })
    if (!m) return null
    return a.elige === 'mapa' ? { dia, min, lugar: { mesa: m.id }, nombre: nombreDeMesa(plano, m) } : { dia, min, lugar: { zona: m.zona }, nombre: nombreDeZona(plano, m.zona) }
  }
  const hay = (x: Parecida | null): x is Parecida => x !== null
  const misma = [cita(c.dia, c.min)].filter(hay)
  const junto = Array.from({ length: 8 }, (_, i) => (i + 1) * a.cada).flatMap((d) => [cita(c.dia, c.min - d), cita(c.dia, c.min + d)]).filter(hay).slice(0, 2)
  const otroDia = Array.from({ length: 7 }, (_, i) => cita(sumaDias(c.dia, i + 1), c.min)).filter(hay)
  return [...misma, ...junto, ...otroDia].slice(0, 3)
}
