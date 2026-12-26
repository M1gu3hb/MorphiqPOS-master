import type { AspectoDelPortal, CartaDelComensal, MesaDelComensal, PersonaDelPortal } from '@morphiqpos/contracts'

import type { Categoria, Grupo as DelMenu, Opciones } from '~/data/menu'
import { grupoDe, seccionesDe } from '~/data/secciones'

import type { Hex } from '../colores'
import type { Cambios, Guardado } from '../estilos'
import { opcionesLimpias, precioDe, resumenDe } from './carta'
import { inicialDe } from './esquema'
import { colorDe } from './gente'
import { DE_FABRICA, type Foto, type Grupo, type LineaVista, type Persona, type Pide, type Platillo, type Ronda } from './tipos'

// LO QUE MANDA EL SERVIDOR, COMO LO CONOCE EL PORTAL. Aquí nada se pide ni se guarda (eso es servidor.ts). Los precios llegan en
// centavos y así se quedan.

// ─── Las secciones: por su id allá, por su color aquí ───────────────────────

type Suyas = readonly { id: string; nombre: string }[]
export type Secciones = { categorias: readonly { id: Categoria; nombre: string }[]; aqui: ReadonlyMap<string, Categoria>; alla: ReadonlyMap<string, string> }
export function secciones(suyas: Suyas): Secciones {
  const ids = seccionesDe(suyas)
  return { categorias: suyas.map((s, i) => ({ id: ids[i], nombre: s.nombre })), aqui: new Map(suyas.map((s, i) => [s.id, ids[i]])), alla: new Map(suyas.map((s, i) => [ids[i], s.id])) }
}
const unas = (de: ReadonlyMap<string, string>, ids: readonly string[]) => ids.flatMap((id) => de.get(id) ?? [])

/** Cómo se ve, con las secciones como se conocen de este lado. La que ya no existe se cae. */
export function aspectoDeAlla({ guardado, colores }: AspectoDelPortal, s: Secciones): { guardado: Guardado; colores: Partial<Record<Categoria, Hex>> } {
  const { orden, fuera, ...demas } = guardado.cambios
  return {
    guardado: { diseno: guardado.diseno, cambios: { ...demas, ...(orden && { orden: unas(s.aqui, orden) }), ...(fuera && { fuera: unas(s.aqui, fuera) }) } as Cambios },
    colores: Object.fromEntries(Object.entries(colores).flatMap(([id, hex]) => (s.aqui.has(id) ? [[s.aqui.get(id)!, hex]] : []))),
  }
}
/** De regreso, para guardarlo. */
export function guardadoParaAlla({ diseno, cambios }: Guardado, s: Secciones): AspectoDelPortal['guardado'] {
  const { orden, fuera, ...demas } = cambios
  return { diseno, cambios: { ...demas, ...(orden && { orden: unas(s.alla, orden) }), ...(fuera && { fuera: unas(s.alla, fuera) }) } as AspectoDelPortal['guardado']['cambios'] }
}

// ─── La carta ───────────────────────────────────────────────────────────────

/** Las fotos que la página deja entrar (`vercel.json`): las de aquí mismo y las del almacén del negocio. */
const ENTRA = /^(\/(?!\/)|data:image\/|https:\/\/[\w-]+\.public\.blob\.vercel-storage\.com\/)/
/** Una foto del negocio no trae su mancha. */
const SIN_MANCHA = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

const conId = (id: string, g: DelMenu): Grupo => ({ ...g, id: id as Grupo['id'] })

export type Menu = Pick<Foto, 'carta' | 'guardado' | 'colores' | 'puede' | 'negocio'> & { categorias: Secciones['categorias']; /** Para `~/data/menu`: con esto dice cuántas se eligen. */ grupos: Readonly<Record<string, Grupo>> }
export function menuDe(c: CartaDelComensal): Menu {
  const s = secciones(c.secciones)
  const carta = c.secciones.flatMap((seccion) =>
    seccion.platillos.map((p): Platillo => ({
      id: p.id,
      nombre: p.nombre,
      categoria: s.aqui.get(seccion.id)!,
      precio: p.precio,
      nota: p.descripcion ?? '',
      ...(p.grupos.length > 0 && { grupos: p.grupos.map((g) => conId(g.id, grupoDe(g, (centavos) => centavos))) }),
      ...(p.agotado && { agotado: true }),
      ...(p.foto && ENTRA.test(p.foto) && { foto: { chica: p.foto, grande: p.foto, dia: SIN_MANCHA, noche: SIN_MANCHA } }),
    })),
  )
  return { carta, ...aspectoDeAlla(c, s), puede: c.puede, negocio: c.negocio, categorias: s.categorias, grupos: Object.fromEntries(carta.flatMap((p) => (p.grupos ?? []).map((g) => [g.id, g]))) }
}

// ─── La mesa ────────────────────────────────────────────────────────────────

export const personaDe = (p: PersonaDelPortal): Persona => ({ id: p.id, nombre: p.nombre, inicial: inicialDe(p.nombre || `Teléfono ${p.numero}`), cat: colorDe(p.numero), silla: p.silla })

const NADA: Pick<Foto, 'carta' | 'guardado' | 'colores' | 'puede' | 'negocio'> = { carta: [], guardado: { diseno: 'color', cambios: {} }, colores: {}, puede: DE_FABRICA, negocio: { nombre: '', lugar: '' } }

type De = { mesa: MesaDelComensal | null; menu: Menu | null; parada: Foto['parada']; trayendo: boolean; sinRed: boolean }
export function fotoDe({ mesa: m, menu, parada, trayendo, sinRed }: De): Foto {
  const { carta, guardado, colores, puede, negocio } = menu ?? NADA
  const listas = new Set(m?.rondas.flatMap((r) => r.hechas))
  const lineas = (m?.lineas ?? []).map((l): LineaVista => {
    const p = carta.find((x) => x.id === l.platillo)
    const opciones = l.opciones as Opciones
    return {
      id: l.id, de: l.de, platillo: l.platillo, cantidad: l.cantidad, opciones, precio: l.precio, nombre: l.nombre,
      cat: p?.categoria ?? 'entradas',
      resumen: p ? resumenDe(p, opciones, l.nota ?? undefined) : (l.nota ?? ''),
      lista: listas.has(l.id) || m!.rondas.some((r) => r.id === l.ronda && r.fase === 'listo'),
      ...(l.nota && { nota: l.nota }), ...(l.ronda && { ronda: l.ronda }), ...(l.acabo && { acabo: true }), ...(l.aparte && { aparte: true as const }), ...(l.antes !== null && { antes: l.antes }),
    }
  })
  const rondas: readonly Ronda[] = m?.rondas ?? []
  return {
    // A quien ya pagó le falta decir cómo estuvo: eso va antes que «esta mesa ya pagó».
    parada: m?.toca ? null : (parada ?? m?.parada ?? null),
    toca: m?.toca ?? null,
    trayendo, sinRed, porSalir: false,
    carta, guardado, colores, puede, negocio,
    mesa: m ? { nombre: m.mesa.nombre, sillas: m.mesa.sillas || 4, mesero: m.mesa.mesero, abierta: m.mesa.abierta } : { nombre: '', sillas: 4, mesero: '', abierta: false },
    yo: m?.yo ?? null,
    gente: (m?.gente ?? []).map(personaDe),
    miAlergia: m?.miAlergia ?? '',
    sinAlergia: m?.sinAlergia ?? false,
    lineas, rondas, ...enQueVan(rondas),
    llama: !!m?.llama,
    cuenta: m?.cuenta ? { propina: m.cuenta.propina } : null,
    visto: { llama: !!m?.llama, cuenta: !!m?.cuenta },
    // Lo que el servidor ya contestó, el punto de venta ya lo tiene: no hay nada en el aire.
    tarda: false,
    delMesero: m?.delMesero ?? [], rebaja: m?.rebaja ?? 0, ivaAparte: m?.ivaAparte ?? 0, pagado: m?.pagado ?? 0, dejan: m?.dejan ?? null, dice: m?.dice ?? null,
  }
}
function enQueVan(rondas: readonly Ronda[]): Pick<Foto, 'fase' | 'recibido'> {
  const activa = [...rondas].reverse().find((r) => r.fase !== 'listo') ?? rondas.at(-1)
  return { fase: activa?.fase ?? null, recibido: !!activa && (!!activa.llego || activa.fase !== 'enviando') }
}

// ─── Lo que todavía no sale de aquí ─────────────────────────────────────────

/** Qué renglón es, para el que se sumó sin internet y aquí todavía no tiene su id. */
export type Cual = Pick<LineaVista, 'platillo' | 'opciones' | 'nota'>
export type EnCola = { g: Pide & { intento: string }; /** Los precios que se veían al pedir. */ visto?: Readonly<Record<string, number>>; cual?: Cual; cuando: number }

const deOpciones = (o: Opciones) => JSON.stringify(Object.entries(o).filter(([, v]) => v?.length).map(([g, v]) => [g, [...v!].sort()]).sort())
export const esElMismo = (a: Cual, b: Cual) => a.platillo === b.platillo && (a.nota ?? '') === (b.nota ?? '') && deOpciones(a.opciones) === deOpciones(b.opciones)

/** La mesa como va a quedar cuando salga lo guardado. */
export const conLoGuardado = (f: Foto, cola: readonly EnCola[]): Foto => cola.reduce(conUno, f)
function conUno(f: Foto, { g, cual, cuando }: EnCola): Foto {
  const mia = (l: LineaVista) => l.de === f.yo && !l.ronda
  switch (g.que) {
    case 'sumar': {
      const p = f.carta.find((x) => x.id === g.platillo)
      if (!p || !f.yo) return f
      const opciones = opcionesLimpias(p, g.opciones)
      const igual = f.lineas.find((l) => mia(l) && esElMismo(l, { platillo: p.id, opciones, nota: g.nota }))
      if (igual) return { ...f, lineas: f.lineas.map((l) => (l === igual ? { ...l, cantidad: l.cantidad + g.cantidad } : l)) }
      return { ...f, lineas: [...f.lineas, { id: `l-${g.intento}`, de: f.yo, platillo: p.id, cantidad: g.cantidad, opciones, ...(g.nota && { nota: g.nota }), precio: precioDe(p, opciones), nombre: p.nombre, cat: p.categoria, resumen: resumenDe(p, opciones, g.nota), lista: false }] }
    }
    case 'quitar': {
      const l = f.lineas.find((x) => x.id === g.linea) ?? f.lineas.find((x) => mia(x) && cual && esElMismo(x, cual))
      if (!l) return f
      return { ...f, lineas: l.cantidad > 1 ? f.lineas.map((x) => (x === l ? { ...l, cantidad: l.cantidad - 1 } : x)) : f.lineas.filter((x) => x !== l) }
    }
    case 'nombre':
      return { ...f, gente: f.gente.map((p) => (p.id === f.yo ? { ...p, nombre: g.nombre, inicial: inicialDe(g.nombre) } : p)) }
    case 'alergia':
      return { ...f, miAlergia: g.texto }
    case 'pedir': {
      const id = `p-${g.intento}`
      const rondas: readonly Ronda[] = [...f.rondas, { id, pidio: cuando, fase: 'enviando', hechas: [] }]
      return { ...f, porSalir: true, rondas, ...enQueVan(rondas), lineas: f.lineas.map((l) => (l.ronda || l.acabo ? l : { ...l, ronda: id })) }
    }
    default:
      return f
  }
}
