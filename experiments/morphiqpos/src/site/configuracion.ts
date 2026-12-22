import { CashierIcon, IdentityCardIcon, Invoice03Icon, KitchenUtensilsIcon, QrCodeIcon, ReceiptDollarIcon, Table01Icon } from '@hugeicons/core-free-icons'

import type { Rol } from '~/data/personal'

import { navegar } from './router'
import type { Icono, RutaId } from './routes'

// LA CONFIGURACIÓN DEL NEGOCIO (P00, aprobada el 22-12-2026). Es un registro de datos: cada sección dice cómo se
// llama, desde qué pantalla se ofrece primero y a dónde lleva. El menú del engrane sólo enseña las que ya tienen
// `abrir`: mientras no exista ninguna, el engrane no sale (nada de botones que no hacen nada).

export type Seccion = {
  id: string
  nombre: string
  icono: Icono
  /** La pantalla que la ofrece primero («De esta pantalla»). Sin ella, va en la lista de lo más usado. */
  de?: RutaId
  /** Abre la sección. Se pone cuando la sección está construida. */
  abrir?: () => void
}

export const SECCIONES: readonly Seccion[] = [
  { id: 'salon', nombre: 'Zonas y mesas', icono: Table01Icon, de: 'mesas' },
  { id: 'cocina', nombre: 'Estaciones y tiempos', icono: KitchenUtensilsIcon, de: 'cocina' },
  { id: 'cobro', nombre: 'Propina y descuentos', icono: ReceiptDollarIcon, de: 'cobrar' },
  { id: 'ticket', nombre: 'Ticket y folios', icono: Invoice03Icon, abrir: () => navegar('ticket') },
  { id: 'cajas', nombre: 'Cajas', icono: CashierIcon },
  { id: 'portal', nombre: 'Portal QR', icono: QrCodeIcon },
  { id: 'personas', nombre: 'Personas y permisos', icono: IdentityCardIcon },
]

/** La portada, con todas las secciones. Se pone al construirla (P01). */
export const abrirPortada: (() => void) | null = null

/** Quién configura el negocio: gerencia. */
export const configura = (rol: Rol | undefined) => rol === 'duena'

/** Lo que el menú enseña en `ruta`: lo de esta pantalla y lo más usado, sólo lo que ya se puede abrir. */
export function menuDe(ruta: RutaId, secciones: readonly Seccion[] = SECCIONES) {
  const listas = secciones.filter((s) => s.abrir)
  return { deAqui: listas.filter((s) => s.de === ruta), usadas: listas.filter((s) => !s.de) }
}
