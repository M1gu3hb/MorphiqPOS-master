import { diasQueAlcanza, enPalabras, loQueNoCuadro, nivelEn, ritmoDe, type Almacen, type InsumoDelAlmacen, type Nivel, type Operacion } from '~/data/almacen'

// Cómo se dice lo del almacén. Una sola vez: el anaquel, la ficha, el conteo y la nota hablan igual.

export function cuantoQueda(a: Almacen, i: InsumoDelAlmacen, hoy: number): { nivel: Nivel; hay: string; dura: string } {
  const nivel = nivelEn(a, i, hoy)
  if (i.existencia === null) return { nivel, hay: 'Sin cuenta', dura: '' }
  const dias = diasQueAlcanza(i, ritmoDe(a, i, hoy))
  const dura = nivel === 'nada' ? 'Ya no hay' : dias === null ? '' : dias < 1 ? 'Se acaba hoy' : dias > 60 ? 'Para más de 60 días' : `Para ${Math.floor(dias)} ${Math.floor(dias) === 1 ? 'día' : 'días'}`
  return { nivel, hay: enPalabras(i.existencia, i.unidad), dura }
}

const DIA = 86_400_000
const alDia = (t: number) => new Date(t).setHours(0, 0, 0, 0)
/** «hoy», «mañana», «el viernes», «el 3 de enero». */
export function queDia(t: number, hoy: number): string {
  const n = Math.round((alDia(t) - alDia(hoy)) / DIA)
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n === -1) return 'ayer'
  if (n > 1 && n < 7) return `el ${new Date(t).toLocaleDateString('es-MX', { weekday: 'long' })}`
  return `el ${new Date(t).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}`
}
export const queHora = (t: number) => new Date(t).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })
export const conMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

const COMO: Record<Operacion['tipo'], string> = { venta: 'Se vendió', cancelacion: 'Se canceló', compra: 'Se compró', gasto: 'Gasto', conteo: 'Se contó', merma: 'Se tiró', consumo: 'Lo comió el equipo', entrada: 'Entró', pago: 'Pago' }
/** «Cuadra», «Faltan 320 g». El primero no se compara con nada: es lo que había. */
export function comoCuadro(a: Almacen, i: InsumoDelAlmacen, conteo: string): { dice: string; falta: boolean; cuadra: boolean; valor: number | null } {
  const { primero, diferencia, valor } = loQueNoCuadro(a, i.id, conteo)
  const n = Number(diferencia)
  return { dice: primero ? 'Primera vez que se cuenta' : n === 0 ? 'Cuadra' : `${n < 0 ? 'Faltan' : 'Sobran'} ${enPalabras(String(Math.abs(n)), i.unidad)}`, falta: n < 0, cuadra: !primero && n === 0, valor }
}
export const comoSeDice = (o: Operacion) => (o.tipo === 'merma' && o.dice ? o.dice : COMO[o.tipo])
