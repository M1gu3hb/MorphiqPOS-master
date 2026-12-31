import type { CajasEnPantalla, EstadoDeMesa, FormaDeMesa, LlamadaDeMesa, MesaDelSalon, ReglasDeCaja, Salon, ZonaDelSalon } from '@morphiqpos/contracts'

import { COLORES_DE_CAJA, diaDe, type CajaDelNegocio, type Reglas } from '~/data/cajas'
import { CAE_MINUTOS, minutoDeLaNoche } from '~/data/horas'
import { deCorto, nombreLimpio } from '~/data/personal'
import type { EstadoMesa, Mesero } from '~/data/restaurante'
import { TAMANO, type Forma, type Mesa, type Zona, type Zonas } from '~/data/salon'

import { acomodar, type Pieza } from './acomodo'
import type { OtraCaja, Turno } from './estado'
import { huella } from './huella'

// LAS MESAS Y LAS CAJAS DEL MOTOR, COMO LAS CONOCE LA PANTALLA. Todo lo que cambia de un lado al otro está aquí: el id por el número,
// los diez estados por los once, las zonas del negocio por los tres lugares del plano, y quién atiende por su lugar en la
// lista. Lo que el motor todavía no manda no se inventa: la mesa va marcada `parcial` y la pantalla lo calla.

export type SalonEnPantalla = Readonly<{
  zonas: Zonas
  mesas: readonly Mesa[]
  meseros: readonly Mesero[]
  /** El número que ve la pantalla → el id con que se le habla al motor. */
  ids: ReadonlyMap<number, string>
}>

// ─── Estados ────────────────────────────────────────────────────────────────

const ESTADO: Readonly<Record<EstadoDeMesa, EstadoMesa>> = {
  libre: 'libre',
  esperando_orden: 'sentada',
  pedido_enviado: 'esperando',
  en_preparacion: 'esperando',
  en_espera_entrega: 'esperando',
  ocupada: 'comiendo',
  cuenta_solicitada: 'cuenta',
  limpieza: 'limpiar',
  pagada: 'limpiar',
  // Se canceló su cuenta y ya no hay nadie: alguien tiene que pasar a verla antes de volver a sentar gente.
  cancelada: 'limpiar',
}
/** Uno que esta versión no conoce no se da por libre: se enseña ocupada, que es lo que no hace daño. */
export const estadoDe = (e: EstadoDeMesa): EstadoMesa => ESTADO[e] ?? 'comiendo'
/** El estado con lo que además dice la mesa: sin gente puede estar fuera de servicio o apartada; con la cuenta pedida, tenerla ya. */
function estadoConTodo(m: MesaDelSalon, viene: unknown): EstadoMesa {
  const suyo = estadoDe(m.estado)
  if (suyo === 'cuenta' && m.cuentaEnMesa) return 'cobrar'
  // Con gente sentada manda la gente. Una por limpiar se limpia antes de esperar a quien la apartó.
  if (SIN_GENTE.has(suyo) && m.fuera) return 'fuera'
  return suyo === 'libre' && (m.reserva || viene) ? 'reservada' : suyo
}
/** La que ya está por llegar de las que entraron en línea. Las de más tarde no apartan la mesa todavía, y sin confirmar tampoco. */
function porLlegar(m: MesaDelSalon, ahora: number) {
  const reloj = new Date(ahora)
  const ya = minutoDeLaNoche(reloj.getHours() * 60 + reloj.getMinutes())
  return m.enLinea?.find((r) => r.confirmada && minutoDeLaNoche(r.hora) - ya <= CAE_MINUTOS)
}
const SIN_GENTE: ReadonlySet<EstadoMesa> = new Set<EstadoMesa>(['libre', 'reservada', 'limpiar', 'fuera'])

// ─── Forma y medidas ────────────────────────────────────────────────────────

/** Lo que mide una mesa en los puntos del motor (packages/domain/src/sala/union.ts → medidasDeMesa). */
const PUNTOS: Readonly<Record<MesaDelSalon['tamano'], Readonly<Record<FormaDeMesa, readonly [number, number]>>>> = {
  chica: { redonda: [60, 60], cuadrada: [60, 60], rectangular: [90, 55] },
  mediana: { redonda: [80, 80], cuadrada: [80, 80], rectangular: [120, 70] },
  grande: { redonda: [110, 110], cuadrada: [110, 110], rectangular: [160, 90] },
}
const formaDe = (m: MesaDelSalon, zona: Zona): Forma => (m.forma === 'rectangular' ? 'larga' : zona === 'barra' && m.capacidad === 1 ? 'banco' : m.forma === 'cuadrada' ? 'cuadrada' : 'redonda')

// ─── Zonas ──────────────────────────────────────────────────────────────────
// El plano tiene tres lugares: el grande, la columna de la derecha y la fila de abajo. Hasta tres zonas entran con su
// nombre; de la cuarta en adelante van al lugar grande, debajo de la que ya está ahí.

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const PARECE: readonly [Zona, RegExp][] = [
  ['barra', /\bbarra\b/],
  ['terraza', /terraza|patio|jardin|exterior|afuera|banqueta/],
  ['salon', /salon|comedor|interior|adentro|principal/],
]
/** El mueble de la barra sólo se dibuja si esa zona es una barra de verdad. */
export const esBarra = (nombre: string) => PARECE[0][1].test(sinAcentos(nombre))

const SIN_ZONA: ZonaDelSalon = { id: '', nombre: 'Salón' }
type Reparto = Readonly<{ zonas: Zonas; lugar: ReadonlyMap<string, Zona>; /** En qué orden van las que comparten lugar. */ turno: ReadonlyMap<string, number> }>

export function repartirZonas(salon: Salon): Reparto {
  const conocidas = new Set(salon.zonas.map((z) => z.id))
  const cuenta = new Map<string, number>()
  for (const m of salon.mesas) {
    const id = m.zonaId !== null && conocidas.has(m.zonaId) ? m.zonaId : SIN_ZONA.id
    cuenta.set(id, (cuenta.get(id) ?? 0) + 1)
  }
  const mesasEn = (z: ZonaDelSalon) => cuenta.get(z.id) ?? 0
  // Una zona sin mesas no ocupa lugar. Las mesas sin zona hacen la suya.
  const hay = [...salon.zonas, SIN_ZONA].filter(mesasEn)
  const puestas = new Map<Zona, ZonaDelSalon[]>()
  const faltan = () => hay.filter((z) => ![...puestas.values()].some((v) => v.includes(z)))
  if (hay.length > 1)
    for (const [zona, es] of PARECE) {
      const suya = faltan().find((z) => es.test(sinAcentos(z.nombre)))
      if (suya) puestas.set(zona, [suya])
    }
  // El lugar grande no se queda vacío: si ninguna se llama salón, es de la que tenga más mesas.
  if (!puestas.has('salon')) {
    const mayor = [...(faltan().length ? faltan() : hay)].sort((a, b) => mesasEn(b) - mesasEn(a))[0]
    if (mayor) {
      for (const [zona, v] of puestas) if (v.includes(mayor)) puestas.delete(zona)
      puestas.set('salon', [mayor])
    }
  }
  for (const zona of ['terraza', 'barra'] as const) {
    const otra = faltan()[0]
    if (!puestas.has(zona) && otra) puestas.set(zona, [otra])
  }
  puestas.get('salon')?.push(...faltan())

  const nombre = (v: readonly ZonaDelSalon[]) => (v.length === 1 ? v[0].nombre : v.length === 2 ? `${v[0].nombre} y ${v[1].nombre}` : `${v[0].nombre} y otras`)
  const enOrden = (['salon', 'terraza', 'barra'] as const).filter((z) => puestas.has(z))
  return {
    // Sólo las que hay: de estas llaves salen los filtros y los rótulos, y ninguna mesa queda en una que no esté.
    zonas: Object.fromEntries(enOrden.map((z) => [z, { nombre: nombre(puestas.get(z)!), mueble: z === 'barra' && esBarra(puestas.get(z)![0].nombre) }])) as unknown as Zonas,
    lugar: new Map([...puestas].flatMap(([zona, v]) => v.map((z) => [z.id, zona] as const))),
    turno: new Map([...puestas.values()].flatMap((v) => v.map((z, i) => [z.id, i] as const))),
  }
}

// ─── El plano ───────────────────────────────────────────────────────────────

const finito = (x: number) => (Number.isFinite(x) ? x : 0)

/** Cada mesa con su centro en puntos. Las zonas que comparten lugar van una debajo de otra: cada una tenía su lienzo. */
function piezas(mesas: readonly MesaDelSalon[], { lugar, turno }: Reparto): Pieza[] {
  const id = (m: MesaDelSalon) => (m.zonaId !== null && lugar.has(m.zonaId) ? m.zonaId : SIN_ZONA.id)
  const zonaDe = (m: MesaDelSalon) => lugar.get(id(m)) ?? 'salon'
  const crudas = mesas.map((m) => {
    const zona = zonaDe(m)
    const [pw, ph] = (PUNTOS[m.tamano] ?? PUNTOS.mediana)[m.forma] ?? PUNTOS.mediana.redonda
    const [w, h] = TAMANO[formaDe(m, zona)](m.capacidad)
    return { n: m.numero, zona, turno: turno.get(id(m)) ?? 0, px: finito(m.x) + pw / 2, py: finito(m.y) + ph / 2, pw, ph, w, h }
  })
  const APARTE = 90
  let baja = 0
  return [...new Set(crudas.map((c) => c.turno))]
    .sort((a, b) => a - b)
    .flatMap((t) => {
      const suyas = crudas.filter((c) => c.turno === t)
      if (t === 0) {
        baja = Math.max(0, ...suyas.filter((c) => c.zona === 'salon').map((c) => c.py + c.ph / 2)) + APARTE
        return suyas
      }
      const arriba = Math.min(...suyas.map((c) => c.py - c.ph / 2))
      const puestas = suyas.map((c) => ({ ...c, py: c.py - arriba + baja }))
      baja = Math.max(...puestas.map((c) => c.py + c.ph / 2)) + APARTE
      return puestas
    })
}

/** El acomodo cuesta más que lo demás y casi nunca cambia: se guarda el último. */
let ultimo: { clave: string; lugares: ReturnType<typeof acomodar> } | null = null
function lugaresDe(lista: readonly Pieza[]) {
  const clave = JSON.stringify(lista)
  if (ultimo?.clave !== clave) ultimo = { clave, lugares: acomodar(lista) }
  return ultimo.lugares
}

// ─── Quién atiende ──────────────────────────────────────────────────────────

const mesero = (nombre: string): Mesero => ({ nombre, ...deCorto(nombre), propina: 0, mesas: 0, venta: 0 })
const NADIE: Mesero = { nombre: 'Nadie todavía', corto: 'Nadie', iniciales: '—', propina: 0, mesas: 0, venta: 0, nadie: true }

/**
 * La lista de quien atiende: quien entró, primero, y luego los que traen mesas. Las mesas los señalan por su lugar, así que
 * sólo crece: nadie cambia de lugar mientras dure la sesión.
 */
function meserosDe(salon: Salon, yo: string, antes: readonly Mesero[]): readonly Mesero[] {
  const base = antes[0]?.nombre === yo ? antes : [mesero(yo), NADIE]
  const nuevos = [...new Set(salon.mesas.map((m) => nombreLimpio(m.atiende ?? '')))].filter((n) => n && !base.some((b) => !b.nadie && b.nombre === n))
  return nuevos.length ? [...base, ...nuevos.map(mesero)] : base
}

// ─── Todo junto ─────────────────────────────────────────────────────────────

/** Los minutos entre dos instantes, los dos del reloj del servidor. */
const minutosDesde = (iso: string | null, ahora: number) => (iso === null || Number.isNaN(Date.parse(iso)) ? 0 : Math.max(0, Math.floor((ahora - Date.parse(iso)) / 60_000)))

export function traducirSalon(salon: Salon, { ahora, yo, meseros: antes = [] }: { ahora: number; yo: string; meseros?: readonly Mesero[] }): SalonEnPantalla {
  const reparto = repartirZonas(salon)
  const lista = piezas(salon.mesas, reparto)
  const lugares = salon.mesas.length ? lugaresDe(lista) : new Map<number, never>()
  const zonaDe = new Map(lista.map((p) => [p.n, p.zona]))
  const meseros = meserosDe(salon, yo, antes)
  const nadie = meseros.findIndex((m) => m.nadie)
  const numero = new Map(salon.mesas.map((m) => [m.id, m.numero]))
  // El grupo: la principal lleva la cuenta y las demás la señalan. Si la principal ya no está, la mesa va suelta.
  const conQuien = new Map<string, number>()
  for (const m of salon.mesas) {
    const principal = m.unidaA === null || m.unidaA === m.id ? undefined : numero.get(m.unidaA)
    if (principal === undefined) continue
    conQuien.set(m.id, principal)
    if (!conQuien.has(m.unidaA!)) conQuien.set(m.unidaA!, m.numero)
  }

  const mesas = salon.mesas.map((m): Mesa => {
    const zona = zonaDe.get(m.numero)!
    const viene = porLlegar(m, ahora)
    const suyo = estadoConTodo(m, viene)
    const grupo = conQuien.get(m.id)
    const sumada = grupo !== undefined && m.unidaA !== null && m.unidaA !== m.id
    const sola = SIN_GENTE.has(suyo)
    const atiende = nombreLimpio(m.atiende ?? '')
    const quien = atiende ? meseros.findIndex((x) => !x.nadie && x.nombre === atiende) : nadie
    const como: Pick<Mesa, 'estado' | 'antes' | 'unidaCon' | 'grupo'> = grupo === undefined ? { estado: suyo } : { estado: 'unida' as const, antes: sumada ? ('libre' as const) : suyo, unidaCon: grupo, ...grupoCon(salon, m) }
    return {
      n: m.numero,
      ...(m.cuentaId !== null && { cuenta: m.cuentaId }),
      zona,
      forma: formaDe(m, zona),
      sillas: Math.max(1, m.capacidad),
      ...lugares.get(m.numero)!,
      ...como,
      ...(m.llamada && suyo !== 'fuera' && { estado: 'llamando' as const, antes: como.antes ?? suyo, llamada: { motivo: 'mesero' as const, hace: minutosDesde(m.llamada.desde, ahora), ...senaDelPedido(m.llamada) } }),
      mesero: quien,
      comensales: sola ? 0 : m.personas,
      minutos: sola ? 0 : minutosDesde(m.ocupadaDesde, ahora),
      consumo: sola ? 0 : enPesos(m.consumoCentavos),
      ...(suyo === 'reservada' && m.reserva
        ? { reserva: { hora: m.reserva.hora, nombre: m.reserva.nombre, personas: m.reserva.personas } }
        : // Con gente también se dice: pueden ser ellos.
          viene && (suyo === 'reservada' || !sola) && { reserva: { hora: viene.hora, nombre: viene.nombre, personas: viene.personas, enLinea: viene.id } }),
      ...(suyo === 'fuera' && m.fuera && { motivo: m.fuera }),
      parcial: true,
    }
  })
  return { zonas: reparto.zonas, mesas: [...mesas].sort((a, b) => a.n - b.n), meseros, ids: new Map(salon.mesas.map((m) => [m.numero, m.id])) }
}

// ─── Mesas (entrega 2) ──────────────────────────────────────────────────────

/** Lo que pidieron y nadie ha mandado, en una seña: con ella la pantalla se entera de que cambió, sin cargar con el pedido. */
const senaDelPedido = ({ motivo, hasta, sinAbrir, renglones, comensales }: LlamadaDeMesa) =>
  motivo === 'pedido' && { pide: huella(JSON.stringify([hasta, sinAbrir, renglones, comensales])) }

/** Con tres o más unidas hace falta la lista, primero la que lleva la cuenta: cada una sólo señala a otra (data/grupos.ts). */
function grupoCon(salon: Salon, m: MesaDelSalon): Pick<Mesa, 'grupo'> {
  const principal = m.unidaA ?? m.id
  const sumadas = salon.mesas.filter((x) => x.unidaA === principal && x.id !== principal).map((x) => x.numero)
  const manda = salon.mesas.find((x) => x.id === principal)
  return manda && sumadas.length > 1 ? { grupo: [manda.numero, ...sumadas] } : {}
}

/** Quienes atienden el piso, traigan o no mesas: se les puede pasar una. La lista sólo crece, así nadie cambia de lugar. */
export function conEquipo(antes: readonly Mesero[], nombres: readonly string[]): readonly Mesero[] {
  const nuevos = [...new Set(nombres.map(nombreLimpio))].filter((n) => n && !antes.some((b) => !b.nadie && b.nombre === n))
  return nuevos.length ? [...antes, ...nuevos.map(mesero)] : antes
}

// ─── Dinero ─────────────────────────────────────────────────────────────────
// El motor habla en centavos enteros y la pantalla en pesos. Se cambia aquí y en ningún otro lado.

export const enPesos = (centavos: number) => finito(centavos) / 100
/** Redondea: 1500.1 × 100 no da exacto. */
export const enCentavos = (pesos: number) => Math.round(finito(pesos) * 100)

// ─── Las cajas ──────────────────────────────────────────────────────────────

export type CajasTraducidas = Readonly<{
  /** Las del negocio, en su orden, con lo que abre cada una. */
  cajas: readonly CajaDelNegocio[]
  /** Con cuánto abren las que no tienen lo suyo. 0: nadie lo ha fijado. */
  montoCentavos: number
  /** Cómo está cada una, por su id de pantalla. */
  estan: ReadonlyMap<string, OtraCaja>
  /** La de este aparato: la que cobra, la que se escogió para abrir, o la que se quedó de otro día. */
  aqui: string | null
  /** El id que ve la pantalla → el lugar con que se le habla al motor. */
  lugares: ReadonlyMap<string, number>
}>

/** El mismo mientras exista, abierta o cerrada: por eso sale de su lugar y no del turno. Las muy viejas no tienen. */
export const idDeCaja = (lugar: number | null, id: string) => (lugar === null ? id : `caja-${lugar}`)
const dosCifras = (n: number) => String(n).padStart(2, '0')
/** «13:05», con el reloj de este aparato, como las demás horas. */
const horaDe = (d: Date) => `${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}`

/** Con «nunca» no hay cantidad que pida PIN: más de lo que cabe en un cajón. En la pantalla no se escoge. */
const NUNCA = 999_999_99
export const traducirReglas = ({ retiroCentavos, ...r }: ReglasDeCaja): Reglas => ({ ...r, retiroCentavos: retiroCentavos ?? NUNCA })
/** El que le pusieron o, sin él, el que le toca por su lugar. */
export const colorDeCaja = (suyo: string | null, lugar: number | null) => suyo ?? COLORES_DE_CAJA[((lugar ?? 1) - 1) % COLORES_DE_CAJA.length]

export function traducirCajas({ abiertas, libres, orden, fondoFijoCentavos }: CajasEnPantalla, { escogida }: { escogida: string | null }): CajasTraducidas {
  /** El que les puso el negocio. Una sin lugar, de las muy viejas, o ya quitada, al final. */
  const vaEn = (lugar: number | null) => (lugar === null ? 200 : orden.includes(lugar) ? orden.indexOf(lugar) : 100 + lugar)
  const todas = [
    ...abiertas.map((a) => {
      const abrio = new Date(a.abiertaEn)
      const turno: Turno = {
        abrio: horaDe(abrio),
        quien: nombreLimpio(a.abrio ?? '') || 'Alguien',
        fondo: enPesos(a.fondoCentavos ?? 0),
        ...(a.fondoCentavos === null && { sinFondo: true as const }),
        folio: a.id,
        ...(a.esDeOtroDia && { dia: diaDe(abrio) }),
      }
      const esta: OtraCaja = { turno, turnoPrevio: null, fondoDejado: null, movimientos: [], ...(!a.esTuya && { donde: a.aparato }) }
      return { lugar: a.lugar, caja: { id: idDeCaja(a.lugar, a.id), nombre: a.nombre, color: colorDeCaja(a.color, a.lugar) } as CajaDelNegocio, esta, libre: false }
    }),
    ...libres.map((l) => {
      const esta: OtraCaja = { turno: null, turnoPrevio: null, fondoDejado: l.dejadoCentavos === null ? null : enPesos(l.dejadoCentavos), movimientos: [], ...(l.delEquipoCentavos ? { delEquipo: enPesos(l.delEquipoCentavos) } : {}) }
      const caja: CajaDelNegocio = { id: idDeCaja(l.lugar, ''), nombre: l.nombre, color: colorDeCaja(l.color, l.lugar), ...(l.abreConCentavos ? { montoCentavos: l.abreConCentavos } : {}) }
      return { lugar: l.lugar, caja, esta, libre: true }
    }),
  ].sort((a, b) => vaEn(a.lugar) - vaEn(b.lugar))

  const mias = todas.filter((t) => t.esta.turno && !t.esta.donde)
  const deHoy = mias.find((t) => !t.esta.turno?.dia)
  const tocada = todas.find((t) => t.caja.id === escogida && !t.esta.donde)
  // Con una abierta hoy, una libre no la quita de debajo de la pantalla: se cobra en una a la vez.
  const aqui = (tocada && !(tocada.libre && deHoy) ? tocada : (deHoy ?? mias[0]))?.caja.id ?? null
  return {
    cajas: todas.map((t) => t.caja),
    montoCentavos: fondoFijoCentavos ?? 0,
    estan: new Map(todas.map((t) => [t.caja.id, t.esta])),
    aqui,
    lugares: new Map(todas.flatMap((t) => (t.libre && t.lugar !== null ? [[t.caja.id, t.lugar] as const] : []))),
  }
}
