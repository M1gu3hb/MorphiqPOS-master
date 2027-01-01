import { ArchiveIcon, CalendarCheckIn01Icon, CashierIcon, IdentityCardIcon, Invoice03Icon, KitchenUtensilsIcon, LoyaltyCardIcon, PaintBucketIcon, QrCodeIcon, ReceiptDollarIcon, Store01Icon, Table01Icon, Tablet01Icon, VolumeHighIcon, WeightScale01Icon } from '@hugeicons/core-free-icons'

import type { Rol } from '~/data/personal'

import { conectada } from './datos/encendido'
import { soloLaVe } from './datos/puestos'
import { abrirPanel } from './panel/estado'
import { navegar } from './router'
import type { Icono, RutaId } from './routes'

// LA CONFIGURACIÓN DEL NEGOCIO (P00, aprobada el 22-12-2026). Es un registro de datos: cada sección dice cómo se
// llama, desde qué pantalla se ofrece primero y a dónde lleva. El menú del engrane y la portada (P01) sólo enseñan las
// que ya tienen `abrir`: nada de botones que no hacen nada. El `id` es también el de su objeto en la maqueta.

export type Seccion = {
  id: string
  nombre: string
  icono: Icono
  /** La pantalla que la ofrece primero («De esta pantalla»). Sin ella, va en la lista de lo más usado. */
  de?: RutaId
  /** Abre la sección. Se pone cuando la sección está construida. */
  abrir?: () => void
  /** Su pantalla, si es una: la maqueta se acerca antes de entrar. Sin ella, se abre sobre la portada. */
  pantalla?: RutaId
  /** Va en la portada, pero no en el menú: el panel de personalización ya tiene su propio engrane. */
  soloPortada?: true
  /** Con el motor, al gerente de turno no se le enseña: es de la dueña y de la administración. */
  deLaDireccion?: true
}

export const SECCIONES: readonly Seccion[] = [
  { id: 'negocio', nombre: 'El negocio', icono: Store01Icon, pantalla: 'el-negocio', abrir: () => navegar('el-negocio') },
  { id: 'salon', nombre: 'Mapa de mesas', icono: Table01Icon, de: 'mesas', pantalla: 'mapa-de-mesas', abrir: () => navegar('mapa-de-mesas') },
  { id: 'cocina', nombre: 'Estaciones y tiempos', icono: KitchenUtensilsIcon, de: 'cocina', pantalla: 'estaciones', abrir: () => navegar('estaciones') },
  { id: 'cobro', nombre: 'Ventas y cobro', icono: ReceiptDollarIcon, de: 'cobrar', pantalla: 'ventas-y-cobro', abrir: () => navegar('ventas-y-cobro') },
  { id: 'ticket', nombre: 'Ticket y folios', icono: Invoice03Icon, pantalla: 'ticket', abrir: () => navegar('ticket') },
  { id: 'cajas', nombre: 'Cajas', icono: CashierIcon, pantalla: 'cajas', abrir: () => navegar('cajas') },
  { id: 'portal', nombre: 'Portal QR', icono: QrCodeIcon, pantalla: 'portal-qr', abrir: () => navegar('portal-qr') },
  { id: 'frecuentes', nombre: 'Cliente frecuente', icono: LoyaltyCardIcon, pantalla: 'frecuentes', abrir: () => navegar('frecuentes') },
  { id: 'reservas', nombre: 'Reservas en línea', icono: CalendarCheckIn01Icon, pantalla: 'reservas-en-linea', abrir: () => navegar('reservas-en-linea') },
  { id: 'personas', nombre: 'Personas y permisos', icono: IdentityCardIcon, pantalla: 'personas', deLaDireccion: true, abrir: () => navegar('personas') },
  { id: 'insumos', nombre: 'Catálogo e insumos', icono: WeightScale01Icon, pantalla: 'catalogo', abrir: () => navegar('catalogo') },
  { id: 'aparatos', nombre: 'Aparatos', icono: Tablet01Icon, pantalla: 'aparatos', abrir: () => navegar('aparatos') },
  { id: 'apariencia', nombre: 'Apariencia', icono: PaintBucketIcon, soloPortada: true, pantalla: 'apariencia', abrir: () => navegar('apariencia') },
  { id: 'avisos', nombre: 'Avisos y sonido', icono: VolumeHighIcon, pantalla: 'avisos', abrir: () => navegar('avisos') },
  { id: 'datos', nombre: 'Datos', icono: ArchiveIcon, soloPortada: true, pantalla: 'datos', deLaDireccion: true, abrir: () => navegar('datos') },
]

/** La portada, con todas las secciones y la maqueta del negocio (P01). */
export const abrirPortada = () => navegar('configuracion')

/** Lo que se le ofrece a quien está: lo construido, lo que ya se guarda en el servidor y lo que a su puesto le toca. */
export const seOfrece = (s: Seccion) => !!s.abrir && (!s.pantalla || conectada(s.pantalla)) && !(s.deLaDireccion && soloLaVe())

export const hayPortada = conectada('configuracion')
/** A dónde regresan sus pantallas. */
export const REGRESO = hayPortada ? (['configuracion', 'Configuración'] as const) : (['mesas', 'Mesas'] as const)
/** Quién configura el negocio: gerencia. */
export const configura = (rol: Rol | undefined) => rol === 'duena'
/** Quién arma el mapa de mesas. Con el motor se guarda desde antes que lo demás. */
export const armaElMapa = (rol: Rol | undefined) => rol === 'duena' && conectada('mapa-de-mesas')

/** Lo que el menú enseña en `ruta`: lo de esta pantalla y lo más usado, sólo lo que ya se puede abrir. */
export function menuDe(ruta: RutaId, secciones: readonly Seccion[] = SECCIONES) {
  const listas = secciones.filter((s) => seOfrece(s) && !(s.soloPortada && hayPortada))
  return { deAqui: listas.filter((s) => s.de === ruta), usadas: listas.filter((s) => !s.de) }
}
