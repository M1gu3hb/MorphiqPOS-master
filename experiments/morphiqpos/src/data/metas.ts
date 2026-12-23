import { AHORA, DIAS, type Dia, type Hora } from './restaurante'

// Lo que alimenta las gráficas de la ronda 2: metas del día y del turno, el acumulado de la venta hora por hora
// y la ocupación del salón por día de la semana y hora. Todo parte de lo que ya existe en restaurante.ts.

/** La meta de venta del día: contra ella se mide el medidor. */
export const META_DIA = 65000

/** Las metas del turno: comensales, ticket promedio y comandas que llegan a la mesa dentro de la meta de cocina. */
export const METAS_TURNO = { comensales: 400, ticket: 330, aTiempo: 0.9 } as const

/** Qué parte de las comandas llegó a la mesa en menos de COCINA.meta minutos. */
export const COMANDAS_A_TIEMPO: Record<Dia['id'], number> = { hoy: 0.91, ayer: 0.87 }

export type PuntoAcum = { x: number; y: number; hora: string }

/**
 * La venta acumulada de un día: un punto al final de cada hora (x = hora + 1) y, si la última hora va a medias,
 * un punto en el minuto del corte. Arranca en cero a las 9. Lo pronosticado no se acumula: sólo lo vendido.
 */
export function acumulado(horas: readonly Hora[], minutoCorte = 0): PuntoAcum[] {
  const pts: PuntoAcum[] = [{ x: horas[0].hora, y: 0, hora: `${horas[0].hora}:00` }]
  let suma = 0
  for (const h of horas) {
    if (h.pronostico) break
    suma += h.venta
    const x = h.parcial ? h.hora + minutoCorte / 60 : h.hora + 1
    pts.push({ x, y: suma, hora: h.parcial ? `${h.hora}:${String(minutoCorte).padStart(2, '0')}` : `${h.hora + 1}:00` })
  }
  return pts
}

export const ACUM_HOY = acumulado(DIAS.hoy.horas, 40)
/**
 * Ayer lleva además un punto a la hora del corte de hoy, con lo que dice `referencia.venta` («ayer a esta hora»):
 * así la marca hueca de la gráfica cae sobre la línea y el cursor puede comparar a las 19:40.
 */
export const ACUM_AYER = (() => {
  const pts = acumulado(DIAS.ayer.horas)
  const x = AHORA.hora + AHORA.minuto / 60
  const j = pts.findIndex((p) => p.x > x)
  pts.splice(j < 0 ? pts.length : j, 0, { x, y: DIAS.hoy.referencia.venta, hora: AHORA.texto })
  return pts
})()

// ─── Ocupación del salón: promedio de las últimas ocho semanas ──────────────

export const SEMANA_LARGA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const
export const SEMANA_CORTA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const
export const HORAS_SALON: readonly number[] = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]

// Cada día pesa distinto, y cada hora tiene su curva: pico de comida a las 14 y de cena a las 20 y 21.
const PESO_DIA = [0.56, 0.5, 0.62, 0.7, 0.92, 1, 0.84]
const CURVA = [0.1, 0.16, 0.24, 0.42, 0.78, 1, 0.74, 0.34, 0.26, 0.5, 0.86, 0.98, 0.8, 0.42]
// El fin de semana arranca más tarde y cena más largo.
const DESFASE_FIN = [0, 0, -0.06, -0.1, -0.08, 0, 0.04, 0.02, 0.04, 0.06, 0.06, 0.04, 0.06, 0.08]

/** % de las mesas ocupadas, por día (lunes a domingo) y hora (9 a 22). Determinista: sin azar. */
export const OCUPACION: readonly (readonly number[])[] = PESO_DIA.map((p, d) =>
  CURVA.map((c, h) => {
    const ruido = Math.sin((d + 1) * 7.3 + (h + 1) * 3.1) * 0.035
    const fin = d >= 5 ? DESFASE_FIN[h] : 0
    return Math.round(Math.min(0.97, Math.max(0.04, p * c + fin + ruido)) * 100)
  }),
)
