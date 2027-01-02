import { TOPE_DESCUENTO, type Metodo } from './caja'
import { bolsaDe, esDeLlevar } from './llevar'
import { enDinero } from './restaurante'
import { minutoDe, type RenglonDeVenta, type Venta } from './tickets'

// Lo que pasó en el día, quién lo hizo y a qué hora. Cada hecho trae de qué es (su hilo): los de una mesa se leen juntos,
// desde que se abrió hasta que se cobró. Con el motor llegan ya escritos (firma P16); aquí salen de las ventas de ejemplo.

export type Clase = 'venta' | 'cancelado' | 'caja' | 'equipo'
export type Suceso = {
  id: string
  dia: 'hoy' | 'ayer'
  /** Minutos desde la medianoche con la que empezó el día: para ordenar y para saber cuánto pasó entre uno y otro. */
  minuto: number
  clase: Clase
  quien?: string
  /** Empieza con el verbo: «cobró la mesa 16». Nunca lleva un PIN ni un código leído. */
  dice: string
  detalle?: string
  /** Con signo: lo que salió va en negativo. */
  pesos?: number
  hilo: string
  /** Con el motor, todo de lo que es: el cobro es de su mesa y también de la caja. */
  hilos?: readonly string[]
  /** Cómo se llama su hilo: «Mesa 16». */
  de: string
  /** Su ticket en Ventas. */
  venta?: string
  autorizo?: string
  /** Por qué vale la pena verlo. Es una regla fija, no una calificación de nadie. */
  ojo?: string
}

/** Son de lo mismo: se leen juntos. */
export const esDeLoMismo = (x: Suceso, elegido: Suceso) => x.hilo === elegido.hilo || x.hilos?.includes(elegido.hilo) === true

const dos = (n: number) => String(n).padStart(2, '0')
/** La hora del reloj, sin minutos. */
export const enPunto = (minuto: number) => Math.floor(minuto / 60) % 24
export const horaDe = (minuto: number) => `${dos(enPunto(minuto))}:${dos(minuto % 60)}`
const ABRE = 9 * 60
const FORMA: Record<Metodo, string> = { efectivo: 'en efectivo', tarjeta: 'con tarjeta', transferencia: 'por transferencia' }
const lista = (rs: readonly { cant: number; nombre: string }[]) => rs.map((r) => (r.cant > 1 ? `${r.cant} ${r.nombre}` : r.nombre)).join(', ')

/** «Arrachera (con queso asado · «Sin sal»)»: como la leyó cocina. */
function conLoSuyo(r: RenglonDeVenta) {
  const lleva = [...(r.extras ?? []).map((x) => x.nombre.toLowerCase()), ...(r.cocina ? [r.cocina] : [])].join(' · ')
  return lleva ? { ...r, nombre: `${r.nombre} (${lleva})` } : r
}

/** Lo que dejó una venta: se abrió, se mandó, se le descontó, se cobró, y si algo se canceló o se devolvió. */
export function deUnaVenta(v: Venta, gerencia: string): Suceso[] {
  if (v.estado === 'abierta' || !v.hora) return []
  const fin = minutoDe(v.hora)
  const numero = Number(v.folio.replace(/\D/g, '')) || fin
  const de = v.lugar ?? `Mesa ${v.mesa}`
  const bolsa = esDeLlevar(v.mesa)
  const mesa = bolsa ? `la bolsa ${bolsaDe(v.mesa)}` : (v.lugar ?? `la mesa ${v.mesa}`)
  const base = { dia: v.dia, hilo: `venta-${v.id}`, de, venta: v.id }
  const abrio = Math.max(Math.min(ABRE, fin), fin - 34 - (numero % 5) * 9)
  // El cobro en ceros que cierra una cuenta cubierta por su anticipo no es dinero que entró.
  const pagos = v.pagos.filter((p) => p.total + p.propina > 0)
  const conAnticipo = !!v.anticipo && !pagos.length
  const total = v.pagos.reduce((t, p) => t + p.total + p.propina, 0)
  const propina = v.pagos.reduce((t, p) => t + p.propina, 0)
  const bruto = v.renglones.reduce((t, r) => t + r.total, 0)
  const pct = v.descuento ? (v.descuento.monto / bruto) * 100 : 0
  const pasa: ((Omit<Suceso, 'id' | keyof typeof base> & Partial<Pick<Suceso, 'dia'>>) | false | undefined)[] = [
    !bolsa && { minuto: abrio, clase: 'venta', quien: v.mesero, dice: `abrió ${mesa}` },
    !bolsa && { minuto: Math.min(fin, abrio + 5), clase: 'venta', quien: v.mesero, dice: 'mandó a cocina', detalle: lista(v.renglones.map(conLoSuyo)) },
    v.descuento && { minuto: fin, clase: 'venta', quien: v.cobro, dice: `le descontó a ${mesa}`, detalle: v.descuento.nombre, pesos: -v.descuento.monto, ...(pct > TOPE_DESCUENTO && { autorizo: gerencia, ojo: 'Descuento arriba del tope' }) },
    v.estado === 'cancelada'
      ? { minuto: fin, clase: 'cancelado', quien: v.mesero, dice: `canceló la cuenta de ${mesa}`, detalle: v.motivo, pesos: -bruto, autorizo: gerencia, ojo: 'Ya se había mandado a cocina' }
      : { minuto: fin, clase: 'venta', quien: v.cobro, dice: conAnticipo ? `cerró ${mesa} con su anticipo` : `cobró ${mesa} ${pagos.length > 1 ? 'en partes' : FORMA[pagos[0]?.metodo ?? 'efectivo']}`, detalle: [v.folio, v.anticipo && `${enDinero(v.anticipo)} de su anticipo`, propina > 0 && `${enDinero(propina)} de propina`].filter(Boolean).join(' · '), ...(!conAnticipo && { pesos: total }) },
    // Lo que se devuelve otro día es de ese día.
    ...v.devoluciones.map((d) => ({ ...(d.dia && d.dia !== v.dia ? { dia: d.dia, minuto: minutoDe(d.hora) } : { minuto: Math.max(fin, minutoDe(d.hora)) }), clase: 'cancelado' as const, quien: d.quien, dice: `devolvió ${lista(v.renglones.filter((r) => d.piezas[r.id]).map((r) => ({ ...r, cant: d.piezas[r.id]! }))) || 'la propina'}`, detalle: d.dia && d.dia !== v.dia ? `${d.motivo} · se cobró ayer` : d.motivo, pesos: -(d.consumo + d.propina), autorizo: d.autorizo })),
  ]
  return pasa.flatMap((x, i) => (x ? [{ ...base, ...x, id: `${v.id}-${i}` }] : []))
}

/** Lo más nuevo arriba. En el mismo minuto, lo que pasó después va primero. */
export const enOrden = (xs: readonly Suceso[]) => xs.map((x, i) => [x, i] as const).sort(([a, i], [b, j]) => b.minuto - a.minuto || j - i).map(([x]) => x)

const llano = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
/** Todas las palabras, en cualquier orden: «itzel mesa 7», «pulpo», «retiro». Un número suelto es una mesa o el folio. */
export function buscarSucesos(xs: readonly Suceso[], texto: string) {
  const palabras = llano(texto).split(/\s+/).filter(Boolean)
  if (!palabras.length) return [...xs]
  return xs.filter((x) => {
    const dentro = llano([x.quien, x.dice, x.detalle, x.de, x.autorizo, x.pesos !== undefined && Math.abs(x.pesos)].filter(Boolean).join(' ')).split(/[\s,·«»()$]+/)
    return palabras.every((p) => (/^\d{1,2}$/.test(p) ? dentro.includes(p) : dentro.some((d) => d.startsWith(p.replace(/[$,]/g, '')) || (p.length > 3 && d.endsWith(p)))))
  })
}

/** Cuántos hubo en cada cuarto de hora, de la primera hora a la última. */
export function porCuarto(xs: readonly Suceso[]) {
  if (!xs.length) return []
  const de = Math.floor(Math.min(...xs.map((x) => x.minuto)) / 60) * 4
  const a = (Math.floor(Math.max(...xs.map((x) => x.minuto)) / 60) + 1) * 4
  return Array.from({ length: a - de }, (_, i) => {
    const suyos = xs.filter((x) => Math.floor(x.minuto / 15) === de + i)
    return { minuto: (de + i) * 15, cuantos: suyos.length, ojos: suyos.filter((x) => x.ojo).length }
  })
}

/** Cuánto pasó entre uno y otro, como se dice: «12 min», «1 h 4 min». */
export const cuantoPaso = (minutos: number) => (minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${minutos % 60} min` : ''}`)

/** La hoja de cálculo de lo que se está viendo. Una celda que empieza como fórmula se manda como texto. */
export function enTabla(xs: readonly Suceso[], fecha: string) {
  const celda = (v: string | number | undefined) => {
    if (typeof v === 'number') return String(v)
    const t = v ?? ''
    return `"${(/^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replaceAll('"', '""')}"`
  }
  const filas = xs.map((x) => [fecha, horaDe(x.minuto), x.quien, x.dice, x.detalle, x.pesos, x.autorizo, x.de, x.ojo])
  return `\ufeff${[['Día', 'Hora', 'Quién', 'Qué hizo', 'Detalle', 'Pesos', 'Autorizó', 'De', 'Para mirar'], ...filas].map((f) => f.map(celda).join(',')).join('\r\n')}`
}
