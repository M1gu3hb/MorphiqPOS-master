import type { CocinaPorEstacion, ComandaDeEstacion, EstadoDelPlatillo, PlatilloEnEstacion } from '@morphiqpos/contracts'

import type { Comanda, Pieza } from '~/data/cocina'
import { cuentaDe, type Pedido } from '~/data/llevar'
import { aQueSeParece, DE_EJEMPLO } from '~/data/parecido'
import { deCorto, nombreLimpio } from '~/data/personal'

// LAS COMANDAS DEL MOTOR, COMO LAS CONOCE LA PANTALLA. El motor manda una por estación; la pantalla enseña una por pedido, con lo de
// todas. Aquí también se ve cómo queda algo que se acaba de tocar, antes de que el servidor conteste. Puras cuentas.

// ─── Lo que se toca ─────────────────────────────────────────────────────────

export type Hacia = 'en_preparacion' | 'listo' | 'entregado' | 'regresa' | 'enterado'
/** Un toque. Se guarda en el aparato mientras no se manda: sólo ids y la hora en que pasó, nunca un nombre. */
export type Toque = Readonly<{
  /** La clave de intento: siempre la misma, y el motor lo hace una sola vez. */
  clave: string
  /** De quién. */
  de: string
  hacia: Hacia
  platillos: readonly Readonly<{ cuentaId: string; ids: readonly string[] }>[]
  /** Cuándo pasó, en la hora del servidor. */
  hechoEn: string
  /** Lo mismo en la de este aparato: para olvidar lo muy viejo. */
  cuando: number
}>

export const RANGO: Readonly<Record<EstadoDelPlatillo, number>> = { pendiente: 0, en_preparacion: 1, listo: 2, entregado: 3, cancelado: 4 }
/** Una mesa que ya pagó no espera en el pase: lo que se termina se le lleva. */
export const metaDe = (c: ComandaDeEstacion, hacia: 'en_preparacion' | 'listo' | 'entregado') => (hacia === 'listo' && c.cobrada && c.mesa !== null ? 'entregado' : hacia)

function comoQueda(c: ComandaDeEstacion, p: PlatilloEnEstacion, hacia: Hacia): EstadoDelPlatillo | 'visto' {
  if (hacia === 'enterado') return p.estado === 'cancelado' ? 'visto' : p.estado
  if (p.estado === 'cancelado') return p.estado
  if (hacia === 'regresa') return p.estado === 'pendiente' ? p.estado : 'en_preparacion'
  const meta = metaDe(c, hacia)
  return RANGO[meta] > RANGO[p.estado] ? meta : p.estado
}

/** Las comandas con esos platillos en su nuevo estado. `visto`: lo cancelado deja de estar. */
export function conEstados(son: readonly ComandaDeEstacion[], quedan: ReadonlyMap<string, EstadoDelPlatillo | 'visto'>, en: string): readonly ComandaDeEstacion[] {
  return son.flatMap((c) => {
    if (!c.platillos.some((p) => quedan.has(p.id))) return [c]
    const platillos = c.platillos.flatMap((p) => {
      const queda = quedan.get(p.id) ?? p.estado
      if (queda === 'visto') return []
      return [queda === p.estado ? p : { ...p, estado: queda, listoEn: RANGO[queda] < RANGO.listo ? null : (p.listoEn ?? en) }]
    })
    if (!platillos.length) return []
    const vivos = platillos.filter((p) => p.estado !== 'cancelado')
    const todosEn = (estado: EstadoDelPlatillo) => vivos.length > 0 && vivos.every((p) => RANGO[p.estado] >= RANGO[estado])
    return [
      {
        ...c,
        platillos,
        empezo: c.empezo ?? (vivos.some((p) => p.estado !== 'pendiente') ? en : null),
        salio: todosEn('listo') ? (c.salio ?? en) : null,
        servida: todosEn('entregado') ? (c.servida ?? en) : null,
      },
    ]
  })
}

/** Cómo se ven con un toque que el servidor todavía no contesta. */
export function conToque(son: readonly ComandaDeEstacion[], t: Toque): readonly ComandaDeEstacion[] {
  const suyos = new Set(t.platillos.flatMap((x) => x.ids))
  return conEstados(son, new Map(son.flatMap((c) => c.platillos.filter((p) => suyos.has(p.id)).map((p) => [p.id, comoQueda(c, p, t.hacia)] as const))), t.hechoEn)
}

/** Los que ya iban más adelante de lo que se pidió: los movió otro aparato. */
export const seAdelantaron = (son: readonly ComandaDeEstacion[], t: Toque, movidos: readonly { id: string; estado: EstadoDelPlatillo }[]) => {
  const { hacia } = t
  if (hacia === 'regresa' || hacia === 'enterado') return []
  return movidos.filter((m) => {
    const c = son.find((x) => x.platillos.some((p) => p.id === m.id))
    return m.estado !== 'cancelado' && RANGO[m.estado] > RANGO[c ? metaDe(c, hacia) : hacia]
  })
}

// ─── Lo que se ve ───────────────────────────────────────────────────────────

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** Lo que cocina tiene que leer, en el mismo orden que en la carta de ejemplo. */
function detalleDe(p: PlatilloEnEstacion): string {
  const alergia = p.alergia && (/alergi/i.test(p.alergia) ? p.alergia : `Alergia: ${p.alergia}`)
  return mayuscula(
    [
      p.paraLlevar && 'para llevar',
      p.medida?.nombre.toLowerCase(),
      p.peso && `${p.peso.cuanto} ${p.peso.unidad}`,
      ...p.opciones.flatMap((g) => g.opciones.map((o) => o.nombre.toLowerCase())),
      p.nota && `«${p.nota}»`,
      alergia,
    ]
      .filter(Boolean)
      .join(' · '),
  )
}

const hecho = (p: PlatilloEnEstacion) => p.estado === 'listo' || p.estado === 'entregado'
const piezaDe = (p: PlatilloEnEstacion, estacion: string, linea?: string): Pieza => ({
  id: p.id,
  ...(linea && { linea }),
  platillo: '',
  nombre: p.nombre,
  detalle: detalleDe(p),
  estacion,
  igualA: p.igualA,
  tarda: p.tardaMinutos,
  empezada: p.estado !== 'pendiente',
  ...(p.estado === 'cancelado' ? { cantidad: 0, canceladas: p.cantidad, hecha: false, ...(p.cancelado?.quien && { quito: deCorto(nombreLimpio(p.cancelado.quien)).corto }) } : { cantidad: p.cantidad, hecha: hecho(p) }),
})

const enMinutos = (hora: string) => {
  const [h, m] = hora.split(':').map(Number)
  return h! * 60 + m!
}
const bolsaDe = (c: ComandaDeEstacion, platillos: readonly PlatilloEnEstacion[]): Pedido | undefined =>
  c.paraLlevar
    ? {
        id: c.cuentaId,
        numero: c.paraLlevar.numero,
        nombre: c.paraLlevar.nombre ?? '',
        para: c.paraLlevar.prometida ? enMinutos(c.paraLlevar.prometida.hora) : Number.NaN,
        lineas: platillos.filter((p) => p.estado !== 'cancelado').map((p) => ({ platillo: DE_EJEMPLO[aQueSeParece(p.nombre)], cantidad: p.cantidad, lista: hecho(p) })),
      }
    : undefined

/** Con qué nombre conoce el motor lo que una cuenta mandó en una ronda. */
export const pedidoDe = (cuentaId: string, ronda: number) => `${cuentaId}:${ronda}`

/** Lo que este aparato ya sabía de un pedido, porque de aquí salió o porque se está viendo su cuenta. */
export type Conocida = Readonly<{
  /** Con el que se ha visto aquí desde que se tocó «Enviar»: sigue siendo la misma comanda. */
  id: string
  mesa?: number
  propia?: true
  supo?: number
  /** De qué línea de la comanda es un renglón. */
  linea?: (renglonId: string) => string
}>

export type Como = Readonly<{
  /** Lo que el reloj del servidor le lleva al de este aparato (ms). */
  desfase: number
  /** La que recibe lo que nadie más prepara. */
  general: string
  /** Quién atiende, en el orden de la pantalla. */
  meseros: readonly Readonly<{ nombre: string }>[]
  /** ¿Ya estaba al abrir? */
  deAntes: (id: string) => boolean
  /** Se acaba de terminar aquí: un momento más a la vista, por si fue sin querer. */
  retenida: (id: string) => boolean
  conocida: (pedidoId: string) => Conocida | undefined
}>

/** Una por pedido: lo de una cuenta y una ronda sale junto. */
export function comandasDe(son: readonly ComandaDeEstacion[], como: Como): Comanda[] {
  const pedidos = new Map<string, ComandaDeEstacion[]>()
  for (const c of son) pedidos.set(c.pedidoId, [...(pedidos.get(c.pedidoId) ?? []), c])
  return [...pedidos].map(([id, partes]) => unaDe(id, partes, como))
}

function unaDe(pedidoId: string, partes: readonly ComandaDeEstacion[], { desfase, general, meseros, deAntes, retenida, conocida }: Como): Comanda {
  const c = partes[0]!
  const ya = conocida(pedidoId)
  const id = ya?.id ?? pedidoId
  const platillos = partes.flatMap((x) => x.platillos)
  const vivos = platillos.filter((p) => p.estado !== 'cancelado')
  const aqui = (iso: string) => Date.parse(iso) - desfase
  const horas = (cual: 'entro' | 'empezo' | 'salio' | 'servida') => partes.flatMap((x) => x[cual] ?? []).map(aqui)
  const entro = Math.min(...horas('entro'))
  const todas = (hechas: (p: PlatilloEnEstacion) => boolean) => vivos.length > 0 && vivos.every(hechas)
  const salio = todas(hecho) && !retenida(id) ? Math.max(entro, ...horas('salio')) : undefined
  // Lo que quedó cancelado por completo no se «empieza»: sólo falta que lo vean.
  const empezo = horas('empezo')
  const vista = vivos.length && vivos.every((p) => p.estado === 'pendiente') ? undefined : empezo.length ? Math.min(...empezo) : entro
  const bolsa = bolsaDe(c, platillos)
  return {
    id,
    cuenta: c.cuentaId,
    mesa: ya?.mesa ?? c.mesa ?? (bolsa ? cuentaDe(bolsa) : 0),
    mesero: Math.max(0, meseros.findIndex((m) => m.nombre === c.atiende)),
    atiende: c.atiende ? deCorto(nombreLimpio(c.atiende)).corto : '',
    entro,
    llego: entro,
    piezas: partes.flatMap((x) => x.platillos.map((p) => piezaDe(p, x.estacion.id ?? general, p.renglonId ? ya?.linea?.(p.renglonId) : undefined))),
    vista,
    salio,
    // Cancelada por completo, en la mesa ya nadie la espera; en Cocina sigue hasta que la vean.
    servida: !vivos.length ? entro : salio !== undefined && todas((p) => p.estado === 'entregado') ? Math.max(salio, ...horas('servida')) : undefined,
    ...((c.esMia || ya?.propia) && { propia: true }),
    ...(ya?.supo !== undefined && { supo: ya.supo }),
    ...(c.cobrada && { alCobrar: true as const }),
    ...(bolsa ? { bolsa } : c.mesa === null && { lugar: 'Mostrador' }),
    ...(deAntes(pedidoId) && { deAntes: true as const }),
    ...(salio !== undefined && platillos.length > vivos.length && { porVer: true as const }),
  }
}

/** Lo del negocio que viene con las comandas: sus estaciones, sus minutos y si se ven por estación. */
export function negocioDe({ estaciones, minutos, porEstacion }: Pick<CocinaPorEstacion, 'estaciones' | 'minutos' | 'porEstacion'>) {
  const una = ({ id, nombre, color, general }: CocinaPorEstacion['estaciones'][number]) => ({ id, nombre, color, ...(general && { general: true }) })
  const enOrden = [...estaciones].sort((a, b) => a.orden - b.orden)
  return { estaciones: enOrden.filter((e) => !e.quitada).map(una), quitadas: enOrden.filter((e) => e.quitada).map(una), ambar: minutos.apurar, roja: minutos.atrasada, porEstacion }
}
