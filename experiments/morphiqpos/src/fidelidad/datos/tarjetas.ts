import type { Rol } from '~/data/personal'
import { sirveTelefono } from '~/publico/telefono'

import { codigoDe, entiende, llaveNueva, pasoDe, secretoNuevo } from './codigo'
import { foto } from './libro'
import { TOPES } from './servidor'
import type { Contexto, Estado, Lectura, No, PorqueNo, Quien, Tarjeta } from './tipos'

// DE QUIÉN ES: darse de alta, leer su código y buscar por teléfono.

const no = (estado: Estado, porque: PorqueNo): { estado: Estado; r: No } => ({ estado, r: { ok: false, porque } })
const DEL_PISO: readonly Rol[] = ['duena', 'caja', 'mesero']
export const NOMBRE = 40

/** El teléfono llega ya comprobado (publico/). Si ya tenía tarjeta, es la suya: no se hace otra ni se le cambia el nombre. */
export function alta(e: Estado, p: { nombre: string; telefono: string }, c: Pick<Contexto, 'ahora' | 'id'>, nuevas = { llave: llaveNueva, secreto: secretoNuevo }) {
  if (!e.programa.encendido) return no(e, 'apagado')
  const suya = e.tarjetas.find((t) => t.telefono === p.telefono && !t.borrada)
  if (suya) return { estado: e, r: { ok: true as const, tarjeta: suya.id, nueva: false } }
  // Fuera lo que no se ve: controles y marcas de dirección que voltean el texto.
  const nombre = p.nombre.replace(/[\p{C}<>]/gu, '').trim().replace(/\s+/g, ' ').slice(0, NOMBRE)
  if (!nombre || !sirveTelefono(p.telefono)) return no(e, 'datos')
  const t: Tarjeta = { id: c.id(), llave: nuevas.llave(), secreto: nuevas.secreto(), nombre, telefono: p.telefono, alta: c.ahora }
  return { estado: { ...e, tarjetas: [...e.tarjetas, t] }, r: { ok: true as const, tarjeta: t.id, nueva: true } }
}

export type TarjetaLeida = Readonly<{ ok: true; lectura: string; tarjeta: string; hasta: number; fijo: boolean }>
/** Lee el código. Se vale el de ahora y el de al lado (relojes corridos), una sola vez, y deja la tarjeta en la mano tres minutos. */
export async function leer(e: Estado, texto: string, c: Contexto): Promise<{ estado: Estado; r: TarjetaLeida | No }> {
  if (!DEL_PISO.includes(c.quien.rol)) return no(e, 'sin-permiso')
  if (!e.programa.encendido) return no(e, 'apagado')
  const x = entiende(texto)
  const t = x && e.tarjetas.find((y) => y.llave === x.llave && !y.borrada)
  if (!x || !t) return no(e, 'codigo')
  const da = (l: Lectura): TarjetaLeida => ({ ok: true, lectura: l.id, tarjeta: l.tarjeta, hasta: l.hasta, fijo: l.fijo })
  const vigentes = e.lecturas.filter((l) => c.ahora < l.hasta)
  const pon = (l: Lectura, paso = t.paso) => ({ estado: { ...e, lecturas: [...vigentes, l], tarjetas: e.tarjetas.map((y) => (y.id === t.id ? { ...y, paso } : y)) }, r: da(l) })
  const nueva = { id: c.id(), tarjeta: t.id, quien: c.quien.id, hasta: c.ahora + TOPES.lectura }
  if (x.codigo === null) return pon({ ...nueva, fijo: true })
  const ahora = pasoDe(c.ahora)
  let paso: number | null = null
  for (const p of [ahora, ahora - 1, ahora + 1]) if (paso === null && (await codigoDe(t.secreto, p)) === x.codigo) paso = p
  if (paso === null) return no(e, 'codigo-viejo')
  if (t.paso !== undefined && paso <= t.paso) {
    const misma = vigentes.find((l) => l.tarjeta === t.id && l.quien === c.quien.id && l.paso === paso && !l.gastada)
    return misma ? { estado: e, r: da(misma) } : no(e, 'codigo-leido')
  }
  return pon({ ...nueva, fijo: false, paso }, paso)
}

export type Encontrada = Readonly<{ id: string; nombre: string; /** «termina en 4406». */ termina: string; saldo: number; premios: number; /** Está en Clientes y todavía no tiene: `id` es el de su ficha. */ sinTarjeta?: true }>
const llano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/**
 * Con las diez cifras, con las últimas cuatro exactas o con tres letras del nombre. Con cinco a nueve, nada: probando cifra por cifra se
 * sacaría el teléfono completo.
 */
export function buscar(e: Estado, texto: string, quien: Quien, ahora = Date.now()): readonly Encontrada[] {
  if (!DEL_PISO.includes(quien.rol)) return []
  const cifras = texto.replace(/\D/g, '')
  const letras = llano(texto.trim())
  const es = cifras.length === 10 ? (t: Tarjeta) => t.telefono === cifras : cifras.length === 4 ? (t: Tarjeta) => t.telefono.endsWith(cifras) : cifras ? null : /[a-zñ]{3}/.test(letras) ? (t: Tarjeta) => llano(t.nombre).includes(letras) : null
  if (!es) return []
  return e.tarjetas
    .filter((t) => !t.borrada && es(t))
    .slice(0, 5)
    .map((t) => {
      const f = foto(e, t.id, ahora)
      return { id: t.id, nombre: t.nombre, termina: t.telefono.slice(-4), saldo: f.saldo, premios: f.ganados.length }
    })
}
