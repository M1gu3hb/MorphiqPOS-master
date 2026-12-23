import { PAPEL_TIENE, PAPELES_ID, RENGLONES, type PapelId, type RenglonPapel } from '~/data/papel'

// EL BUSCADOR DE LA CONFIGURACIÓN: «quitar teléfono del ticket» encuentra ese interruptor sin entrar a ninguna sección.
// Cada ajuste dice cómo se llama, en qué sección vive y con qué otras palabras lo pide la gente. Sólo va lo que existe.

export type Ajuste = {
  id: string
  nombre: string
  /** La sección donde vive (el `id` de site/configuracion.ts). */
  seccion: string
  /** Otras formas de pedirlo. */
  palabras?: string
  /** Se prende y se apaga en el mismo resultado. */
  prende?: { papel: PapelId; renglon: RenglonPapel } | 'noche'
  /** El papel con el que abre «Ticket y folios». */
  papel?: PapelId
  /** La sección del panel de personalización en la que abre. */
  panel?: string
}

const EN: Record<PapelId, string> = { ticket: 'en el ticket', precuenta: 'en la precuenta', comanda: 'en la comanda', corte: 'en el corte' }
const DE: Record<PapelId, string> = { ticket: 'del ticket', precuenta: 'de la precuenta', comanda: 'de la comanda', corte: 'del corte' }

const TAMBIEN: Partial<Record<RenglonPapel, string>> = {
  logo: 'marca imagen',
  sucursal: 'nombre local',
  direccion: 'ubicación domicilio calle',
  telefono: 'número celular whatsapp',
  correo: 'email arroba',
  rfc: 'factura fiscal',
  atendio: 'mesero nombre',
  cliente: 'nombre',
  desglose: 'impuestos',
  pago: 'tarjeta efectivo',
  qr: 'cuadrito',
  mensaje: 'gracias despedida frase texto',
  entrega: 'firma cajera',
}

export const AJUSTES: readonly Ajuste[] = [
  { id: 'nombre', nombre: 'Nombre del negocio', seccion: 'negocio', palabras: 'restaurante marca letrero local' },
  { id: 'logo', nombre: 'Logo del negocio', seccion: 'negocio', palabras: 'marca imagen letrero dibujo' },
  { id: 'domicilio', nombre: 'Dirección del negocio', seccion: 'negocio', palabras: 'ubicación domicilio calle colonia sucursal' },
  { id: 'telefono', nombre: 'Teléfono del negocio', seccion: 'negocio', palabras: 'número celular whatsapp' },
  { id: 'correo', nombre: 'Correo del negocio', seccion: 'negocio', palabras: 'email arroba contacto' },
  { id: 'horario', nombre: 'Horario del negocio', seccion: 'negocio', palabras: 'abre cierra horas puerta letrero' },
  { id: 'rfc', nombre: 'RFC del negocio', seccion: 'negocio', palabras: 'factura fiscal' },
  { id: 'meta', nombre: 'Meta del día', seccion: 'negocio', palabras: 'venta objetivo cuánto vender' },
  { id: 'cambio-dia', nombre: 'Hora en que cambia el día', seccion: 'negocio', palabras: 'madrugada medianoche corte cierre' },
  { id: 'mesas', nombre: 'Añadir o quitar mesas', seccion: 'salon', palabras: 'nueva agregar silla personas forma tamaño mover acomodar' },
  { id: 'pisos', nombre: 'Pisos y secciones', seccion: 'salon', palabras: 'terraza barra balcón planta área zona afuera salón' },
  { id: 'folio', nombre: 'Siguiente folio', seccion: 'ticket', palabras: 'número consecutivo ticket', papel: 'ticket' },
  { id: 'folio-corte', nombre: 'Siguiente corte', seccion: 'ticket', palabras: 'número folio consecutivo caja', papel: 'corte' },
  { id: 'mensaje', nombre: 'Mensaje al final', seccion: 'ticket', palabras: 'gracias despedida frase texto', papel: 'ticket' },
  { id: 'rollo', nombre: 'Ancho del rollo', seccion: 'ticket', palabras: 'papel impresora milímetros 58 80', papel: 'ticket' },
  ...PAPELES_ID.map((p) => ({ id: `copias-${p}`, nombre: `Copias ${DE[p]}`, seccion: 'ticket', palabras: 'cuántas veces imprimir', papel: p })),
  ...PAPELES_ID.flatMap((p) => PAPEL_TIENE[p].map((r) => ({ id: `${p}-${r}`, nombre: `${RENGLONES[r]} ${EN[p]}`, seccion: 'ticket', palabras: TAMBIEN[r], prende: { papel: p, renglon: r } }))),
  { id: 'noche', nombre: 'Modo noche', seccion: 'apariencia', palabras: 'oscuro claro día tema negro', prende: 'noche' },
  { id: 'paleta', nombre: 'Colores del negocio', seccion: 'apariencia', palabras: 'paleta tema pintura maqueta', panel: 'apariencia' },
  { id: 'fondo', nombre: 'Fondo', seccion: 'apariencia', palabras: 'color malla intensidad', panel: 'fondo' },
  { id: 'movimiento', nombre: 'Movimiento', seccion: 'apariencia', palabras: 'animaciones calma', panel: 'movimiento' },
  { id: 'cifras', nombre: 'Estilo de las cifras', seccion: 'apariencia', palabras: 'letra tipografía números', panel: 'tipografia' },
  { id: 'tarjetas', nombre: 'Tarjetas y vidrio', seccion: 'apariencia', palabras: 'transparencia cristal', panel: 'tarjetas' },
  { id: 'navegacion', nombre: 'Barra de navegación', seccion: 'apariencia', palabras: 'menú lateral abajo', panel: 'navegacion' },
  { id: 'sonido', nombre: 'Sonido', seccion: 'avisos', palabras: 'volumen ruido silencio campana', panel: 'sonido' },
  { id: 'vibracion', nombre: 'Vibración', seccion: 'avisos', palabras: 'vibrar', panel: 'sonido' },
]

/** Sin acentos ni mayúsculas, en palabras. */
export const enPalabras = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    // «R.F.C.» es una palabra.
    .replace(/(?<=\p{L})\.(?=\p{L})/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/** Lo que se dice al pedir algo y no ayuda a encontrarlo. */
const DE_MAS = new Set('a activar agregar al anadir apagar bajar como con cambiar cambia cambio de del desactivar donde el en encender la las lo los me mi mis mostrar no ocultar para poner pon por prender que quiero quita quitar sacar se sin subir un una ver y'.split(' '))

const coincide = (pedida: string, palabra: string) => palabra.startsWith(pedida) || (palabra.length > 3 && pedida.startsWith(palabra))

const NOMBRE = 3
const OTRAS = 1

/** Lo que mejor contesta `pedido`: tienen que aparecer todas sus palabras, y pesa más que estén en el nombre. */
export function buscarAjustes(pedido: string, secciones: readonly { id: string; nombre: string }[], ajustes: readonly Ajuste[] = AJUSTES): Ajuste[] {
  const todas = enPalabras(pedido)
  const utiles = todas.filter((p) => !DE_MAS.has(p))
  // «no» o «lo» a medio escribir pueden ser «noche» o «logo».
  const pedidas = utiles.length ? utiles : todas
  if (!pedidas.length) return []
  const nombres = new Map(secciones.map((s) => [s.id, s.nombre]))
  const puntos = ajustes.flatMap((ajuste) => {
    const seccion = nombres.get(ajuste.seccion)
    if (seccion === undefined) return []
    const suyas = enPalabras(ajuste.nombre)
    const otras = enPalabras(`${ajuste.palabras ?? ''} ${seccion}`)
    let suma = 0
    for (const p of pedidas) {
      const vale = suyas.some((s) => coincide(p, s)) ? NOMBRE : otras.some((o) => coincide(p, o)) ? OTRAS : 0
      if (!vale) return []
      suma += vale
    }
    return [{ ajuste, suma }]
  })
  const mejor = Math.max(0, ...puntos.map((x) => x.suma))
  return puntos.filter((x) => x.suma === mejor).map((x) => x.ajuste)
}
