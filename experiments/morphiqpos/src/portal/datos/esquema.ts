import { CATEGORIAS, GRUPOS, type Categoria, type GrupoId, type Opciones } from '~/data/menu'

import { esHex, type Hex } from '../colores'
import { COLORES } from './gente'
import { DE_FABRICA, type Ajustes, type DelMesero, type Dice, type Estado, type Gesto, type LineaGuardada, type PersonaGuardada, type Pide, type Propina, type Ronda } from './tipos'

// LO QUE SE ACEPTA. El teléfono es de un cliente cualquiera: nada de lo que manda se da por bueno. Cada gesto y cada cosa
// guardada pasa por aquí antes de tocar la mesa; lo que sobra se tira y lo que no se entiende no entra.

export const TOPE = {
  /** Por mesa. */
  renglones: 60,
  telefonos: 20,
  /** Por renglón. */
  cantidad: 20,
  nota: 90,
  alergia: 60,
  nombre: 40,
  comentario: 500,
  id: 64,
  /** Ninguna cifra pasa de un millón de pesos. */
  dinero: 100_000_000,
  /** Una mesa que nadie abre empieza de nuevo sin moverse este tiempo (3 h). La que está abierta no se vence. */
  caduca: 3 * 60 * 60_000,
  /** Lo que se espera, sin el punto de venta, para volver a usar una mesa que ya pagó. */
  gracia: 5 * 60_000,
  /** En una mesa sin abrir: lo que se pide y nadie confirma se borra, y quien no toca su teléfono deja de estar. */
  sinConfirmar: 15 * 60_000,
  /** Si en este tiempo nadie recibió lo que se mandó, hay que hacer una seña. */
  tarda: 15_000,
  /** Lo que se queda dicho un cambio que ya se ve (se mudaron, el mesero corrigió). */
  dicho: 2 * 60_000,
  intentos: 200,
} as const

type Suelto = Record<string, unknown>
const objeto = (x: unknown): Suelto | null => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Suelto) : null)
const entero = (x: unknown, min: number, max: number): number | null => (typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max ? x : null)
/** Un id nuestro: corto y sin nada raro. */
export const id = (x: unknown): string | null => (typeof x === 'string' && x.length <= TOPE.id && /^[\w.:-]+$/.test(x) ? x : null)
/** Un texto de una persona: en un renglón, sin caracteres que no se ven, y cortado a su tope. */
const texto = (x: unknown, tope: number): string | null => (typeof x === 'string' ? x.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ').trim().slice(0, tope).trim() : null)
const uno = <T extends string>(x: unknown, de: readonly T[]): T | null => (de.includes(x as T) ? (x as T) : null)
const lista = <T extends object | string>(x: unknown, tope: number, lee: (y: unknown) => T | null): T[] => (Array.isArray(x) ? x.slice(0, tope).flatMap((y) => lee(y) ?? []) : [])

const SECCIONES = CATEGORIAS.map((c) => c.id)
function opciones(x: unknown): Opciones | null {
  const o = objeto(x)
  if (!o) return null
  const limpias: Opciones = {}
  for (const g of Object.keys(GRUPOS) as GrupoId[]) {
    if (!Object.hasOwn(o, g)) continue
    if (!Array.isArray(o[g]) || o[g].length > 20 || !o[g].every(id)) return null
    limpias[g] = o[g] as string[]
  }
  return limpias
}
function propina(x: unknown): Propina | null | undefined {
  if (x === null) return null
  const p = objeto(x)
  if (p?.modo === 'monto') return entero(p.valor, 1, TOPE.dinero) ? { modo: 'monto', valor: p.valor as number } : undefined
  return p?.modo === 'pct' && typeof p.valor === 'number' && p.valor > 0 && p.valor <= 100 ? { modo: 'pct', valor: p.valor } : undefined
}

const PIDE: Record<Pide['que'], (g: Suelto) => Pide | null> = {
  sumar(g) {
    const [platillo, cantidad, o] = [id(g.platillo), entero(g.cantidad, 1, TOPE.cantidad), opciones(g.opciones)]
    const nota = texto(g.nota ?? '', TOPE.nota)
    return platillo && cantidad && o && nota !== null ? { que: 'sumar', platillo, cantidad, opciones: o, ...(nota && { nota }) } : null
  },
  quitar: (g) => (id(g.linea) ? { que: 'quitar', linea: g.linea as string } : null),
  aqui: () => ({ que: 'aqui' }),
  nombre(g) {
    const nombre = texto(g.nombre, TOPE.nombre)
    return nombre ? { que: 'nombre', nombre } : null
  },
  alergia(g) {
    const t = texto(g.texto, TOPE.alergia)
    return t === null ? null : { que: 'alergia', texto: t }
  },
  pedir: () => ({ que: 'pedir' }),
  llamar: (g) => (typeof g.si === 'boolean' ? { que: 'llamar', si: g.si } : null),
  cuenta(g) {
    const p = propina(g.propina ?? null)
    return p === undefined ? null : { que: 'cuenta', propina: p }
  },
  calificar(g) {
    const [nota, comentario] = [entero(g.nota, 1, 5), texto(g.comentario ?? '', TOPE.comentario)]
    return nota && comentario !== null ? { que: 'calificar', nota, comentario } : null
  },
}

export function leerGesto(x: unknown): Gesto | null {
  const g = objeto(x)
  const intento = g && id(g.intento)
  if (!intento || typeof g.que !== 'string' || !Object.hasOwn(PIDE, g.que)) return null
  const p = PIDE[g.que as Pide['que']](g)
  return p && { ...p, intento }
}

// ─── Lo guardado ────────────────────────────────────────────────────────────

/** `cuando`: lo último que pasó en su mesa, por si no dice cuándo tocó. */
function persona(x: unknown, cuando: number): PersonaGuardada | null {
  const p = objeto(x)
  const [i, nombre, cat, silla] = [id(p?.id), texto(p?.nombre, TOPE.nombre), uno(p?.cat, COLORES), entero(p?.silla, -1, 40)]
  if (!p || !i || !nombre || !cat || silla === null) return null
  const [alergia, nota, comentario] = [texto(p.alergia ?? '', TOPE.alergia), entero(p.nota, 1, 5), texto(p.comentario ?? '', TOPE.comentario)]
  return { id: i, nombre, inicial: inicialDe(nombre), cat, silla, toco: entero(p.toco, 0, Number.MAX_SAFE_INTEGER) ?? cuando, ...(alergia && { alergia }), ...(nota && { nota }), ...(comentario && { comentario }) }
}
/** «Teléfono 4» es el 4; los demás, su primera letra. */
export const inicialDe = (nombre: string) => /^Teléfono (\d+)$/.exec(nombre)?.[1] ?? [...nombre][0].toUpperCase()

function linea(x: unknown): LineaGuardada | null {
  const l = objeto(x)
  const [i, de, platillo] = [id(l?.id), id(l?.de), id(l?.platillo)]
  const [cantidad, precio, o] = [entero(l?.cantidad, 1, TOPE.cantidad), entero(l?.precio, 0, TOPE.dinero), opciones(l?.opciones)]
  if (!l || !i || !de || !platillo || !cantidad || precio === null || !o) return null
  const [nota, alergia, ronda] = [texto(l.nota ?? '', TOPE.nota), texto(l.alergia ?? '', TOPE.alergia), id(l.ronda)]
  return { id: i, de, platillo, cantidad, opciones: o, precio, ...(nota && { nota }), ...(alergia && { alergia }), ...(ronda && { ronda }) }
}
function ronda(x: unknown): Ronda | null {
  const r = objeto(x)
  const [i, a, fase] = [id(r?.id), avisado(r), uno(r?.fase, ['enviando', 'recibido', 'encurso', 'listo'] as const)]
  return r && i && a && fase ? { id: i, ...a, fase, hechas: lista(r.hechas, TOPE.renglones, id), ...(r.sinAbrir === true && { sinAbrir: true }) } : null
}
/** Cuándo se pidió, y si ya lo tiene el punto de venta. */
function avisado(x: unknown): { pidio: number; llego?: true } | null {
  const a = objeto(x)
  const pidio = entero(a?.pidio, 0, Number.MAX_SAFE_INTEGER)
  return a && pidio !== null ? { pidio, ...(a.llego === true && { llego: true }) } : null
}
function dice(x: unknown): Dice | null {
  const d = objeto(x)
  const [que, cuando] = [uno(d?.que, ['vacio', 'cambio', 'sin-confirmar', 'mudada', 'juntas', 'acabo', 'precio', 'cobrada'] as const), entero(d?.cuando, 0, Number.MAX_SAFE_INTEGER)]
  return d && que && cuando !== null ? { que, cuando, ...(Array.isArray(d.platillos) && { platillos: lista(d.platillos, TOPE.renglones, id) }) } : null
}
const delMesero = (x: unknown): DelMesero | null => {
  const m = objeto(x)
  const [nombre, cantidad, importe] = [texto(m?.nombre, 120), entero(m?.cantidad, 1, 999), entero(m?.importe, 0, TOPE.dinero)]
  return nombre && cantidad && importe !== null ? { nombre, cantidad, importe } : null
}

/** Lo que otra pestaña guardó de una mesa. `null`: no se entiende, y la mesa empieza de nuevo. */
export function leerEstado(x: unknown): Estado | null {
  const e = objeto(x)
  const m = objeto(e?.mesa)
  if (!e || e.v !== 1 || !m) return null
  const [n, nombre, sillas, mesero] = [entero(m.n, 1, 999), texto(m.nombre, 60), entero(m.sillas, 1, 40), texto(m.mesero, 60)]
  const [visita, estado, toco] = [id(e.visita), uno(e.estado, ['sin-abrir', 'abierta', 'pagada', 'cerrada'] as const), entero(e.toco, 0, Number.MAX_SAFE_INTEGER)]
  if (!n || !nombre || !sillas || mesero === null || !visita || !estado || toco === null) return null
  // Dos mesas que se juntaron pueden pasar del tope: a nadie se le quita su lugar.
  const personas = lista(e.personas, TOPE.telefonos * 3, (p) => persona(p, toco))
  const rondas = lista(e.rondas, TOPE.renglones, ronda)
  const lineas = lista(e.lineas, TOPE.renglones * 4, linea).filter((l) => personas.some((p) => p.id === l.de) && (!l.ronda || rondas.some((r) => r.id === l.ronda)))
  const c = objeto(e.cuenta)
  const p = c && propina(c.propina ?? null)
  const [cuandoCuenta, contado, sigue] = [avisado(c), dice(e.dice), id(e.sigue)]
  return {
    v: 1, mesa: { n, nombre, sillas, mesero }, visita, estado, personas, lineas, rondas,
    llama: avisado(e.llama),
    cuenta: cuandoCuenta && p !== undefined ? { propina: p, ...cuandoCuenta } : null,
    delMesero: lista(e.delMesero, 200, delMesero),
    rebaja: entero(e.rebaja, 0, TOPE.dinero) ?? 0,
    ivaAparte: entero(e.ivaAparte, 0, 10_000) ?? 0,
    pagado: entero(e.pagado, 0, TOPE.dinero) ?? 0,
    dejan: entero(e.dejan, 0, TOPE.dinero),
    ...(contado && { dice: contado }),
    ...(sigue && { sigue }),
    intentos: lista(e.intentos, TOPE.intentos, id),
    toco,
  }
}

/** Lo que el negocio prendió o apagó. Lo que no se entienda, como de fábrica. */
export function leerAjustes(x: unknown): Ajustes {
  const a = objeto(x) ?? {}
  const si = (k: 'encendido' | 'pide' | 'llamar' | 'cuenta' | 'propina') => (typeof a[k] === 'boolean' ? (a[k] as boolean) : DE_FABRICA[k])
  const pct = a.porcentajes
  return {
    encendido: si('encendido'), pide: si('pide'), llamar: si('llamar'), cuenta: si('cuenta'), propina: si('propina'),
    porcentajes: Array.isArray(pct) && pct.length === 3 && pct.every((p) => entero(p, 1, 100)) ? (pct as number[]) : DE_FABRICA.porcentajes,
    confirma: uno(a.confirma, ['mesero', 'mesa'] as const) ?? DE_FABRICA.confirma,
  }
}

/** Los colores que el negocio le puso a sus secciones. */
export const leerColores = (x: unknown): Partial<Record<Categoria, Hex>> => Object.fromEntries(Object.entries(objeto(x) ?? {}).filter(([s, h]) => uno(s, SECCIONES) && esHex(h)))
