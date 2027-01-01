import type { HorarioDelNegocio, HorasDelReporte, ReporteDePeriodo } from '@morphiqpos/contracts'

import { METODOS, type Metodo } from '~/data/caja'
import type { ElDia, SalonPorHora, UnDia } from '~/data/dia'
import type { PuntoAcum } from '~/data/metas'
import { deCorto } from '~/data/personal'
import { mxn0, type Hora } from '~/data/restaurante'

import { enPesos } from './traducir'

// «EL DÍA» DEL MOTOR, COMO LO LEE LA PANTALLA. Son tres reportes, los mismos de «Negocio»: hoy, ayer y los últimos siete días. Aquí se
// les pone nombre y se acomodan; no se suma nada que el servidor no haya sumado igual en los cortes.
//
// Las horas van en fila desde que cambia el día: con el cambio a las 5, la 1 de la mañana es la 25.

export type LosReportes = Readonly<{ hoy: ReporteDePeriodo; ayer: ReporteDePeriodo; semana: ReporteDePeriodo }>

/** De cuándo a cuándo se dibuja si el negocio no ha puesto su horario. */
const SIN_HORARIO = [9, 22] as const
const SE_VEN = { platillos: 5, meseros: 6 } as const
const LETRAS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'] as const
const SEMANA = new Intl.DateTimeFormat('es-MX', { weekday: 'long' })
const LARGA = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })

const suma = (ns: readonly number[]) => ns.reduce((t, n) => t + n, 0)
const entre = (a: number, b: number) => (b ? a / b : 0)
const deIso = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a!, m! - 1, d!)
}
const semanaDe = (iso: string) => SEMANA.format(deIso(iso))

/** La hora del servidor en el reloj del negocio, que puede no ser el de este aparato. */
export function enSuReloj(ahora: string, zona: string): Readonly<{ hora: number; minuto: number; texto: string }> {
  const partes = new Intl.DateTimeFormat('es-MX', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ahora))
  const [hora, minuto] = (['hour', 'minute'] as const).map((cual) => partes.find((p) => p.type === cual)?.value ?? '00')
  return { hora: Number(hora), minuto: Number(minuto), texto: `${hora}:${minuto}` }
}

/** Las horas que se dibujan: las de su horario esos días, y las demás en que haya vendido. */
function lasHoras(dias: readonly string[], horario: HorarioDelNegocio | null, conVenta: readonly number[], cambia: number): readonly number[] {
  const abre = dias.flatMap((dia) => (horario && !horario.cerrados.includes(dia) ? (horario.semana[deIso(dia).getDay()] ?? []) : []))
  const suyas = abre.flatMap(({ desde, hasta }) => [Math.floor(desde / 60), Math.ceil(hasta / 60) - 1])
  const todas = [...(suyas.length ? suyas : SIN_HORARIO), ...conVenta]
  const [de, a] = [Math.max(cambia, Math.min(...todas)), Math.min(cambia + 23, Math.max(...todas))]
  return Array.from({ length: a - de + 1 }, (_, j) => de + j)
}

const enLinea = (r: ReporteDePeriodo): HorasDelReporte => r.horas!
const ventaDe = (r: ReporteDePeriodo) => suma(r.dias.map((d) => d.ventaCentavos))
/** Las cuentas que cobró cada quien: las mismas de «Negocio». */
const ticketsDe = (r: ReporteDePeriodo) => suma(r.meseros.map((m) => m.mesas))

function losDeSiempre(r: ReporteDePeriodo): Pick<UnDia, 'gente' | 'comensales' | 'comanda' | 'estancia' | 'platillos' | 'deQuien' | 'losDemas' | 'propinas' | 'tickets' | 'venta'> {
  const { enMesa, estanciaMinutos, comanda } = enLinea(r)
  const segundos = Math.round(comanda?.segundos ?? 0)
  const conPropina = r.meseros.filter((m) => m.propinaCentavos > 0).sort((a, b) => b.propinaCentavos - a.propinaCentavos)
  const losDemas = conPropina.slice(SE_VEN.meseros)
  const masPedidos = [...r.platillos].sort((a, b) => b.vendidos - a.vendidos || b.ventaCentavos - a.ventaCentavos)
  return {
    venta: enPesos(ventaDe(r)),
    tickets: ticketsDe(r),
    comensales: enMesa.personas,
    gente: enMesa.cuentas && enMesa.personas ? { por: enMesa.personas / enMesa.cuentas, de: 'mesa' } : null,
    comanda: comanda && { minutos: Math.floor(segundos / 60), segundos: segundos % 60 },
    estancia: estanciaMinutos === null ? null : Math.round(estanciaMinutos),
    platillos: masPedidos.slice(0, SE_VEN.platillos).map((p) => ({ nombre: p.nombre, detalle: `${p.seccion} · ${mxn0(enPesos(p.ventaCentavos))}`, vendidos: p.vendidos })),
    propinas: enPesos(suma(r.meseros.map((m) => m.propinaCentavos))),
    deQuien: conPropina.slice(0, SE_VEN.meseros).map((m) => ({ nombre: m.nombre, iniciales: deCorto(m.nombre).iniciales, propina: enPesos(m.propinaCentavos), mesas: m.mesas })),
    ...(losDemas.length > 0 && { losDemas: { cuantos: losDemas.length, propina: enPesos(suma(losDemas.map((m) => m.propinaCentavos))) } }),
  }
}

/** Lo que falta por vender si hoy es como suele ser: lo que resta de esta hora y las que siguen. */
function loQueFalta(tipicas: ReadonlyMap<number, number>, ahora: number, minuto: number): number {
  return suma([...tipicas].map(([h, centavos]) => (h > ahora ? centavos : h === ahora ? centavos * (1 - minuto / 60) : 0)))
}

function elSalon(semana: ReporteDePeriodo, enFila: (h: number) => number, ahora: Readonly<{ dia: string; hora: number }>): SalonPorHora | null {
  const salon = semana.costumbre?.salon
  if (!salon?.horas.length) return null
  const conGente = salon.horas.map((x) => enFila(x.hora))
  const [de, a] = [Math.min(...conGente), Math.max(...conGente)]
  const horas = Array.from({ length: a - de + 1 }, (_, j) => de + j)
  const lleno = new Map(salon.horas.map((x) => [`${x.dia} ${enFila(x.hora)}`, x.lleno]))
  const fila = (deIso(ahora.dia).getDay() + 6) % 7
  const col = horas.indexOf(ahora.hora)
  return {
    horas: horas.map((h) => h % 24),
    valores: Array.from({ length: 7 }, (_, d) => horas.map((h) => lleno.get(`${d + 1} ${h}`) ?? 0)),
    semanas: salon.semanas,
    ...(col >= 0 && { ahora: { fila, col } }),
  }
}

/** `horario`: el que puso el negocio; sin él, de 9 a 22 y las horas en que haya vendido. */
export function traducirDia({ hoy, ayer, semana }: LosReportes, horario: HorarioDelNegocio | null): ElDia {
  const { zona, cambiaALas, antesAEstaHoraCentavos, tardeMinutos } = enLinea(hoy)
  const enFila = (h: number) => (h < cambiaALas ? h + 24 : h)
  const reloj = enSuReloj(hoy.ahora!, zona)
  const ahora = enFila(reloj.hora)
  const ventas = (r: ReporteDePeriodo) => new Map(enLinea(r).horas.map((h) => [enFila(h.hora), h.ventaCentavos]))
  const [deHoy, deAyer] = [ventas(hoy), ventas(ayer)]
  const comoHoy = semana.costumbre?.unDiaComoHoy ?? null
  const tipicas = new Map((comoHoy?.horas ?? []).map((h) => [enFila(h.hora), h.ventaCentavos]))
  const horas = lasHoras([hoy.hasta, ayer.hasta], horario, [...deHoy.keys(), ...deAyer.keys(), ...tipicas.keys()], cambiaALas)

  const falta = loQueFalta(tipicas, ahora, reloj.minuto)
  const suyoHoy = losDeSiempre(hoy)
  const suyoAyer = losDeSiempre(ayer)

  // El ticket promedio de ocho días: de hace siete a hoy. Hoy y ayer, de su propio reporte.
  const cuentas = semana.costumbre?.cuentas ?? []
  const haceSiete = entre(enPesos(semana.dias.at(-1)?.antesCentavos ?? 0), cuentas.at(-1)?.antes ?? 0)
  const deLaSemana = semana.dias.map((d, j) => entre(enPesos(d.ventaCentavos), cuentas[j]?.cobradas ?? 0))
  const ocho = [haceSiete, ...deLaSemana.slice(0, -2), entre(suyoAyer.venta, suyoAyer.tickets), entre(suyoHoy.venta, suyoHoy.tickets)]

  const acumulado = (deEse: ReadonlyMap<number, number>, hasta = Infinity): PuntoAcum[] => {
    let van = 0
    const puntos = horas.filter((h) => h < hasta).map((h) => ({ x: h + 1, y: enPesos((van += deEse.get(h) ?? 0)), hora: `${(h + 1) % 24}:00` }))
    return [{ x: horas[0]!, y: 0, hora: `${horas[0]! % 24}:00` }, ...puntos]
  }
  // A esta hora, sin salirse de lo que se dibuja: si ya cerró, el punto se queda al final.
  const esteMomento = Math.min(ahora + reloj.minuto / 60, horas.at(-1)! + 1)
  const antes = enPesos(antesAEstaHoraCentavos ?? 0)
  const yaEmpezo = esteMomento > horas[0]!
  const conEsteMomento = (puntos: readonly PuntoAcum[], y: number) => [...puntos.filter((p) => p.x < esteMomento), { x: esteMomento, y, hora: reloj.texto }, ...puntos.filter((p) => p.x > esteMomento)]

  const unaHora = (deEse: ReadonlyMap<number, number>, h: number): Hora => ({ hora: h % 24, venta: enPesos(deEse.get(h) ?? 0) })
  return {
    hoy: {
      id: 'hoy',
      nombre: 'Hoy',
      fecha: LARGA.format(deIso(hoy.hasta)).replace(',', ''),
      corte: reloj.texto,
      ...suyoHoy,
      referencia: { texto: 'ayer a esta hora', venta: antes },
      ticketPromedioAntes: ocho[6]!,
      sieteTickets: ocho.slice(1),
      horas: horas.map((h) => (h > ahora ? { hora: h % 24, venta: enPesos(tipicas.get(h) ?? 0), pronostico: true } : { ...unaHora(deHoy, h), ...(h === ahora && { parcial: true }) })),
      ...(falta > 0 && { cierreEstimado: enPesos(Math.round(ventaDe(hoy) + falta)) }),
    },
    ayer: {
      id: 'ayer',
      nombre: 'Ayer',
      fecha: LARGA.format(deIso(ayer.hasta)).replace(',', ''),
      ...suyoAyer,
      referencia: { texto: `el ${semanaDe(ayer.hasta)} pasado`, venta: enPesos(ayer.dias[0]?.antesCentavos ?? 0) },
      ticketPromedioAntes: ocho[5]!,
      sieteTickets: ocho.slice(0, -1),
      horas: horas.map((h) => unaHora(deAyer, h)),
    },
    hora: reloj.texto,
    acumulado: {
      hoy: yaEmpezo ? [...acumulado(deHoy, Math.floor(esteMomento)).filter((p) => p.x < esteMomento), { x: esteMomento, y: suyoHoy.venta, hora: reloj.texto }] : [],
      ayer: yaEmpezo ? conEsteMomento(acumulado(deAyer), antes) : acumulado(deAyer),
    },
    semana: semana.dias.map((d, j) => ({ dia: LETRAS[deIso(d.dia).getDay()]!, nombre: semanaDe(d.dia), venta: j === semana.dias.length - 1 ? suyoHoy.venta : enPesos(d.ventaCentavos) })),
    pagos: losPagos(semana),
    salon: elSalon(semana, enFila, { dia: hoy.hasta, hora: ahora }),
    tarde: tardeMinutos,
    ...(nuncaVendio({ hoy, ayer, semana }) && { nuevo: true as const }),
  }
}

function losPagos({ formas }: ReporteDePeriodo): ElDia['pagos'] {
  const todo = suma(formas.map((f) => f.montoCentavos))
  return todo > 0 ? formas.filter((f) => f.montoCentavos > 0).map((f) => ({ metodo: METODOS[f.forma as Metodo]?.nombre ?? 'Anticipo', parte: f.montoCentavos / todo })) : []
}
const nuncaVendio = ({ hoy, ayer, semana }: LosReportes) => [hoy, ayer, semana].every((r) => r.dias.every((d) => !d.ventaCentavos && !d.antesCentavos) && !r.meseros.length) && !semana.costumbre?.salon
