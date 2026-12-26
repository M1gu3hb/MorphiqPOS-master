import type { ReporteDePeriodo } from '@morphiqpos/contracts'

import { METODOS, type Metodo } from '~/data/caja'
import { diaDe } from '~/data/cajas'
import { deCorto } from '~/data/personal'
import type { DiaReporte, Reporte } from '~/data/reportes'

import { enPesos } from './traducir'

// EL REPORTE DEL MOTOR, COMO LO LEE LA PANTALLA. Los días, la venta y la propina son los del corte: aquí sólo se les pone nombre. Lo que el
// motor todavía no cuenta (los comensales) no se inventa: se queda sin decir.

const suma = (ns: readonly number[]) => ns.reduce((t, n) => t + n, 0)
const SEMANA = new Intl.DateTimeFormat('es-MX', { weekday: 'long' })
const CORTO = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })
const deIso = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a!, m! - 1, d!)
}
/** El día de trabajo sigue pasada la medianoche. */
const AMANECE = 5
export const hoyDeTrabajo = (ahora = new Date()) => diaDe(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), ahora.getHours() - AMANECE))
export const haceDias = (iso: string, dias: number) => {
  const d = deIso(iso)
  return diaDe(new Date(d.getFullYear(), d.getMonth(), d.getDate() - dias))
}

/** Los que siguen después de los seis que se dibujan: de ahí salen los tres que menos se venden. */
const SE_DIBUJAN = 6
const LENTOS = 3

function nombreDelDia(iso: string, hoy: string, largo: number): Pick<DiaReporte, 'clave' | 'nombre'> {
  const d = deIso(iso)
  const semana = SEMANA.format(d)
  // En una semana el nombre basta; con más, cada barra lleva su número.
  return largo <= 7 ? { clave: `${semana[0]!.toUpperCase()}${semana.slice(1, 3)}`, nombre: iso === hoy ? 'Hoy' : `${semana[0]!.toUpperCase()}${semana.slice(1)}` } : { clave: String(d.getDate()), nombre: iso === hoy ? 'Hoy' : `${semana} ${d.getDate()}` }
}

/** Sin su nombre ni contra qué se compara: eso lo sabe la pantalla, que es la que escogió las fechas. */
export function traducirReporte(r: ReporteDePeriodo): Omit<Reporte, 'id' | 'nombre' | 'cuando' | 'contra'> {
  const hoy = hoyDeTrabajo()
  const venta = suma(r.dias.map((d) => d.ventaCentavos))
  const pagado = suma(r.formas.map((f) => f.montoCentavos))
  const platillos = r.platillos.map((p) => ({ nombre: p.nombre, categoria: p.seccion, unidades: p.vendidos, venta: enPesos(p.ventaCentavos), costo: p.insumosCentavos === null ? null : enPesos(p.insumosCentavos) }))
  const hasta = Math.max(platillos.length - LENTOS, Math.min(platillos.length, SE_DIBUJAN))
  return {
    dias: r.dias.map((d) => ({ ...nombreDelDia(d.dia, hoy, r.dias.length), venta: enPesos(d.ventaCentavos), antes: enPesos(d.antesCentavos), hoy: d.dia === hoy || undefined })),
    venta: enPesos(venta),
    antes: enPesos(suma(r.dias.map((d) => d.antesCentavos))),
    tickets: suma(r.meseros.map((m) => m.mesas)),
    meseros: r.meseros.map((m) => ({ nombre: deCorto(m.nombre).corto, iniciales: deCorto(m.nombre).iniciales, venta: enPesos(m.ventaCentavos), mesas: m.mesas, propina: enPesos(m.propinaCentavos) })),
    platillos: platillos.slice(0, hasta),
    lentos: platillos.slice(hasta).reverse(),
    metodos: r.formas.map((f) => ({ metodo: METODOS[f.forma as Metodo]?.nombre ?? 'Anticipo', parte: pagado > 0 ? f.montoCentavos / pagado : 0, monto: enPesos(f.montoCentavos) })),
    motivos: r.noSeCobro.map((m) => ({ clase: m.clase, motivo: m.motivo, veces: m.veces, monto: enPesos(m.montoCentavos) })),
  }
}
export const deDiaADia = (desde: string, hasta: string) => {
  const [de, al] = [CORTO.format(deIso(desde)), CORTO.format(deIso(hasta))]
  return de === al ? `del ${de}` : `del ${de} al ${al}`
}
