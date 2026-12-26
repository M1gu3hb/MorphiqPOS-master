import { MOTOR } from '~/site/datos/encendido'

// Lo que el negocio decide de sus papeles: qué renglones lleva cada uno, cuántas copias salen, el mensaje del final y
// desde qué número siguen los folios. Lo cambia la dueña en «Ticket y folios» (site/papel-negocio.ts lo guarda) y lo lee
// `ui/papeles.ts`, de donde salen la pantalla, la térmica, el HTML, el PDF y lo que se comparte: cambia en todos a la vez.

export type PapelId = 'ticket' | 'precuenta' | 'comanda' | 'corte'
export const PAPELES_ID: readonly PapelId[] = ['ticket', 'precuenta', 'comanda', 'corte']

/** Los renglones que se pueden quitar. Mesa, orden, fecha, platillos y total no están: sin eso el papel no sirve. */
export const RENGLONES = {
  logo: 'Logo',
  sucursal: 'Sucursal',
  direccion: 'Dirección',
  telefono: 'Teléfono',
  correo: 'Correo',
  rfc: 'RFC',
  atendio: 'Quién atendió',
  cliente: 'Cliente',
  desglose: 'Subtotal e IVA',
  pago: 'Forma de pago',
  qr: 'Código QR',
  mensaje: 'Mensaje',
  entrega: 'Entrega y recibe',
} as const
export type RenglonPapel = keyof typeof RENGLONES

/** Cuáles de esos puede llevar cada papel, en el orden en que salen. */
export const PAPEL_TIENE: Readonly<Record<PapelId, readonly RenglonPapel[]>> = {
  ticket: ['logo', 'sucursal', 'direccion', 'telefono', 'correo', 'rfc', 'atendio', 'cliente', 'desglose', 'pago', 'qr', 'mensaje'],
  precuenta: ['logo', 'sucursal', 'direccion', 'telefono', 'correo', 'rfc', 'atendio', 'cliente', 'desglose', 'qr', 'mensaje'],
  comanda: ['atendio'],
  corte: ['logo', 'sucursal', 'entrega'],
}

export const LARGO_MENSAJE = 48
export const MAX_COPIAS = 3

export type AjustesPapel = Readonly<{
  fuera: Readonly<Record<PapelId, readonly RenglonPapel[]>>
  copias: Readonly<Record<PapelId, number>>
  mensaje: string
  /** Desde qué número siguen el ticket y el corte, si la dueña los adelantó. Sólo crecen. */
  folioDesde: number
  corteDesde: number
}>

/** Lo que el papel empieza a decir en cuanto el negocio pone lo suyo. */
export const CABEZA_PROPIA: readonly RenglonPapel[] = ['direccion', 'telefono', 'correo', 'rfc']
/** Con el motor el negocio siempre es suyo: el papel lo dice desde el primero. */
const SIN_DATOS: readonly RenglonPapel[] = MOTOR ? [] : CABEZA_PROPIA
/** Los papeles de siempre. */
export const DE_FABRICA: AjustesPapel = {
  fuera: { ticket: SIN_DATOS, precuenta: SIN_DATOS, comanda: [], corte: [] },
  copias: { ticket: 1, precuenta: 1, comanda: 1, corte: 1 },
  mensaje: '¡Gracias por tu visita!',
  folioDesde: 0,
  corteDesde: 0,
}

/** El que sigue del último que salió («MP-4180» → 4181), o de donde se adelantó. Nunca repite uno. */
export const siguienteNumero = (salieron: readonly string[], primero: number, desde: number) => salieron.reduce((n, f) => Math.max(n, Number(/\d+$/.exec(f)?.[0] ?? 0) + 1), Math.max(primero, desde))

let vivo: AjustesPapel = DE_FABRICA
export const ajustesPapel = () => vivo
export const ponerAjustesPapel = (a: AjustesPapel) => {
  vivo = a
}

const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const numero = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0)
const porPapel = <T>(f: (p: PapelId) => T) => Object.fromEntries(PAPELES_ID.map((p) => [p, f(p)])) as Record<PapelId, T>

/**
 * Lo que se guardó antes de que el papel supiera del correo: si no llevaba ninguno de los otros datos del negocio, el correo
 * tampoco va.
 */
const conElCorreo = (lista: readonly RenglonPapel[]) => (CABEZA_PROPIA.every((r) => r === 'correo' || lista.includes(r)) ? [...lista, 'correo' as const] : lista)

/** Lo guardado, revisado: lo que no sirve vuelve a lo de fábrica. */
export function leerAjustesPapel(crudo: unknown): AjustesPapel {
  const c = objeto(crudo)
  const fuera = objeto(c.fuera)
  const copias = objeto(c.copias)
  return {
    fuera: porPapel((p) => {
      const lista = fuera[p]
      if (!Array.isArray(lista)) return DE_FABRICA.fuera[p]
      const buena = lista.filter((r): r is RenglonPapel => typeof r === 'string' && Object.hasOwn(RENGLONES, r))
      return c.sabeDelCorreo !== true && PAPEL_TIENE[p].includes('correo') && !buena.includes('correo') ? conElCorreo(buena) : buena
    }),
    copias: porPapel((p) => {
      const n = copias[p]
      return typeof n === 'number' && Number.isInteger(n) ? Math.min(MAX_COPIAS, Math.max(1, n)) : 1
    }),
    mensaje: typeof c.mensaje === 'string' ? c.mensaje.slice(0, LARGO_MENSAJE) : DE_FABRICA.mensaje,
    folioDesde: numero(c.folioDesde),
    corteDesde: numero(c.corteDesde),
  }
}

/** De una cuenta ya cobrada se dice como se llamaba la mesa al cobrarla: es lo que salió en su papel. */
export const mesaDelPapel = (t: { mesa: number; lugar?: string }): string => t.lugar ?? `Mesa ${t.mesa}`
