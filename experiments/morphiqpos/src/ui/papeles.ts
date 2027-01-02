import { CABEZA_PROPIA, mesaDelPapel, type PapelId, type RenglonPapel } from '~/data/papel'
import { conMarca, logoDiceNombre, partesDeDomicilio } from '~/data/negocio'
import { mxn, NEGOCIO } from '~/data/restaurante'
import { conIva, desgloseDe, nombreDelIva } from '~/data/iva'
import type { Extra } from '~/data/menu'
import { TICKET } from '~/data/muestras'
import { negocio } from '~/site/negocio-vivo'
import { ajustesPapel } from '~/site/papel-negocio'
import { ivaDelNegocio } from '~/site/venta-guardada'

// Lo que lleva cada papel que sale de la impresora, de arriba abajo: el ticket, el corte de caja y la hoja de prueba.
// Es una sola lista de partes, y de ella salen las cuatro versiones: el papel de la pantalla (ui/ticket.tsx), los bytes
// de la térmica y el HTML de las impresoras con controlador de Windows (los dos en ui/escpos.ts) y la imagen que se
// comparte (site/compartir.ts). Lo que se agrega o se quita aquí cambia en las cuatro: no pueden decir cosas distintas.
//
// El ticket corto es el de la marca: logo, sucursal, mesa y orden, fecha, platillos, sumas, total, QR y gracias. Lo
// demás (quién atendió, cliente, descuento, propina, pago, cambio, COPIA) sale sólo cuando existe, con el mismo estilo.
// Lo que vale cero no se imprime. En cuanto el negocio pone lo suyo («El negocio», P02), la cabeza es la suya: logo,
// nombre, dirección en un renglón, teléfono, correo y RFC, y una línea de guiones antes de la mesa.

export type Parte = (
  /** El logo de una tinta. */
  | { tipo: 'logo' }
  /** Cómo se llama el negocio, cuando su logo no lo dice. */
  | { tipo: 'nombre'; texto: string }
  /** Un renglón centrado. */
  | { tipo: 'centro'; texto: string; fuerte?: boolean }
  /** La línea de guiones. */
  | { tipo: 'guiones' }
  /** Tres columnas: cantidad, nombre e importe. */
  | { tipo: 'platillo'; cant: number; nombre: string; importe: string; /** Debajo, lo que le cambió el precio: uno por renglón. */ extras?: readonly string[] }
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

export type LineaTicket = Readonly<{ cant: number; nombre: string; total: number; /** Ya van dentro del total. */ extras?: readonly Extra[] }>

export type DatosTicket = Readonly<{
  /** El folio del cobro: en el papel es el número de orden. */
  folio: string
  mesa: number
  /** Cómo se llamaba la mesa al cobrarla, si tenía nombre propio. */
  lugar?: string
  /** Quién atendió la mesa. */
  mesero?: string
  /** «21/12/2026 14:08» (`fechaDePapel`). */
  fecha: string
  lineas: readonly LineaTicket[]
  /** Con el IVA encendido (data/iva.ts), cómo se parte el consumo. El ticket se queda con el que tenía al cobrarse. */
  subtotal?: number
  iva?: number
  ivaPuntos?: number
  propina: number
  /** 0–1. */
  propinaPct: number
  total: number
  /** Lo que ya había pagado al reservar. */
  anticipo?: number
  /** Con qué se pagó y, si la cuenta se dividió, en cuántas («3 partes», «4 personas»): el método es el de la última. */
  pago?: Readonly<{ metodo: string; partes?: string }>
  /** Lo que se le regresó al cliente, si pagó en efectivo. */
  cambio?: number
  /** El descuento a la cuenta, con su porqué («10 % · Cumpleaños»): el subtotal y el IVA ya lo traen restado. */
  descuento?: { nombre: string; monto: number }
  /** A nombre de quién va la cuenta, si se le puso cliente. */
  cliente?: string
  /** Con la tarjeta de cliente frecuente encendida: a dónde lleva su código. Al abrirlo, esa cuenta le suma a quien lo escanea. */
  tarjeta?: string
}>

type Opciones = {
  copia?: boolean
  todo?: boolean
  /** Con la cabeza del negocio aunque todavía no haya puesto nada suyo: la muestra de «El negocio». */
  suyo?: boolean
}

/**
 * De quién es el papel: su logo y, si el logo no trae el nombre, su nombre. El nombre no se quita: un papel siempre dice
 * de quién es.
 */
function deQuien(suyo: boolean, sinLogo: boolean): Parte[] {
  if (!suyo) return [{ tipo: 'logo', clave: 'logo' }]
  const n = negocio()
  const p: Parte[] = conMarca(n) || n.logo ? [{ tipo: 'logo', clave: 'logo' }] : []
  if (!logoDiceNombre(n) || sinLogo) p.push({ tipo: 'nombre', texto: n.nombre.trim() })
  return p
}

/** Dónde está: la calle y la zona en un renglón. Si se quita una, queda la otra. */
function dondeEsta(fuera: readonly RenglonPapel[]): Parte[] {
  const { calle, zona } = partesDeDomicilio(negocio().domicilio)
  const juntas = !fuera.includes('direccion') && !fuera.includes('sucursal')
  const p: Parte[] = []
  if (calle) p.push({ tipo: 'centro', texto: juntas && zona ? `${calle}, ${zona}` : calle, clave: 'direccion' })
  if (zona && !(juntas && calle)) p.push({ tipo: 'centro', texto: zona, clave: 'sucursal' })
  return p
}

/** Lo quitado de ese papel. Antes de que el negocio ponga lo suyo, su cabeza todavía no se usa: nadie le ha quitado nada. */
const quitadosDe = (papel: PapelId, suyo: boolean) => {
  const fuera = ajustesPapel().fuera[papel]
  return suyo && !negocio().propio ? fuera.filter((r) => !CABEZA_PROPIA.includes(r)) : fuera
}

/** La cabeza del ticket y de la precuenta: de quién es, de qué mesa, cuándo y quién atendió. */
function cabeza(papel: 'ticket' | 'precuenta', t: DatosTicket, titulo: string | null, atendio: string, suyo = negocio().propio): Parte[] {
  const fuera = quitadosDe(papel, suyo)
  const p = deQuien(suyo, fuera.includes('logo'))
  if (suyo) {
    const { telefono, correo, rfc } = negocio()
    p.push(...dondeEsta(fuera))
    if (telefono.trim()) p.push({ tipo: 'centro', texto: `Tel. ${telefono.trim()}`, clave: 'telefono' })
    if (correo) p.push({ tipo: 'centro', texto: correo, clave: 'correo' })
    if (rfc) p.push({ tipo: 'centro', texto: `RFC ${rfc}`, clave: 'rfc' })
    p.push({ tipo: 'guiones' })
  }
  if (titulo) p.push({ tipo: 'centro', texto: titulo, fuerte: true })
  if (!suyo)
    p.push(
      { tipo: 'centro', texto: NEGOCIO.sucursal, clave: 'sucursal' },
      { tipo: 'centro', texto: NEGOCIO.direccion, clave: 'direccion' },
      { tipo: 'centro', texto: `Tel. ${NEGOCIO.telefono}`, clave: 'telefono' },
      { tipo: 'centro', texto: negocio().correo, clave: 'correo' },
      { tipo: 'centro', texto: `RFC ${NEGOCIO.rfc}`, clave: 'rfc' },
    )
  p.push({ tipo: 'centro', texto: `${mesaDelPapel(t)} · Orden ${t.folio}` }, { tipo: 'centro', texto: t.fecha })
  if (t.mesero) p.push({ tipo: 'centro', texto: `${atendio} ${t.mesero}`, clave: 'atendio' })
  if (t.cliente) p.push({ tipo: 'centro', texto: `A nombre de ${t.cliente}`, clave: 'cliente' })
  return p
}

/** «Con tocino +10.00 c/u». De lo que no se cobra, sólo qué llevaba. */
export const extrasEnPapel = ({ cant, total, extras = [] }: Pick<LineaTicket, 'cant' | 'total' | 'extras'>) =>
  extras.map(({ nombre, precio }) => (precio === undefined || total === 0 ? nombre : `${nombre} ${precio < 0 ? '−' : '+'}${monto(Math.abs(precio))}${cant === 1 ? '' : ' c/u'}`))

/** Lo que se consumió y lo que suma, hasta el total. */
function cuenta(t: DatosTicket): Parte[] {
  const p: Parte[] = [{ tipo: 'guiones' }]
  for (const l of t.lineas) p.push({ tipo: 'platillo', cant: l.cant, nombre: l.nombre, importe: monto(l.total), ...(l.extras?.length && { extras: extrasEnPapel(l) }) })
  p.push({ tipo: 'guiones' })
  if (t.descuento) p.push({ tipo: 'suma', nombre: `Descuento ${t.descuento.nombre}`, valor: `−${monto(t.descuento.monto)}` })
  if (t.subtotal !== undefined && t.iva !== undefined)
    p.push({ tipo: 'suma', nombre: 'Subtotal', valor: monto(t.subtotal), clave: 'desglose' }, { tipo: 'suma', nombre: nombreDelIva(t.ivaPuntos), valor: monto(t.iva), clave: 'desglose' })
  // Entre un descuento y una propina, de cuánto sale la propina.
  else if (t.descuento && t.propina > 0) p.push({ tipo: 'suma', nombre: 'Subtotal', valor: monto(t.total - t.propina) })
  if (t.propina > 0) p.push({ tipo: 'suma', nombre: `Propina ${Math.round(t.propinaPct * 100)}\u00a0%`, valor: monto(t.propina) })
  p.push({ tipo: 'total', nombre: 'Total', valor: mxn(t.total) })
  if (t.anticipo) p.push({ tipo: 'suma', nombre: 'Anticipo', valor: `−${monto(t.anticipo)}` }, { tipo: 'suma', nombre: 'Por pagar', valor: monto(t.total - t.anticipo) })
  return p
}

/** El final: el código y el mensaje del negocio. */
function pie(tarjeta?: string): Parte[] {
  const { mensaje } = ajustesPapel()
  const p: Parte[] = [{ tipo: 'guiones' }]
  if (tarjeta) p.push({ tipo: 'centro', texto: 'Suma esta cuenta a tu tarjeta de cliente frecuente', clave: 'qr' })
  p.push({ tipo: 'qr', dato: tarjeta ?? NEGOCIO.qr, clave: 'qr' })
  if (mensaje.trim()) p.push({ tipo: 'centro', texto: mensaje.trim(), clave: 'mensaje' })
  return p
}

export function partesDeTicket(t: DatosTicket, { copia = false, todo, suyo }: Opciones = {}): Parte[] {
  const p = [...cabeza('ticket', t, copia ? 'COPIA' : null, 'Te atendió', suyo), ...cuenta(t)]
  if (t.pago?.partes) p.push({ tipo: 'suma', nombre: 'Pago', valor: t.pago.partes, clave: 'pago' }, { tipo: 'suma', nombre: 'La última', valor: t.pago.metodo, clave: 'pago' })
  else if (t.pago) p.push({ tipo: 'suma', nombre: 'Pago', valor: t.pago.metodo, clave: 'pago' })
  if (t.cambio) p.push({ tipo: 'suma', nombre: 'Cambio', valor: monto(t.cambio) })
  return quedan('ticket', [...p, ...pie(t.tarjeta)], todo)
}

/** La cuenta que se lleva a la mesa antes de cobrar: dice que lo es, y no trae pago ni cambio. */
export const partesDePrecuenta = (t: DatosTicket, { todo }: Opciones = {}): Parte[] => quedan('precuenta', [...cabeza('precuenta', t, 'PRECUENTA', 'Te atiende'), ...cuenta(t), ...pie()], todo)

// ─── La comanda ─────────────────────────────────────────────────────────────

export type DatosComanda = Readonly<{ mesa: number; lugar?: string; orden: string; hora: string; mesero?: string; lineas: readonly Readonly<{ cant: number; nombre: string; nota?: string }>[] }>

/** Lo que se lee de lejos en la cocina: la mesa, lo que se prepara y sus notas. Nunca lleva precios. */
export function partesDeComanda(c: DatosComanda, { todo }: Opciones = {}): Parte[] {
  const p: Parte[] = [{ tipo: 'titulo', texto: mesaDelPapel(c) }, { tipo: 'centro', texto: `Orden ${c.orden} · ${c.hora}` }]
  if (c.mesero) p.push({ tipo: 'centro', texto: c.mesero, clave: 'atendio' })
  p.push({ tipo: 'guiones' }, ...c.lineas.map((l): Parte => ({ tipo: 'pieza', cant: l.cant, nombre: l.nombre, nota: l.nota })))
  return quedan('comanda', p, todo)
}

/** El ticket de muestra: el de la galería, el del panel y el que se comparte de prueba. */
export function ticketDeMuestra(lineas: DatosTicket['lineas'] = TICKET.lineas): DatosTicket {
  const iva = ivaDelNegocio()
  const total = conIva(lineas.reduce((s, l) => s + l.total, 0), iva)
  return { folio: TICKET.folio, mesa: TICKET.mesa, fecha: TICKET.fecha, lineas, ...desgloseDe(total, iva), propina: 0, propinaPct: 0, total }
}

/**
 * El ticket para «El negocio»: la cabeza con sus datos y la cuenta hasta el total. Trae también lo que se quitó en «Ticket
 * y folios», con su lista: ahí se ve tenue, para que no parezca que se perdió. El logo quitado sí se va: en su lugar queda
 * el nombre.
 */
export function cabezaDeMuestra(): { partes: Parte[]; quitados: RenglonPapel[] } {
  const todas = partesDeTicket(ticketDeMuestra(TICKET.lineas.slice(0, 3)), { todo: true, suyo: true })
  const quitados = quitadosDe('ticket', true)
  const partes = todas.slice(0, todas.findIndex((p) => p.tipo === 'total') + 1).filter((p) => p.tipo !== 'logo' || !quitados.includes('logo'))
  return { partes, quitados: quitados.filter((r) => partes.some((p) => p.clave === r)) }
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
  /** De dónde sale lo que debe haber: sus renglones suman eso, y lo contado menos eso es la diferencia. */
  cajon?: Readonly<{ fondo: number; /** Las propinas del equipo que ya estaban al abrir. */ deAntes?: number; ventas: number; propinas: number; movimientos: readonly Readonly<{ concepto: string; monto: number }>[]; debeHaber: number }>
  /** Con signo: falta o sobra. */
  diferencia: number
  /** De lo contado, las propinas del equipo: se quedan en el cajón hasta que se le entreguen. */
  alEquipo?: number
  deposito: number
  fondo: number
  venta: number
  /** Lo que el banco aprobó con tarjeta y no es de ninguna cuenta: no va en la venta. */
  porAclarar?: readonly Readonly<{ concepto: string; monto: number }>[]
  /** Lo que se pagó al reservar: no entró a la caja. Lo que sobra lo resuelve gerencia. */
  anticipos?: Readonly<{ usado: number; sobran: readonly Readonly<{ quien: string; monto: number }>[]; /** De quien reservó y no llegó, o canceló tarde. */ seQuedan?: readonly Readonly<{ quien: string; monto: number; porque: 'no-llego' | 'cancelada' }>[] }>
  /** Lo que la terminal dejó sin contestar y alguien dijo que no pasó. */
  noPasaron?: readonly Readonly<{ concepto: string; monto: number }>[]
  folio: string
  /** Qué pasó con lo que falta o sobra. */
  motivo?: string
  /** Lo que dijo quien contó a ciegas, si después lo corrigió. */
  primero?: number
  /** Lo que no se cobró, por clase. */
  bajas?: readonly Readonly<{ nombre: string; monto: number }>[]
  /** La propina de cada quien, y si ya se le dio. */
  propinas?: readonly Readonly<{ nombre: string; toca: number; falta: number }>[]
}>

/** El local, en los papeles de la casa. Sin zona escrita no se repite el nombre. */
const enQueLocal = (): Parte[] => (partesDeDomicilio(negocio().domicilio).zona ? [{ tipo: 'centro', texto: NEGOCIO.sucursal, clave: 'sucursal' }] : [])

export function partesDeCorte(c: DatosCorte, { todo }: Opciones = {}): Parte[] {
  const suma = (nombre: string, n: number): Parte => ({ tipo: 'suma', nombre, valor: `${n < 0 ? '−' : ''}${monto(Math.abs(n))}` })
  const { cajon } = c
  const p: Parte[] = [
    ...deQuien(negocio().propio, ajustesPapel().fuera.corte.includes('logo')),
    ...enQueLocal(),
    { tipo: 'centro', texto: `Corte de caja · ${c.caja}` },
    { tipo: 'centro', texto: c.fecha },
    { tipo: 'centro', texto: `Turno de ${c.desde} a ${c.hasta}` },
    { tipo: 'centro', texto: `${c.cajera} · ${c.tickets} ${c.tickets === 1 ? 'ticket' : 'tickets'}` },
    { tipo: 'guiones' },
    // En este orden se rehace la cuenta con un lápiz.
    ...(cajon
      ? [
          suma('Fondo inicial', cajon.fondo),
          ...(cajon.deAntes ? [suma('Propinas de antes', cajon.deAntes)] : []),
          suma('Ventas en efectivo', cajon.ventas),
          ...(cajon.propinas ? [suma('Propinas en efectivo', cajon.propinas)] : []),
          ...cajon.movimientos.map((m) => suma(m.concepto, m.monto)),
          suma('Debe haber', cajon.debeHaber),
        ]
      : []),
    suma('Efectivo contado', c.contado),
    { tipo: 'suma', nombre: 'Diferencia', valor: c.diferencia === 0 ? 'Cuadra' : `${c.diferencia > 0 ? '+' : '−'}${monto(Math.abs(c.diferencia))}` },
    ...(c.alEquipo ? [suma('Del equipo, en propinas', c.alEquipo)] : []),
    ...(c.motivo ? [{ tipo: 'suma', nombre: 'Motivo', valor: c.motivo } as const] : []),
    ...(c.primero !== undefined ? [suma('Primer conteo', c.primero)] : []),
    suma('Al banco', c.deposito),
    suma('Fondo de mañana', c.fondo),
    { tipo: 'total', nombre: 'Venta', valor: mxn(c.venta) },
    ...(c.anticipos?.usado ? [suma('Anticipos, fuera de caja', c.anticipos.usado)] : []),
    ...(c.anticipos?.sobran ?? []).map((x) => suma(`Sobró de anticipo · ${x.quien}`, x.monto)),
    ...(c.anticipos?.seQuedan ?? []).map((x) => suma(`Anticipo que se queda · ${x.quien}`, x.monto)),
    ...(c.porAclarar ?? []).map((x) => suma(`Tarjeta por aclarar · ${x.concepto}`, x.monto)),
    ...(c.noPasaron ?? []).map((x) => suma(`Dijeron que no pasó · ${x.concepto}`, x.monto)),
    ...(c.bajas?.length ? [{ tipo: 'guiones' } as const, ...c.bajas.map((b) => suma(b.nombre, b.monto))] : []),
    ...(c.propinas?.length ? [{ tipo: 'guiones' } as const, { tipo: 'centro', texto: 'Propinas' } as const, ...c.propinas.map((p) => suma(p.falta > 0 ? `${p.nombre} (por dar)` : p.nombre, p.toca))] : []),
    { tipo: 'guiones' },
    { tipo: 'centro', texto: `Entrega ${c.entrega}`, clave: 'entrega' },
    { tipo: 'centro', texto: 'Recibe quien abre mañana', clave: 'entrega' },
    { tipo: 'centro', texto: `Folio ${c.folio}` },
  ]
  return quedan('corte', p, todo)
}

/** El cierre del día: la suma de los cortes que se hicieron hoy, con el folio de cada uno. `tickets`: los del día, si no vienen por corte. `anticipo`: lo que ya se había pagado al reservar. `personas`: lo que cobró cada quien, sólo con el motor. */
export function partesDelDia(cortes: readonly CorteDelDia[], fecha: string, tickets = cortes.reduce((t, c) => t + c.tickets, 0), anticipo = 0, personas: readonly CobroDelDia[] = []): Parte[] {
  const suma = (nombre: string, n: number): Parte => ({ tipo: 'suma', nombre, valor: `${n < 0 ? '−' : ''}${monto(Math.abs(n))}` })
  const de = (que: (c: CorteDelDia) => number) => Math.round(cortes.reduce((t, c) => t + que(c) * 100, 0)) / 100
  return [
    ...deQuien(negocio().propio, false),
    ...enQueLocal(),
    { tipo: 'centro', texto: 'Cierre del día' },
    { tipo: 'centro', texto: fecha },
    { tipo: 'guiones' },
    ...cortes.flatMap((c): Parte[] => [suma(c.caja, c.venta), { tipo: 'centro', texto: [c.folio, c.quien].filter(Boolean).join(' · ') }, ...(c.motivo ? [suma(c.motivo, c.diferencia)] : [])]),
    { tipo: 'guiones' },
    suma('Propinas', de((c) => c.propina)),
    suma('Diferencia', de((c) => c.diferencia)),
    ...(de((c) => c.debe) > 0 ? [suma('Se debe al equipo', de((c) => c.debe))] : []),
    { tipo: 'suma', nombre: 'Tickets', valor: String(tickets) },
    ...(anticipo > 0 ? [suma('Anticipos, fuera de caja', anticipo)] : []),
    { tipo: 'total', nombre: 'Venta', valor: mxn(de((c) => c.venta)) },
    ...(personas.length ? [{ tipo: 'guiones' } as const, { tipo: 'centro', texto: `Lo que cobró cada quien${anticipo > 0 ? ', con los anticipos' : ''}` } as const, ...personas.map((p) => suma(p.nombre, p.venta))] : []),
  ]
}
export type CobroDelDia = Readonly<{ nombre: string; cuentas: number; venta: number; propina: number }>
export type CorteDelDia = Readonly<{ caja: string; folio: string; quien: string; venta: number; propina: number; tickets: number; diferencia: number; motivo?: string; /** Lo que se le sigue debiendo al equipo. */ debe: number }>

// ─── La hoja de prueba ──────────────────────────────────────────────────────

/** Una regla para elegir las columnas, 0123456789 hasta el ancho, y una línea con acentos. */
export function partesDePrueba(columnas: number, fecha: string): Parte[] {
  return [
    ...deQuien(negocio().propio, false),
    ...enQueLocal(),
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
const ALTO: Partial<Record<Parte['tipo'], number>> = { logo: 6.5, nombre: 1.8, qr: 6, guiones: 1.3, total: 1.8 }

/** Cuántos renglones de alto ocupa un papel: con esto se calcula lo que tarda en imprimirse (`msDeImpresion`). */
export const renglonesDe = (partes: readonly Parte[]) => partes.reduce((n, p) => n + (ALTO[p.tipo] ?? 1) + (p.tipo === 'platillo' ? (p.extras?.length ?? 0) : 0), 0)
