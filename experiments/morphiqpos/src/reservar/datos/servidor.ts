import { aparatoDe, cierra, deLlave, deTelefono, laMia, ocupado, viva, type Base, type Ctx, type Queda, type Quien } from './base'
import { sumaDias } from './fechas'
import { diasDe, horasDe, lugaresDe, planoEnLinea } from './reglas'
import type { Casa, Dia, DiaLibre, HoraLibre, Lugares, Mia, Min } from './tipos'

// EL SERVIDOR DE EJEMPLO: lo que se puede preguntar, y todo lo que se puede hacer (apartar.ts, pagos.ts, libro.ts). Cada acción recibe
// la foto y contesta cómo queda; quien la llama la guarda con candado.

export { BASE_VACIA, dineroDe, type AvisoDePago, type Base, type Ctx, type Quien, type Reserva } from './base'
export { aparta, cambia, compruebaCodigo, mandaCodigo } from './apartar'
export { anotaDinero, anotaSuyo, avisaPago, cancela, preparaPago, reintentaDinero, type ConDinero, type Mueve } from './pagos'
export { acepta, bloquea, bloqueados, cancelaCasa, cobraGarantia, cuentaDias, desbloquea, libro, limpiaViejos, noLlego, poneMesa, porContestar, porRevisar, rechaza, levanta, salioEnCorte, seLePuedeDar, seQuedan, sienta, siLlego, yaTiene, type Bloqueado } from './libro'

/** La que se está cambiando no se estorba a sí misma. Con una llave que no es de nadie, no cambia nada. */
const consulta = (b: Base, c: Ctx, mueve?: string) => {
  const r = deLlave(b, mueve)
  return { ajustes: c.ajustes, plano: c.plano, ocupa: ocupado(b, c, r?.id), ahora: c.pared, zona: c.zona, faltas: r ? deTelefono(b, r.telefono).faltas : 0 }
}
type Para = { personas: number; mueve?: string }
const caben = (c: Ctx, personas: unknown) => typeof personas === 'number' && Number.isInteger(personas) && personas >= 1 && personas <= c.ajustes.maxPersonas

export const dias = (b: Base, c: Ctx, { personas, mueve }: Para): readonly DiaLibre[] => (cierra(c) || !caben(c, personas) ? [] : diasDe({ ...consulta(b, c, mueve), personas }))
export const horas = (b: Base, c: Ctx, { personas, dia, mueve }: Para & { dia: Dia }): readonly HoraLibre[] => (cierra(c) || !caben(c, personas) ? [] : horasDe({ ...consulta(b, c, mueve), personas, dia }))
export const lugares = (b: Base, c: Ctx, { personas, dia, min, mueve }: Para & { dia: Dia; min: Min }): Lugares => (cierra(c) || !caben(c, personas) ? { mesas: [], zonas: [] } : lugaresDe({ ...consulta(b, c, mueve), personas, dia, min }))

export const mia = (b: Base, c: Ctx, { llave }: { llave: string }): Mia | null => {
  const r = deLlave(b, llave)
  return r ? laMia(b, r, c) : null
}
/** Las que siguen en pie del teléfono que comprobó este aparato. */
export function mias(b: Base, c: Ctx, q: Quien): Queda<readonly Mia[]> {
  const yo = aparatoDe(b, q, c.ahora)
  return { base: b, sale: yo ? b.reservas.filter((r) => r.telefono === yo.telefono && viva(r, c.ahora)).map((r) => laMia(b, r, c)).filter((x) => x.puede.cancelar).sort((x, y) => x.dia.localeCompare(y.dia) || x.min - y.min) : [] }
}

/** El teléfono que comprobó este aparato, si no ha vencido. */
export const elAparato = (b: Base, c: Ctx, q: Quien) => aparatoDe(b, q, c.ahora)

const SIN_NEGOCIO: Casa['negocio'] = { nombre: '', domicilio: '', telefono: '', horario: '' }
/** La cara pública. En pausa dice cómo se llama y su teléfono; si nunca se ha publicado, contesta como un enlace que no existe. */
export function casa(c: Ctx, de: Pick<Casa, 'negocio' | 'cara'>): Casa {
  const a = c.ajustes
  const { estado } = c.publicacion
  const abierta = estado === 'publicada'
  const p = planoEnLinea(a, c.plano)
  const mayor = Math.max(1, ...p.mesas.map((m) => m.sillas))
  const { nombre, telefono, logo } = de.negocio
  return {
    estado: abierta ? 'abierta' : estado === 'pausada' ? 'cerrada' : 'no-existe',
    cara: estado === 'apagada' ? { diseno: 'color', cambios: {} } : de.cara, negocio: abierta ? de.negocio : estado === 'pausada' ? { ...SIN_NEGOCIO, nombre, telefono, ...(logo && { logo }) } : SIN_NEGOCIO,
    zona: c.zona, textos: abierta ? a.textos : { titulo: '', bienvenida: '', gracias: '' }, preguntas: abierta ? a.preguntas : [], elige: a.elige, maxPersonas: Math.min(a.maxPersonas, mayor),
    desde: c.pared.dia, hasta: sumaDias(c.pared.dia, a.antes.maximoDias), tolerancia: a.tolerancia, cancelaHoras: a.cancela.cobra ? a.cancela.horas : null, guardaDias: a.guardaDias,
    plano: abierta && a.elige === 'mapa' ? { ...p, mesas: p.mesas.map(({ id, nombre: n, zona, forma, sillas, x, y, w, h }) => ({ id, nombre: n, zona, forma, sillas, x, y, w, h })) } : null,
    zonas: abierta && a.elige === 'zona' ? p.zonas.map(({ id, nombre: n }) => ({ id, nombre: n })) : [],
  }
}
