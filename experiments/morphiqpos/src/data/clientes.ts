import { platillo } from './menu'
import { deMuestra, MENU } from './menus'

// Los clientes frecuentes de ejemplo: a quién se le pone nombre a la cuenta, cuántas veces ha venido y qué pide.
// El teléfono es el que recibe el ticket por WhatsApp.

export type Cliente = {
  id: string
  nombre: string
  /** Vacío: no lo dejó, o a quien mira no le toca completo. */
  telefono: string
  /** Sus últimas cuatro cifras, cuando completo no se puede ver. */
  termina?: string
  visitas: number
  /** Lo que ha dejado en total, sin propina. Cero: todavía nada, o a quien mira no le toca. */
  gasto: number
  /** Cuándo vino la última vez, como se dice: «hace 2 semanas». */
  ultima: string
  ultimoPedido: string
  /** Lo que conviene saber al sentarlo. */
  nota?: string
  /** La mesa donde está ahora. */
  mesa?: number
}

const DE_FABRICA: readonly Cliente[] = [
  { id: 'robles', nombre: 'Familia Robles', telefono: '55 2718 4406', visitas: 14, gasto: 38420, ultima: 'hace 2 semanas', ultimoPedido: 'Rib eye a la leña, Tuétano asado, Flan de cajeta', nota: 'Piden la mesa larga del salón' },
  { id: 'ortiz', nombre: 'Daniela Ortiz', telefono: '55 4390 1182', visitas: 9, gasto: 12860, ultima: 'el jueves', ultimoPedido: 'Aguachile negro, Margarita de tamarindo', nota: 'Alergia a la nuez' },
  { id: 'luna', nombre: 'Ernesto Luna', telefono: '55 1047 9925', visitas: 22, gasto: 41750, ultima: 'ayer', ultimoPedido: 'Tacos de rib eye, Mezcal espadín' },
  { id: 'vega', nombre: 'Mariana Vega', telefono: '55 6612 3078', visitas: 5, gasto: 6940, ultima: 'hace un mes', ultimoPedido: 'Pulpo zarandeado, Agua de jamaica' },
  { id: 'cano', nombre: 'Despacho Cano y Asociados', telefono: '55 5280 7741', visitas: 11, gasto: 52300, ultima: 'el viernes', ultimoPedido: 'Arrachera marinada, Cerveza artesanal', nota: 'Piden factura' },
  { id: 'paz', nombre: 'Sofía Paz', telefono: '55 3921 6650', visitas: 3, gasto: 2870, ultima: 'hace 3 semanas', ultimoPedido: 'Tacos de hongos al pastor, Nieve de mamey', nota: 'Vegetariana' },
  { id: 'rios', nombre: 'Héctor Ríos', telefono: '55 8704 2219', visitas: 7, gasto: 9615, ultima: 'el domingo', ultimoPedido: 'Medio pollo al carbón, Café de olla' },
]
/** Lo último que pidieron, con los ids de la carta de fábrica: con otra de muestra se lee lo que toma su lugar. */
const PIDIERON: Readonly<Record<string, readonly string[]>> = {
  robles: ['ribeye', 'tuetano', 'flan'],
  ortiz: ['aguachile', 'margarita'],
  luna: ['taco-ribeye', 'mezcal'],
  vega: ['pulpo', 'jamaica'],
  cano: ['arrachera', 'cerveza'],
  paz: ['taco-hongos', 'nieve'],
  rios: ['pollo', 'cafe'],
}
export const CLIENTES_EJEMPLO: readonly Cliente[] = MENU ? DE_FABRICA.map((c) => ({ ...c, ultimoPedido: (PIDIERON[c.id] ?? []).map((id) => platillo(deMuestra(id)).nombre).join(', ') })) : DE_FABRICA

/** «5 visitas», «1 visita», «primera vez». */
export const visitasDe = (c: Pick<Cliente, 'visitas'>) => (c.visitas === 0 ? 'primera vez' : c.visitas === 1 ? '1 visita' : `${c.visitas} visitas`)

const llano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Busca por nombre o por teléfono, sin importar acentos ni espacios en el número. */
export function buscarClientes(lista: readonly Cliente[], texto: string) {
  const q = llano(texto.trim())
  if (!q) return lista
  const digitos = q.replace(/\D/g, '')
  return lista.filter((c) => llano(c.nombre).includes(q) || (digitos.length >= 2 && c.telefono.replace(/\D/g, '').includes(digitos)))
}

/** «55 2718 4406», o lo que se pueda ver de él. */
export const telefonoDe = (c: Pick<Cliente, 'telefono' | 'termina'>) => c.telefono || (c.termina ? `termina en ${c.termina}` : 'Sin teléfono')
/** Las diez cifras, como se leen. */
export const comoTelefono = (cifras: string) => cifras.replace(/\D/g, '').replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3')

const SEMANA = ['el domingo', 'el lunes', 'el martes', 'el miércoles', 'el jueves', 'el viernes', 'el sábado']
const elDia = (ms: number) => {
  const d = new Date(ms)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000
}
const varios = (n: number, uno: string, muchos: string) => `hace ${n === 1 ? uno : `${n} ${muchos}`}`
/** Cuándo vino la última vez, como se dice: «ayer», «el jueves», «hace 2 semanas». */
export function vinoHace(ms: number, ahora = Date.now()) {
  const dias = elDia(ahora) - elDia(ms)
  if (dias <= 0) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 7) return SEMANA[new Date(ms).getDay()]
  if (dias < 31) return varios(Math.floor(dias / 7), 'una semana', 'semanas')
  if (dias < 365) return varios(Math.floor(dias / 30.5), 'un mes', 'meses')
  return varios(Math.floor(dias / 365), 'un año', 'años')
}
