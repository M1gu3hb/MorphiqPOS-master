import { ACUM_AYER, ACUM_HOY, COMANDAS_A_TIEMPO, HORAS_SALON, METAS_TURNO, OCUPACION, type PuntoAcum } from './metas'
import { AHORA, COCINA, DIAS, MESEROS, mxn0, PAGOS, PLATILLOS, SALON, SEMANA, type Dia } from './restaurante'

// LO QUE ENSEÑA «EL DÍA», ya hecho: la pantalla sólo lo dibuja. En la demostración sale del ejemplo; con el motor, de las ventas
// (site/datos/dia-vivo.ts). Lo que no se sabe va en `null`, y su tarjeta lo dice o no sale.

export type UnDia = Dia &
  Readonly<{
    /** «jueves 4 de marzo». Sin ella, la de este aparato. */
    fecha?: string
    /** A qué hora son estas cifras. */
    corte?: string
    /** El ticket promedio de siete días; el suyo, al final. */
    sieteTickets: readonly number[]
    /** Cuántos comensales hubo por ticket, o por mesa si las bolsas no cuentan. */
    gente: Readonly<{ por: number; de: 'ticket' | 'mesa' }> | null
    /** De la comanda a la mesa. */
    comanda: Readonly<{ minutos: number; segundos: number }> | null
    /** Los minutos que dura una mesa. */
    estancia: number | null
    platillos: readonly Readonly<{ nombre: string; detalle: string; vendidos: number }>[]
    deQuien: readonly Readonly<{ nombre: string; iniciales: string; propina: number; mesas: number }>[]
    /** Los que no cupieron en la lista. */
    losDemas?: Readonly<{ cuantos: number; propina: number }>
    /** Qué parte de las comandas llegó a tiempo. Sólo en la demostración: el motor no guarda metas del turno. */
    aTiempo?: number
  }>

export type SalonPorHora = Readonly<{
  horas: readonly number[]
  /** De lunes a domingo, de cada cien mesas cuántas. */
  valores: readonly (readonly number[])[]
  semanas: number
  /** El día y la hora de este momento; si a esta hora no hay servicio, no va. */
  ahora?: Readonly<{ fila: number; col: number }>
}>

export type ElDia = Readonly<{
  hoy: UnDia
  ayer: UnDia
  /** La hora de las cifras de hoy: «19:40». */
  hora: string
  acumulado: Readonly<{ hoy: readonly PuntoAcum[]; ayer: readonly PuntoAcum[] }>
  semana: readonly Readonly<{ dia: string; nombre: string; venta: number }>[]
  /** Vacío: a quien cuenta su caja a ciegas todavía no se le dice. */
  pagos: readonly Readonly<{ metodo: string; parte: number }>[]
  salon: SalonPorHora | null
  /** Desde qué minuto va tarde una comanda. */
  tarde: number
  /** Todavía no ha vendido nada, ni hoy ni en las dos semanas de antes. */
  nuevo?: true
}>

/** Entre ellos, para que al cambiar de día las barras suban o bajen de verdad. */
export const topeDe = ({ hoy, ayer }: ElDia, cual: (d: UnDia) => readonly number[]) => Math.max(...cual(hoy), ...cual(ayer), 1)

const RAYAS_X = 5
const RAYAS_Y = 3
/** Las horas que se rotulan: como cinco, a pasos iguales. */
export function rayasDeHoras(puntos: readonly PuntoAcum[]): readonly number[] {
  const [de, a] = [puntos[0]?.x ?? 0, puntos.at(-1)?.x ?? 0]
  const paso = Math.max(1, Math.ceil((a - de) / RAYAS_X))
  return Array.from({ length: Math.ceil((a - de) / paso) }, (_, j) => de + j * paso)
}
/** Tres rayas en números redondos (1, 2, 2.5 o 5 y ceros), hasta donde llega lo más alto. */
export function rayasDeVenta(mayor: number): readonly number[] {
  if (mayor <= 0) return [0]
  const justo = mayor / RAYAS_Y
  const ceros = 10 ** Math.floor(Math.log10(justo))
  const paso = ([5, 2.5, 2, 1].find((n) => n * ceros <= justo) ?? 1) * ceros
  return [0, 1, 2, 3].map((n) => n * paso)
}

// ─── El de la demostración ──────────────────────────────────────────────────

/** Los platillos y las propinas del ejemplo son los de hoy; para ayer se escalan a los tickets y al total de ese día. */
function deMuestra(dia: Dia): UnDia {
  const porTickets = dia.tickets / DIAS.hoy.tickets
  const porPropinas = dia.propinas / DIAS.hoy.propinas
  return {
    ...dia,
    corte: dia.id === 'hoy' ? AHORA.texto : '23:10',
    sieteTickets: [301, 312, 296, 322, 318, dia.ticketPromedioAntes, dia.venta / dia.tickets],
    gente: { por: dia.comensales / dia.tickets, de: 'ticket' },
    comanda: { minutos: COCINA.minutos, segundos: COCINA.segundos },
    estancia: SALON.estancia,
    platillos: PLATILLOS.map((p) => ({ nombre: p.nombre, detalle: `${p.categoria} · ${mxn0(p.precio)}`, vendidos: p.vendidos * porTickets })),
    deQuien: MESEROS.map((m) => ({ nombre: m.nombre, iniciales: m.iniciales, propina: m.propina * porPropinas, mesas: m.mesas })),
    aTiempo: COMANDAS_A_TIEMPO[dia.id],
  }
}
export const elDiaDeMuestra = (): ElDia => ({
  hoy: deMuestra(DIAS.hoy),
  ayer: deMuestra(DIAS.ayer),
  hora: AHORA.texto,
  acumulado: { hoy: ACUM_HOY, ayer: ACUM_AYER },
  semana: SEMANA,
  pagos: PAGOS,
  salon: { horas: HORAS_SALON, valores: OCUPACION, semanas: 8, ahora: { fila: (new Date().getDay() + 6) % 7, col: HORAS_SALON.indexOf(AHORA.hora) } },
  tarde: COCINA.meta,
})
export { METAS_TURNO }
