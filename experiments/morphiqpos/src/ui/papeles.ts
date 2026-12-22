import type { PapelId, RenglonPapel } from '~/data/papel'
import { mxn, NEGOCIO } from '~/data/restaurante'
import { totalesTicket, TICKET } from '~/data/muestras'
import { ajustesPapel } from '~/site/papel-negocio'

// Lo que lleva cada papel que sale de la impresora, de arriba abajo: el ticket, el corte de caja y la hoja de prueba.
// Es una sola lista de partes, y de ella salen las cuatro versiones: el papel de la pantalla (ui/ticket.tsx), los bytes
// de la térmica y el HTML de las impresoras con controlador de Windows (los dos en ui/escpos.ts) y la imagen que se
// comparte (site/compartir.ts). Lo que se agrega o se quita aquí cambia en las cuatro: no pueden decir cosas distintas.
//
// El ticket corto es el de la marca: logo, sucursal, mesa y orden, fecha, platillos, sumas, total, QR y gracias. Lo
// demás (quién atendió, cliente, descuento, propina, pago, cambio, COPIA) sale sólo cuando existe, con el mismo estilo.
// Lo que vale cero no se imprime.

export type Parte = (
  /** El logo de una tinta. */
  | { tipo: 'logo' }
  /** Un renglón centrado. */
  | { tipo: 'centro'; texto: string; fuerte?: boolean }
  /** La línea de guiones. */
  | { tipo: 'guiones' }
  /** Tres columnas: cantidad, nombre e importe. */
  | { tipo: 'platillo'; cant: number; nombre: string; importe: string }
  /** Nombre a la izquierda y su valor a la derecha. */
  | { tipo: 'suma'; nombre: string; valor: string }
  /** Lo mismo, grande y en negrita: sólo el total. */
  | { tipo: 'total'; nombre: string; valor: string }
  /** Un renglón suelto, a la izquierda. */
  | { tipo: 'texto'; texto: string }
  /** Un código QR que lleva a `dato`. */
  | { tipo: 'qr'; dato: string }
  /** Un encabezado grande y centrado: la mesa de la comanda. */
  | { tipo: 'titulo'; texto: string }
  /** Lo que se prepara, en grande y sin precio, con su nota. */
  | { tipo: 'pieza'; cant: number; nombre: string; nota?: string }
) & {
  /** Con qué nombre se quita del papel en «Ticket y folios». Sin clave, siempre sale. */
  clave?: RenglonPapel
}

/** Lo que el negocio dejó en ese papel. `todo` trae también lo quitado: lo pide la pantalla donde se configura. */
const quedan = (papel: PapelId, partes: Parte[], todo?: boolean) => (todo ? partes : partes.filter((p) => !p.clave || !ajustesPapel().fuera[papel].includes(p.clave)))

/** «1,234.50»: en el papel sólo el total lleva el signo de pesos. */
const monto = (n: number) => mxn(n).replace(/[$\s]/g, '')

// ─── El ticket ──────────────────────────────────────────────────────────────

export type LineaTicket = Readonly<{ cant: number; nombre: string; total: number }>

export type DatosTicket = Readonly<{
  /** El folio del cobro: en el papel es el número de orden. */
  folio: string
  mesa: number
  /** Quién atendió la mesa. */
  mesero?: string
  /** «21/12/2026 14:08» (`fechaDePapel`). */
  fecha: string
  lineas: readonly LineaTicket[]
  subtotal: number
  iva: number
  propina: number
  /** 0–1. */
  propinaPct: number
  total: number
  /** Con qué se pagó y, si la cuenta se dividió, en cuántas («3 partes», «4 personas»): el método es el de la última. */
  pago?: Readonly<{ metodo: string; partes?: string }>
  /** Lo que se le regresó al cliente, si pagó en efectivo. */
  cambio?: number
  /** El descuento a la cuenta, con su porqué («10 % · Cumpleaños»): el subtotal y el IVA ya lo traen restado. */
  descuento?: { nombre: string; monto: number }
  /** A nombre de quién va la cuenta, si se le puso cliente. */
  cliente?: string
}>

type Opciones = { copia?: boolean; todo?: boolean }

/** La cabeza del ticket y de la precuenta: de quién es, de qué mesa, cuándo y quién atendió. */
function cabeza(t: DatosTicket, titulo: string | null, atendio: string): Parte[] {
  const p: Parte[] = [{ tipo: 'logo', clave: 'logo' }]
  if (titulo) p.push({ tipo: 'centro', texto: titulo, fuerte: true })
  p.push(
    { tipo: 'centro', texto: NEGOCIO.sucursal, clave: 'sucursal' },
    { tipo: 'centro', texto: NEGOCIO.direccion, clave: 'direccion' },
    { tipo: 'centro', texto: `Tel. ${NEGOCIO.telefono}`, clave: 'telefono' },
    { tipo: 'centro', texto: `RFC ${NEGOCIO.rfc}`, clave: 'rfc' },
    { tipo: 'centro', texto: `Mesa ${t.mesa} · Orden ${t.folio}` },
    { tipo: 'centro', texto: t.fecha },
  )
  if (t.mesero) p.push({ tipo: 'centro', texto: `${atendio} ${t.mesero}`, clave: 'atendio' })
  if (t.cliente) p.push({ tipo: 'centro', texto: `A nombre de ${t.cliente}`, clave: 'cliente' })
  return p
}

/** Lo que se consumió y lo que suma, hasta el total. */
function cuenta(t: DatosTicket): Parte[] {
  const p: Parte[] = [{ tipo: 'guiones' }]
  for (const l of t.lineas) p.push({ tipo: 'platillo', cant: l.cant, nombre: l.nombre, importe: monto(l.total) })
  p.push({ tipo: 'guiones' })
  if (t.descuento) p.push({ tipo: 'suma', nombre: `Descuento ${t.descuento.nombre}`, valor: `−${monto(t.descuento.monto)}` })
  p.push({ tipo: 'suma', nombre: 'Subtotal', valor: monto(t.subtotal), clave: 'desglose' }, { tipo: 'suma', nombre: 'IVA 16\u00a0%', valor: monto(t.iva), clave: 'desglose' })
  if (t.propina > 0) p.push({ tipo: 'suma', nombre: `Propina ${Math.round(t.propinaPct * 100)}\u00a0%`, valor: monto(t.propina) })
  p.push({ tipo: 'total', nombre: 'Total', valor: mxn(t.total) })
  return p
}

/** El final: el código y el mensaje del negocio. */
function pie(): Parte[] {
  const { mensaje } = ajustesPapel()
  const p: Parte[] = [{ tipo: 'guiones' }, { tipo: 'qr', dato: NEGOCIO.qr, clave: 'qr' }]
  if (mensaje.trim()) p.push({ tipo: 'centro', texto: mensaje.trim(), clave: 'mensaje' })
  return p
}

export function partesDeTicket(t: DatosTicket, { copia = false, todo }: Opciones = {}): Parte[] {
  const p = [...cabeza(t, copia ? 'COPIA' : null, 'Te atendió'), ...cuenta(t)]
  if (t.pago?.partes) p.push({ tipo: 'suma', nombre: 'Pago', valor: t.pago.partes, clave: 'pago' }, { tipo: 'suma', nombre: 'La última', valor: t.pago.metodo, clave: 'pago' })
  else if (t.pago) p.push({ tipo: 'suma', nombre: 'Pago', valor: t.pago.metodo, clave: 'pago' })
  if (t.cambio) p.push({ tipo: 'suma', nombre: 'Cambio', valor: monto(t.cambio) })
  return quedan('ticket', [...p, ...pie()], todo)
}

/** La cuenta que se lleva a la mesa antes de cobrar: dice que lo es, y no trae pago ni cambio. */
export const partesDePrecuenta = (t: DatosTicket, { todo }: Opciones = {}): Parte[] => quedan('precuenta', [...cabeza(t, 'PRECUENTA', 'Te atiende'), ...cuenta(t), ...pie()], todo)

// ─── La comanda ─────────────────────────────────────────────────────────────

export type DatosComanda = Readonly<{ mesa: number; orden: string; hora: string; mesero?: string; lineas: readonly Readonly<{ cant: number; nombre: string; nota?: string }>[] }>

/** Lo que se lee de lejos en la cocina: la mesa, lo que se prepara y sus notas. Nunca lleva precios. */
export function partesDeComanda(c: DatosComanda, { todo }: Opciones = {}): Parte[] {
  const p: Parte[] = [{ tipo: 'titulo', texto: `Mesa ${c.mesa}` }, { tipo: 'centro', texto: `Orden ${c.orden} · ${c.hora}` }]
  if (c.mesero) p.push({ tipo: 'centro', texto: c.mesero, clave: 'atendio' })
  p.push({ tipo: 'guiones' }, ...c.lineas.map((l): Parte => ({ tipo: 'pieza', cant: l.cant, nombre: l.nombre, nota: l.nota })))
  return quedan('comanda', p, todo)
}

/** El ticket de muestra: el de la galería, el del panel y el que se comparte de prueba. */
export function ticketDeMuestra(lineas: DatosTicket['lineas'] = TICKET.lineas): DatosTicket {
  const x = totalesTicket({ lineas })
  return { folio: TICKET.folio, mesa: TICKET.mesa, fecha: TICKET.fecha, lineas, subtotal: x.subtotal, iva: x.iva, propina: 0, propinaPct: 0, total: x.total }
}

// ─── El corte de caja ───────────────────────────────────────────────────────

export type DatosCorte = Readonly<{
  caja: string
  /** Quien llevó la caja. */
  cajera: string
  /** Quien hizo el corte y entrega el dinero. */
  entrega: string
  fecha: string
  desde: string
  hasta: string
  tickets: number
  contado: number
  /** Con signo: falta o sobra. */
  diferencia: number
  deposito: number
  fondo: number
  venta: number
  folio: string
}>

export function partesDeCorte(c: DatosCorte, { todo }: Opciones = {}): Parte[] {
  const p: Parte[] = [
    { tipo: 'logo', clave: 'logo' },
    { tipo: 'centro', texto: NEGOCIO.sucursal, clave: 'sucursal' },
    { tipo: 'centro', texto: `Corte de caja · ${c.caja}` },
    { tipo: 'centro', texto: c.fecha },
    { tipo: 'centro', texto: `Turno de ${c.desde} a ${c.hasta}` },
    { tipo: 'centro', texto: `${c.cajera} · ${c.tickets} ${c.tickets === 1 ? 'ticket' : 'tickets'}` },
    { tipo: 'guiones' },
    { tipo: 'suma', nombre: 'Efectivo contado', valor: monto(c.contado) },
    { tipo: 'suma', nombre: 'Diferencia', valor: c.diferencia === 0 ? 'Cuadra' : `${c.diferencia > 0 ? '+' : '−'}${monto(Math.abs(c.diferencia))}` },
    { tipo: 'suma', nombre: 'Al banco', valor: monto(c.deposito) },
    { tipo: 'suma', nombre: 'Fondo de mañana', valor: monto(c.fondo) },
    { tipo: 'total', nombre: 'Venta', valor: mxn(c.venta) },
    { tipo: 'guiones' },
    { tipo: 'centro', texto: `Entrega ${c.entrega}`, clave: 'entrega' },
    { tipo: 'centro', texto: 'Recibe quien abre mañana', clave: 'entrega' },
    { tipo: 'centro', texto: `Folio ${c.folio}` },
  ]
  return quedan('corte', p, todo)
}

// ─── La hoja de prueba ──────────────────────────────────────────────────────

/** Una regla para elegir las columnas, 0123456789 hasta el ancho, y una línea con acentos. */
export function partesDePrueba(columnas: number, fecha: string): Parte[] {
  return [
    { tipo: 'logo' },
    { tipo: 'centro', texto: NEGOCIO.sucursal },
    { tipo: 'centro', texto: 'Prueba de impresión' },
    { tipo: 'centro', texto: fecha },
    { tipo: 'guiones' },
    { tipo: 'texto', texto: '0123456789'.repeat(Math.ceil(columnas / 10)).slice(0, columnas) },
    { tipo: 'texto', texto: `${columnas} columnas. Si la regla de arriba se parte en dos renglones, son menos.` },
    { tipo: 'guiones' },
    { tipo: 'texto', texto: 'Acentos: áéíóú ÁÉÍÓÚ ñÑ üÜ ¿¡ $1,234.50' },
  ]
}

// ─── Lo que tarda en salir ──────────────────────────────────────────────────

/** Lo que mide cada parte, en renglones: el logo y el QR ocupan varios, y la línea de guiones, uno con su aire. */
const ALTO: Partial<Record<Parte['tipo'], number>> = { logo: 6.5, qr: 6, guiones: 1.3, total: 1.8 }

/** Cuántos renglones de alto ocupa un papel: con esto se calcula lo que tarda en imprimirse (`msDeImpresion`). */
export const renglonesDe = (partes: readonly Parte[]) => partes.reduce((n, p) => n + (ALTO[p.tipo] ?? 1), 0)
