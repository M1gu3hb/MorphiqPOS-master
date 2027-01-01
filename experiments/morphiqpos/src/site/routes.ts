import { ArchiveIcon, CalendarCheckIn01Icon, CashierIcon, ChartHistogramIcon, ChefHatIcon, CreditCardIcon, GeometricShapes01Icon, Home01Icon, IdentityCardIcon, Invoice01Icon, LoyaltyCardIcon, NoteEditIcon, Notification01Icon, PackageIcon, PaintBucketIcon, QrCodeIcon, ReceiptDollarIcon, ReceiptTextIcon, Settings01Icon, ShoppingBag01Icon, Store01Icon, Table01Icon, Tablet01Icon, TransactionHistoryIcon, WeightScale01Icon } from '@hugeicons/core-free-icons'
import type { ComponentType } from 'react'

import type { Rol } from '~/data/personal'
import type { PaletaId } from '~/tokens'

import { conectada, MOTOR } from './datos/encendido'
import { conHoja } from './hoja-de-ruta'
import { hayFrecuentes } from './frecuentes'
import { ventaGuardada } from './venta-guardada'

// Las pantallas de MorphiqPOS. Cada una trae su paleta: al navegar, el gradiente se funde hacia la siguiente.
// `carga` es perezosa: cada pantalla es su propio trozo de JavaScript.

export type Icono = typeof Home01Icon

export type Ruta = {
  titulo: string
  /** El nombre en la navegación. */
  corto: string
  /** Para qué sirve, con palabras de restaurante (se lee en Inicio). */
  resumen: string
  paleta: PaletaId
  icono: Icono
  /** Dónde va en la navegación: lo que se usa a cada rato arriba; lo de la dueña, al final. */
  grupo: GrupoRuta
  /** Quién la usa. La navegación sólo enseña las de quien entró. */
  roles: readonly Rol[]
  carga: () => Promise<{ default: ComponentType }>
}

export type GrupoRuta = 'servicio' | 'caja' | 'admin' | 'muestra'
export const GRUPOS_RUTA: readonly { id: GrupoRuta; nombre: string }[] = [
  { id: 'servicio', nombre: 'Servicio' },
  { id: 'caja', nombre: 'Caja' },
  { id: 'admin', nombre: 'Administración' },
  { id: 'muestra', nombre: 'Morphiq' },
]


export const RUTAS = {
  '': {
    titulo: 'Inicio',
    corto: 'Inicio',
    resumen: 'El turno de un vistazo y la entrada a cada pantalla.',
    paleta: 'lima',
    icono: Home01Icon,
    grupo: 'muestra',
    roles: ['duena'],
    carga: () => import('~/routes/inicio'),
  },
  dashboard: {
    titulo: 'El día',
    corto: 'Día',
    resumen: 'Cómo va la venta de hoy, hora por hora.',
    paleta: 'lima',
    icono: ChartHistogramIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/dashboard'),
  },
  mesas: {
    titulo: 'Mapa de mesas',
    corto: 'Mesas',
    resumen: 'Qué mesa está libre, cuál espera su comida y cuál pide la cuenta.',
    paleta: 'electrico',
    icono: Table01Icon,
    grupo: 'servicio',
    roles: ['duena', 'caja', 'mesero'],
    carga: () => import('~/routes/mesas'),
  },
  orden: {
    titulo: 'Tomar orden',
    corto: 'Orden',
    resumen: 'La carta, cada platillo a su gusto y la comanda a cocina.',
    paleta: 'cielo',
    icono: NoteEditIcon,
    grupo: 'servicio',
    roles: ['duena', 'caja', 'mesero'],
    carga: () => import('~/routes/orden'),
  },
  'para-llevar': {
    titulo: 'Para llevar',
    corto: 'Para llevar',
    resumen: 'Cada pedido en su bolsa, con su nombre y su hora.',
    paleta: 'electrico',
    icono: ShoppingBag01Icon,
    grupo: 'servicio',
    roles: ['duena', 'caja', 'mesero'],
    carga: () => import('~/routes/llevar'),
  },
  cobrar: {
    titulo: 'Cobrar',
    corto: 'Cobrar',
    resumen: 'Lo que falta por cobrar y cómo pagan.',
    paleta: 'brasa',
    icono: CreditCardIcon,
    grupo: 'caja',
    roles: ['duena', 'caja', 'mesero'],
    carga: () => import('~/routes/cobrar'),
  },
  cocina: {
    titulo: 'Cocina',
    corto: 'Cocina',
    resumen: 'Las comandas en curso y cuánto llevan esperando.',
    paleta: 'humo',
    icono: ChefHatIcon,
    grupo: 'servicio',
    roles: ['duena', 'cocina'],
    carga: () => import('~/routes/cocina'),
  },
  ventas: {
    titulo: 'Ventas',
    corto: 'Ventas',
    resumen: 'Encontrar una venta, reimprimirla, corregirla o devolverla.',
    paleta: 'cielo',
    icono: ReceiptTextIcon,
    grupo: 'caja',
    roles: ['duena', 'caja'],
    carga: () => import('~/routes/ventas'),
  },
  registros: {
    titulo: 'Registros',
    corto: 'Registros',
    resumen: 'Qué pasó en el día, quién lo hizo y a qué hora.',
    paleta: 'humo',
    icono: TransactionHistoryIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/registros'),
  },
  corte: {
    titulo: 'Corte de caja',
    corto: 'Corte',
    resumen: 'Lo vendido en el turno y lo que debe haber en el cajón.',
    paleta: 'uva',
    icono: Invoice01Icon,
    grupo: 'caja',
    roles: ['duena', 'caja'],
    carga: () => import('~/routes/corte'),
  },
  negocio: {
    titulo: 'Negocio',
    corto: 'Negocio',
    resumen: 'Reportes, carta, equipo y clientes frecuentes.',
    paleta: 'lima',
    icono: Store01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/negocio'),
  },
  almacen: {
    titulo: 'Almacén',
    corto: 'Almacén',
    resumen: 'Lo que hay, lo que falta comprar y lo que se debe.',
    paleta: 'lima',
    icono: PackageIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/almacen'),
  },
  // La configuración del negocio se abre desde el engrane, no desde la barra.
  configuracion: {
    titulo: 'Configuración',
    corto: 'Configuración',
    resumen: 'El restaurante en miniatura: toca lo que quieras cambiar.',
    paleta: 'electrico',
    icono: Settings01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/configuracion'),
  },
  'el-negocio': {
    titulo: 'El negocio',
    corto: 'El negocio',
    resumen: 'Tu nombre, tu logo y tu dirección, ya puestos en el local y en el ticket.',
    paleta: 'electrico',
    icono: Store01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/el-negocio'),
  },
  ticket: {
    titulo: 'Ticket y folios',
    corto: 'Ticket',
    resumen: 'Qué dice cada papel, cuántas copias salen y qué folio sigue.',
    paleta: 'electrico',
    icono: Invoice01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/ticket'),
  },
  // Donde se arma: poner, mover y quitar mesas. Se entra desde Configuración y desde Mesas.
  'mapa-de-mesas': {
    titulo: 'Mapa de mesas',
    corto: 'Mapa de mesas',
    resumen: 'Dónde va cada mesa, en cada sección y en cada piso.',
    paleta: 'electrico',
    icono: Table01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/salon'),
  },
  // Se deja puesto una vez: cuáles cajas hay y con cuánto abren. Se entra desde Configuración.
  cajas: {
    titulo: 'Cajas',
    corto: 'Cajas',
    resumen: 'Cuáles hay, con cuánto abren y qué pide PIN.',
    paleta: 'electrico',
    icono: CashierIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/cajas'),
  },
  // Se decide una vez: la propina, los descuentos, quién cobra y si hay IVA. Se entra desde Configuración.
  'ventas-y-cobro': {
    titulo: 'Ventas y cobro',
    corto: 'Ventas y cobro',
    resumen: 'Propina, descuentos, quién cobra e IVA, en una cuenta de $100.',
    paleta: 'electrico',
    icono: ReceiptDollarIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/ventas-y-cobro'),
  },
  // Se deja puesto una vez: quién prepara qué. Se entra desde Configuración y desde Cocina.
  estaciones: {
    titulo: 'Cocina',
    corto: 'Estaciones',
    resumen: 'Quién prepara qué, a qué minuto se atrasa y si se oye.',
    paleta: 'electrico',
    icono: ChefHatIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/estaciones'),
  },
  // Cómo se ve y qué deja hacer el portal del cliente. Se entra desde Configuración.
  'portal-qr': {
    titulo: 'Portal QR',
    corto: 'Portal QR',
    resumen: 'Lo que ve el cliente en su teléfono al leer el código de su mesa.',
    paleta: 'electrico',
    icono: QrCodeIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => conHoja('portal-qr', import('~/routes/portal-qr')),
  },
  // La tarjeta de cliente frecuente: cómo se ve, sus reglas y cómo va. Se entra desde Configuración.
  frecuentes: {
    titulo: 'Cliente frecuente',
    corto: 'Frecuentes',
    resumen: 'La tarjeta de tus clientes: cómo se ve, qué se ganan y cuántos vuelven.',
    paleta: 'electrico',
    icono: LoyaltyCardIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => conHoja('frecuentes', import('~/routes/frecuentes')),
  },
  // Con ella encendida: leer el código de un cliente, sumarle su cuenta y entregarle su premio.
  tarjetas: {
    titulo: 'Tarjetas',
    corto: 'Tarjetas',
    resumen: 'Suma la visita de un cliente frecuente o entrégale su premio.',
    paleta: 'brasa',
    icono: LoyaltyCardIcon,
    grupo: 'caja',
    roles: ['duena', 'caja', 'mesero'],
    carga: () => conHoja('frecuentes', import('~/routes/tarjetas')),
  },
  // Cómo aparta la gente desde su teléfono. Se entra desde Configuración.
  'reservas-en-linea': {
    titulo: 'Reservas en línea',
    corto: 'Reservas',
    resumen: 'La página donde tu gente aparta su mesa: cómo se confirma, a qué horas y con qué cara.',
    paleta: 'electrico',
    icono: CalendarCheckIn01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => conHoja('reservas-linea', import('~/routes/reservas-en-linea')),
  },
  apariencia: {
    titulo: 'Apariencia',
    corto: 'Apariencia',
    resumen: 'Cómo se ven y se mueven las pantallas en todos los aparatos.',
    paleta: 'electrico',
    icono: PaintBucketIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => conHoja('aparatos', import('~/routes/apariencia')),
  },
  aparatos: {
    titulo: 'Aparatos',
    corto: 'Aparatos',
    resumen: 'Los aparatos del negocio: quién los trae, su caja y lo que tienen conectado.',
    paleta: 'electrico',
    icono: Tablet01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => conHoja('aparatos', import('~/routes/aparatos')),
  },
  arranque: {
    titulo: 'Primer arranque',
    corto: 'Arranque',
    resumen: 'De un negocio vacío a la primera venta: nombre, carta, mesas, gente y una práctica.',
    paleta: 'electrico',
    icono: Store01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => conHoja('aparatos', import('~/routes/arranque')),
  },
  // Cómo se compra cada cosa, los motivos y con cuánto se avisa. Se entra desde Configuración.
  catalogo: {
    titulo: 'Catálogo e insumos',
    corto: 'Catálogo',
    resumen: 'Cuánto trae lo que compras, los motivos y cuándo avisar que se acaba.',
    paleta: 'electrico',
    icono: WeightScale01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/catalogo'),
  },
  codigos: {
    titulo: 'Códigos de las mesas',
    corto: 'Códigos',
    resumen: 'El código de cada mesa: cómo se ve, imprimirlo y cambiarlo.',
    paleta: 'electrico',
    icono: QrCodeIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => conHoja('portal-qr', import('~/routes/codigos')),
  },
  // Qué se avisa, a quién y con qué suena. Se entra desde Configuración.
  avisos: {
    titulo: 'Avisos y sonido',
    corto: 'Avisos',
    resumen: 'Quién se entera de cada cosa, y cómo suena.',
    paleta: 'electrico',
    icono: Notification01Icon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/avisos'),
  },
  // Sacar, traer la carta y dejar en ceros. Se entra desde Configuración.
  datos: {
    titulo: 'Datos',
    corto: 'Datos',
    resumen: 'Llévate lo tuyo, trae tu carta y empieza en ceros.',
    paleta: 'electrico',
    icono: ArchiveIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/datos'),
  },
  // Quién entra, en qué puesto y con qué PIN. Se entra desde Configuración.
  personas: {
    titulo: 'Personas y permisos',
    corto: 'Personas',
    resumen: 'El equipo, su puesto, su PIN y qué abre cada quien.',
    paleta: 'electrico',
    icono: IdentityCardIcon,
    grupo: 'admin',
    roles: ['duena'],
    carga: () => import('~/routes/personas'),
  },
  componentes: {
    // («Piezas» se confundía con las «18 piezas» de la comanda, y «Componentes» no es palabra de restaurante.)
    titulo: 'Vitrina',
    corto: 'Vitrina',
    resumen: 'Cada pieza del POS por separado, con sus estados.',
    paleta: 'cielo',
    icono: GeometricShapes01Icon,
    grupo: 'muestra',
    roles: ['duena'],
    carga: () => import('~/routes/componentes'),
  },
} as const satisfies Record<string, Ruta>

export type RutaId = keyof typeof RUTAS

export const esRuta = (k: string): k is RutaId => k in RUTAS

/** El orden de la navegación: el del turno (servicio, caja, administración), no el de la lista. */
export const ORDEN_RUTAS: readonly RutaId[] = ['mesas', 'orden', 'cocina', 'para-llevar', 'cobrar', 'tarjetas', 'corte', 'dashboard', 'registros', 'negocio', 'almacen', '', 'componentes']

/** A dónde llega cada rol al entrar. Con el motor, todos a las mesas menos la cocina, como entraron desde el principio. */
export const CASA: Record<Rol, RutaId> = MOTOR ? { duena: 'mesas', caja: 'mesas', mesero: 'mesas', cocina: 'cocina' } : { duena: 'dashboard', caja: 'cobrar', mesero: 'mesas', cocina: 'cocina' }

/** Si el negocio dijo que sólo cobra la caja (Ventas y cobro), el mesero no llega a Cobrar. Sin tarjeta de cliente frecuente, Tarjetas no sale. */
const leToca = (rol: Rol, k: RutaId) => !(k === 'cobrar' && rol === 'mesero' && ventaGuardada().cobran === 'caja') && !(k === 'tarjetas' && !hayFrecuentes().si)
export const puede = (rol: Rol, k: RutaId) => conectada(k) && leToca(rol, k) && (RUTAS[k].roles as readonly Rol[]).includes(rol)
/** Las pantallas de un rol, en el orden del turno. */
export const rutasDe = (rol: Rol) => ORDEN_RUTAS.filter((k) => puede(rol, k))

/** El título de la pestaña: la pantalla y la marca («Cobrar · MorphiqPOS»); el inicio lleva sólo la marca. */
export const tituloDe = (k: RutaId) => (k ? `${RUTAS[k].titulo} · MorphiqPOS` : 'MorphiqPOS')
