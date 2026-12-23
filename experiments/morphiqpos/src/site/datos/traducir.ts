import type { EstadoDeMesa, FormaDeMesa, MesaDelSalon, Salon, ZonaDelSalon } from '@morphiqpos/contracts'

import { deCorto, nombreLimpio } from '~/data/personal'
import type { EstadoMesa, Mesero } from '~/data/restaurante'
import { TAMANO, type Forma, type Mesa, type Zona, type Zonas } from '~/data/salon'

import { acomodar, type Pieza } from './acomodo'

// LAS MESAS DEL MOTOR, COMO LAS CONOCE LA PANTALLA. Todo lo que cambia de un lado al otro está aquí: el id por el número,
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
function estadoConTodo(m: MesaDelSalon): EstadoMesa {
  const suyo = estadoDe(m.estado)
  if (suyo === 'cuenta' && m.cuentaEnMesa) return 'cobrar'
  // Con gente sentada manda la gente. Una por limpiar se limpia antes de esperar a quien la apartó.
  if (SIN_GENTE.has(suyo) && m.fuera) return 'fuera'
  return suyo === 'libre' && m.reserva ? 'reservada' : suyo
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
    const suyo = estadoConTodo(m)
    const grupo = conQuien.get(m.id)
    const sumada = grupo !== undefined && m.unidaA !== null && m.unidaA !== m.id
    const sola = SIN_GENTE.has(suyo)
    const atiende = nombreLimpio(m.atiende ?? '')
    const quien = atiende ? meseros.findIndex((x) => !x.nadie && x.nombre === atiende) : nadie
    return {
      n: m.numero,
      zona,
      forma: formaDe(m, zona),
      sillas: Math.max(1, m.capacidad),
      ...lugares.get(m.numero)!,
      ...(grupo === undefined ? { estado: suyo } : { estado: 'unida' as const, antes: sumada ? ('libre' as const) : suyo, unidaCon: grupo }),
      mesero: quien,
      comensales: sola ? 0 : m.personas,
      minutos: sola ? 0 : minutosDesde(m.ocupadaDesde, ahora),
      consumo: sola ? 0 : finito(m.consumoCentavos) / 100,
      ...(suyo === 'reservada' && m.reserva && { reserva: { hora: m.reserva.hora, nombre: m.reserva.nombre, personas: m.reserva.personas } }),
      ...(suyo === 'fuera' && m.fuera && { motivo: m.fuera }),
      parcial: true,
    }
  })
  return { zonas: reparto.zonas, mesas: [...mesas].sort((a, b) => a.n - b.n), meseros, ids: new Map(salon.mesas.map((m) => [m.numero, m.id])) }
}
