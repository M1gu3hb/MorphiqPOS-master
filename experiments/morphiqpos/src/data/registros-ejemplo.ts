import { platillo } from './menu'
import { deMuestra, MENU } from './menus'
import type { Suceso } from './registros'
import { minutoDe } from './tickets'

// Lo demás del día de ejemplo: la caja, las compras, el equipo y los ajustes. Las ventas salen de data/tickets-ejemplo.ts y lo del
// cajón de hoy, de la sesión.

type Fila = readonly [hora: string, clase: Suceso['clase'], quien: string | undefined, dice: string, detalle: string | undefined, pesos: number | undefined, hilo: string, de: string, ojo?: string]
const TOSTADA = MENU ? platillo(deMuestra('tostada')).nombre : 'Tostada de atún'
const PULPO = MENU ? platillo(deMuestra('pulpo')).nombre : 'Pulpo a la brasa'
const DE_HOY: readonly Fila[] = [
  ['09:02', 'equipo', 'Maydana', 'entró en Caja 1', undefined, undefined, 'maydana', 'Maydana'],
  ['10:14', 'caja', 'Maydana', 'recibió la compra de Abarrotes Aurora', 'Aguacate, limón y tortilla', -2340, 'aurora', 'Compra de Aurora'],
  ['10:20', 'equipo', 'Maydana', 'subió el aguacate a $92 el kilo', 'Estaba en $78', undefined, 'aurora', 'Compra de Aurora', 'Subió 18 %'],
  ['11:36', 'equipo', 'Maydana', `cambió el precio de ${TOSTADA}`, 'De $145 a $155', undefined, 'tostada', TOSTADA],
  ['13:00', 'caja', 'Miguel', 'abrió Caja 1', 'Con $2,000 de fondo', undefined, 'caja-1', 'Caja 1'],
  ['15:47', 'caja', 'Miguel', 'abrió el cajón sin cobrar', 'Caja 1', undefined, 'caja-1', 'Caja 1', 'El cajón se abrió sin una venta'],
  ['17:21', 'equipo', undefined, 'Un PIN equivocado', 'Terminal 2', undefined, 'pin-t2', 'Terminal 2'],
  ['17:21', 'equipo', undefined, 'Otro PIN equivocado', 'Terminal 2', undefined, 'pin-t2', 'Terminal 2'],
  ['17:22', 'equipo', undefined, 'Tercer PIN equivocado', 'Terminal 2 · se bloqueó un minuto', undefined, 'pin-t2', 'Terminal 2', 'Tres PIN equivocados seguidos'],
  ['17:24', 'equipo', 'Emiliano', 'entró en Terminal 2', undefined, undefined, 'pin-t2', 'Terminal 2'],
  ['18:10', 'equipo', 'Tomás', `marcó agotado el ${PULPO}`, 'Cocina', undefined, 'pulpo', PULPO],
]
const DE_AYER: readonly Fila[] = [
  ['09:05', 'equipo', 'Maydana', 'entró en Caja 1', undefined, undefined, 'maydana', 'Maydana'],
  ['13:00', 'caja', 'Miguel', 'abrió Caja 1', 'Con $2,000 de fondo', undefined, 'caja-1', 'Caja 1'],
  ['16:40', 'caja', 'Miguel', 'llevó a la caja fuerte', 'Caja 1', -4000, 'caja-1', 'Caja 1'],
  ['22:48', 'caja', 'Miguel', 'cerró Caja 1', 'Cuadró', undefined, 'caja-1', 'Caja 1'],
]
const leer = (filas: readonly Fila[], dia: Suceso['dia']): Suceso[] => filas.map(([hora, clase, quien, dice, detalle, pesos, hilo, de, ojo], i) => ({ id: `${dia}-s${i}`, dia, minuto: minutoDe(hora), clase, quien, dice, detalle, pesos, hilo, de, ojo }))
const juntar = (): readonly Suceso[] => [...leer(DE_HOY, 'hoy'), ...leer(DE_AYER, 'ayer')]
export const SUELTOS = /* @__PURE__ */ juntar()
