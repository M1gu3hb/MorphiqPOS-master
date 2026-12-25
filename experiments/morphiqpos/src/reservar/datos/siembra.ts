import { conReserva, conTelefono, folioNuevo, llaveNueva, type Base, type Ctx, type Reserva } from './base'
import { sumaDias } from './fechas'
import { duraPara, horasDelDia, lugaresQueQuedan, mesaPara, porqueNoEsHora, quePide } from './reglas'
import { BASE_VACIA } from './servidor'
import { TOPES } from './topes'

// GENTE DE EJEMPLO, para que el libro y el mapa no abran vacíos. Los nombres son inventados y los teléfonos (55 5550 01xx) no son de nadie.

type Uno = readonly [dias: number, min: number, personas: number, nombre: string, tel: number, mas?: Readonly<{ faltas?: number; visitas?: number; espera?: true; pago?: true; nota?: string; ocasion?: string }>]
const GENTE: readonly Uno[] = [
  [0, 1230, 2, 'Lucía Ejemplo', 1, { visitas: 3 }],
  [0, 1260, 6, 'Grupo Ejemplo', 2, { pago: true, ocasion: 'Cumpleaños' }],
  [0, 1290, 4, 'Tomás Muestra', 3, { espera: true, faltas: 1 }],
  [1, 840, 4, 'Familia Muestra', 4, { visitas: 1, nota: 'Una silla para bebé' }],
  [1, 1200, 2, 'Irene Prueba', 5],
  [1, 1230, 8, 'Oficina de Ejemplo', 6, { espera: true, ocasion: 'Comida del trabajo' }],
  [1, 1260, 4, 'Bruno Ejemplo', 7, { visitas: 5 }],
  [2, 1200, 2, 'Carla Muestra', 8],
  [2, 1230, 4, 'Nora Prueba', 9, { pago: true }],
  [2, 1230, 6, 'Los de siempre', 10, { visitas: 8 }],
  [2, 1290, 2, 'Hugo Ejemplo', 11],
  [3, 870, 5, 'Domingo de Ejemplo', 12],
]

export function siembra(c: Ctx): Base {
  return GENTE.reduce<Base>((b, [dias, min, personas, nombre, tel, mas = {}]) => {
    const dia = sumaDias(c.pared.dia, dias)
    const a = { ...c.ajustes, elige: 'asignan' as const }
    const ocupa = [...c.piso, ...b.reservas.map((r) => ({ mesa: r.mesa, dia: r.dia, desde: r.min, hasta: r.hasta, personas: r.personas, enLinea: true }))]
    const cita = { ajustes: a, plano: c.plano, ocupa, dia, min, personas }
    if (!horasDelDia(a, dia).includes(min) || porqueNoEsHora({ ...a, antes: { ...a.antes, minimo: 0 } }, { ahora: c.pared, zona: c.zona }, dia, min) || lugaresQueQuedan(cita) < personas) return b
    const mesa = mesaPara(cita)
    if (!mesa) return b
    const telefono = `555550${String(100 + tel).padStart(4, '0')}`
    const pide = quePide(c.ajustes, { personas, dia, min, faltas: 0 })
    const id = llaveNueva(c).slice(0, 22)
    const total = mas.pago ? personas * 10_000 : 0
    const r: Reserva = {
      id, llave: llaveNueva(c), folio: folioNuevo(c, b.reservas.map((x) => x.folio)), dia, min, hasta: min + duraPara(a, personas), personas, zona: mesa.zona, mesa: mesa.id, laEligio: false, nombre, telefono,
      respuestas: { ...(mas.nota && { nota: mas.nota }), ...(mas.ocasion && { ocasion: mas.ocasion }) }, pide: { ...pide, cobro: mas.pago ? 'anticipo' : 'nada', total }, cancela: c.ajustes.cancela, cambios: 0, creada: c.ahora - (dias + 1) * 3_600_000,
      ...(mas.espera ? { estado: 'por-contestar', vence: c.ahora + TOPES.contestar / 4 } : { estado: 'confirmada', vence: null }),
    }
    const pagada: Base = mas.pago ? { ...b, pagos: [...b.pagos, { referencia: llaveNueva(c), reserva: id, suyo: `ej_siembra_${tel}`, tipo: 'anticipo', con: 'tarjeta', monto: total, estado: 'pagado' }] } : b
    return conTelefono(conReserva(pagada, r), telefono, { faltas: mas.faltas ?? 0, visitas: mas.visitas ?? 0, ultima: c.ahora })
  }, BASE_VACIA)
}
