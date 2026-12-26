import type { MesaPorGuardar, PisoDelSalon, ZonaPorGuardar } from '@morphiqpos/contracts'

import { acomodar, alJalar, anadir, apartar, filasDe, girar, jalar, ladosDe, laMasUsada, medidaDe, moverSilla, nuevaMesa, ORILLA, PASILLO, PASO, sinPasillo, soltar, type Guias, type Lados, type Mesa, type Region } from './acomodo'
import { grupoDe } from './grupos'
import { MESEROS } from './restaurante'
import { SALON_INICIAL, type Forma, type Zonas } from './salon'

// EL MAPA DE MESAS (P06, aprobada el 22-12-2026): los pisos, sus secciones y sus mesas, y lo que se les puede hacer. Puras
// cuentas: cada acción recibe el salón y contesta cómo queda, o por qué no se puede. Dónde cae cada mesa lo decide
// data/acomodo.ts; guardarlo, ponerlo en la sesión y deshacer, site/mapa.ts.

/** Una pestaña: un piso, o una sección que se sacó aparte. `alto`: el plano crece hacia abajo cuando ya no cabe otra fila. */
export type Pestana = { id: string; nombre: string; alto: number }
/** `apagada`: cerrada, sus mesas no salen en Mesas. `fondo`: el alto del lugar de la barra, si lleva más de una fila. */
export type Seccion = { id: string; nombre: string; pestana: string; barra?: boolean; apagada?: boolean; fondo?: number }
/** Lo que se edita: cada mesa con lo que pasa en ella ahora. */
export type Salon = { pestanas: readonly Pestana[]; secciones: readonly Seccion[]; mesas: readonly Mesa[] }

/** Lo de una mesa que es del mapa y no de su cuenta. `mesero`: a quién le toca. */
export type MesaDelMapa = Readonly<Pick<Mesa, 'n' | 'nombre' | 'zona' | 'forma' | 'sillas' | 'x' | 'y' | 'w' | 'h' | 'lados' | 'mesero'> & { id: string }>
/** Lo que se guarda: sin estados, cuentas ni comandas. */
export type Mapa = Readonly<{ pestanas: readonly Pestana[]; secciones: readonly Seccion[]; mesas: readonly MesaDelMapa[] }>

export type No = { ok: false; porque: string; /** La que estorba. */ mesa?: number }
export type Cambio = No | { ok: true; salon: Salon; n?: number; pestana?: string; seccion?: string; /** Las mesas a las que se les cambió quién atiende. */ atiende?: readonly number[] }
/** Una mesa que ya está (su número) o una forma de la charola. */
export type EnMano = number | { forma: Forma; sillas: number }

const no = (porque: string, mesa?: number): No => ({ ok: false, porque, ...(mesa !== undefined && { mesa }) })

export const ALTO = 62
export const BARRA = 9
const BAJO_LA_BARRA = 3
/** Lo menos que mide de alto una sección: que quepa su primera mesa. */
export const ALTO_MINIMO = 16
export const MAX_LETRAS = 24
const MAX_NUMERO = 9999
export const MAX_SILLAS = 12
/** Fuera del plano: si una mesa sigue aquí después de soltarla, no hubo hueco. */
const LEJOS = -1000

const abajo = (m: Mesa) => m.y + m.h / 2
const parada = (m: Pick<Mesa, 'forma' | 'w' | 'h'>) => m.forma === 'larga' && m.h > m.w
/** Si esa mesa cabe en ese lugar, aunque estuviera sola. */
const esMenor = (m: Pick<Mesa, 'w' | 'h'>, r: Region) => m.w + ORILLA * 2 <= r.x1 - r.x0 && m.h + ORILLA * 2 <= r.y1 - r.y0
export const dentro = (m: Mesa, r: Region) => m.x - m.w / 2 >= r.x0 && m.x + m.w / 2 <= r.x1 && m.y - m.h / 2 >= r.y0 && abajo(m) <= r.y1
const mismoNombre = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0

// ─── El lugar de cada sección ───────────────────────────────────────────────

/**
 * El lugar de cada sección en su pestaña. Una sola ocupa todo; con más, la primera va a la izquierda y las otras a la
 * derecha, y la barra abajo. Con Salón, Terraza y Barra da justo el plano de siempre.
 */
export function lugares(secciones: readonly Seccion[], alto: number): Record<string, Region> {
  const barra = secciones.find((s) => s.barra)
  const [primera, ...resto] = secciones.filter((s) => !s.barra)
  const deBarra = (barra?.fondo ?? BARRA) + BAJO_LA_BARRA
  const piso = barra ? alto - deBarra : alto
  const cada = Math.floor(piso / Math.max(1, resto.length) / PASO) * PASO
  return Object.fromEntries([
    ...(primera ? [[primera.id, { x0: 1, y0: 1, x1: resto.length || barra ? 60 : 99, y1: alto }]] : []),
    ...resto.map((s, i) => [s.id, { x0: 62, y0: i ? i * cada + 4 : 1, x1: 100, y1: (i + 1) * cada }]),
    ...(barra ? [[barra.id, { x0: 64, y0: alto - deBarra, x1: 100, y1: alto - BAJO_LA_BARRA }]] : []),
  ])
}

export const deLaPestana = (s: Salon, id: string) => {
  const secciones = s.secciones.filter((x) => x.pestana === id)
  const alto = s.pestanas.find((p) => p.id === id)?.alto ?? ALTO
  return { secciones, alto, mesas: s.mesas.filter((m) => secciones.some((x) => x.id === m.zona)), lugar: lugares(secciones, alto) }
}

const seccionDe = (s: Pick<Salon, 'secciones'>, id: string) => s.secciones.find((x) => x.id === id)
const lugarDe = (s: Salon, id: string): Region | undefined => {
  const sec = seccionDe(s, id)
  return sec && deLaPestana(s, sec.pestana).lugar[id]
}

/** Cambia el alto de una pestaña (y el de su barra): cada sección lleva sus mesas a donde quedó. */
function estirar(s: Salon, pestana: string, alto: number, fondo?: number): Salon {
  const de = deLaPestana(s, pestana).lugar
  const secciones = fondo === undefined ? s.secciones : s.secciones.map((x) => (x.pestana === pestana && x.barra ? { ...x, fondo: fondo > BARRA ? fondo : undefined } : x))
  const a = lugares(secciones.filter((x) => x.pestana === pestana), alto)
  const baja = (z: string) => (a[z] && de[z] ? a[z].y0 - de[z].y0 : 0)
  return { pestanas: s.pestanas.map((p) => (p.id === pestana ? { ...p, alto } : p)), secciones, mesas: s.mesas.map((m) => (baja(m.zona) ? { ...m, y: m.y + baja(m.zona) } : m)) }
}

/** A una sección le falta lugar hacia abajo: el plano crece y lo que estaba debajo baja con él. */
function crecer(s: Salon, seccion: string, falta: number): Salon {
  const sec = seccionDe(s, seccion)
  if (!sec || falta <= 0) return s
  const mas = Math.ceil(falta / PASO) * PASO
  const { secciones, alto } = deLaPestana(s, sec.pestana)
  if (sec.barra) return estirar(s, sec.pestana, alto + mas, (sec.fondo ?? BARRA) + mas)
  const [primera, ...resto] = secciones.filter((x) => !x.barra)
  return estirar(s, sec.pestana, alto + mas * (primera.id === seccion ? 1 : resto.length))
}

/** El plano toma el alto más chico, entre `desde` y `hasta`, en que caben las mesas de cada sección. `fondo`: el de su barra. */
function alAlto(s: Salon, pestana: string, desde: number, hasta = Infinity, fondo?: number): Salon {
  const { secciones, mesas, lugar } = deLaPestana(s, pestana)
  const conFondo = secciones.map((x) => (x.barra && fondo !== undefined ? { ...x, fondo } : x))
  const pide = new Map(secciones.map((x) => [x.id, Math.max(ALTO_MINIMO, ...mesas.filter((m) => m.zona === x.id).map((m) => abajo(m) + ORILLA - lugar[x.id].y0))]))
  const caben = (alto: number) => Object.entries(lugares(conFondo, alto)).every(([id, r]) => (seccionDe(s, id)!.barra ? r.y0 >= 1 : pide.get(id)! <= r.y1 - r.y0))
  let alto = desde
  while (alto < hasta && !caben(alto)) alto += PASO
  return estirar(s, pestana, alto, fondo)
}

/** El plano que había crecido vuelve a lo que ocupan sus mesas. Nunca baja de lo que mide siempre. */
function encoger(s: Salon, pestana: string): Salon {
  const { secciones, alto, mesas, lugar } = deLaPestana(s, pestana)
  const barra = secciones.find((x) => x.barra)
  if (alto <= ALTO && !barra?.fondo) return s
  const fondo = barra && Math.max(BARRA, ...mesas.filter((m) => m.zona === barra.id).map((m) => abajo(m) + ORILLA - lugar[barra.id].y0))
  return alAlto(s, pestana, ALTO, alto, fondo && Math.min(fondo, barra?.fondo ?? BARRA))
}

// ─── Caer ───────────────────────────────────────────────────────────────────

/** Al recorrer una fila de altos distintos, `anadir` puede sacar o encimar una: entonces nadie se mueve y la nueva va abajo. */
function caerSinEncimar(otras: readonly Mesa[], m: Mesa, zona: string, r: Region): { mesas: Mesa[]; crece: number } {
  const suyas = otras.filter((x) => x.zona === zona)
  const hecho = anadir(otras, zona, m.n, r, { forma: m.forma, sillas: m.sillas })
  const juntas = new Set(sinPasillo(suyas))
  const movidas = hecho.mesas.filter((x) => x.zona === zona && !suyas.includes(x))
  if (movidas.every((x) => dentro(x, { ...r, y1: Infinity })) && sinPasillo(hecho.mesas.filter((x) => x.zona === zona)).every((p) => juntas.has(p))) return hecho
  const nueva = nuevaMesa(m.n, zona, m.forma, m.sillas)
  const y = Math.ceil((Math.max(...suyas.map(abajo)) + PASILLO + nueva.h / 2) / PASO) * PASO
  return { mesas: [...otras, { ...nueva, x: r.x0 + ORILLA + nueva.w / 2, y }], crece: Math.max(0, y + nueva.h / 2 + ORILLA - r.y1) }
}

/** Una mesa, nueva o de otra parte, cae sola en una sección. `falta`: lo que la sección tiene que crecer. Una larga que iba parada se echa. */
function caer(mesas: readonly Mesa[], m: Mesa, zona: string, r: Region): { mesas: Mesa[]; falta: number } {
  const otras = mesas.filter((x) => x.n !== m.n)
  const { mesas: puestas, crece } = caerSinEncimar(otras, m, zona, r)
  const q = puestas.find((x) => x.n === m.n)!
  const cayo: Mesa = { ...m, zona, x: q.x, y: q.y, w: q.w, h: q.h, lados: parada(m) ? undefined : m.lados }
  const quedan = new Map(puestas.map((x) => [x.n, x.n === m.n ? cayo : x]))
  const sale = Math.max(...[...quedan.values()].filter((x) => x.zona === zona).map((x) => abajo(x) - r.y1))
  return { mesas: [...mesas.map((x) => quedan.get(x.n)!), ...(mesas.some((x) => x.n === m.n) ? [] : [cayo])], falta: Math.max(crece, sale > 0 ? sale + ORILLA : 0) }
}

/** Una mesa cae sola en una sección, y el plano crece si hace falta. */
export function caerEn(s: Salon, m: Mesa, seccion: string): Salon {
  const { mesas, falta } = caer(s.mesas, m, seccion, lugarDe(s, seccion)!)
  return crecer({ ...s, mesas }, seccion, falta)
}

/** Lleva las mesas de una sección de su lugar de antes al nuevo, sin moverlas entre ellas. Las que ya no caben caen solas. */
function trasladar(mesas: readonly Mesa[], zona: string, de: Region, a: Region): readonly Mesa[] {
  const dx = Math.round((a.x0 + a.x1 - de.x0 - de.x1) / 2 / PASO) * PASO
  const suyas = mesas.filter((m) => m.zona === zona).map((m) => ({ ...m, x: m.x + dx, y: m.y + a.y0 - de.y0 }))
  const sobran = suyas.filter((m) => !dentro(m, a)).sort((b, c) => b.y - c.y || b.x - c.x)
  const puestas = sobran.reduce<{ mesas: readonly Mesa[]; r: Region }>((hecho, m) => {
    const cayo = caer(hecho.mesas, m, zona, hecho.r)
    return { mesas: cayo.mesas, r: { ...hecho.r, y1: hecho.r.y1 + cayo.falta } }
  }, { mesas: suyas.filter((m) => dentro(m, a)), r: a })
  const quedaron = new Map(puestas.mesas.map((m) => [m.n, m]))
  return mesas.map((m) => quedaron.get(m.n) ?? m)
}

/**
 * Cuando cambian las secciones de una pestaña cambia el lugar de todas: cada una se lleva sus mesas, y el plano crece lo
 * que haga falta para que quepan. Con las que ya cabían donde estaban no se mete.
 */
function recolocar(antes: Salon, s: Salon, mudada?: string): Salon {
  return s.pestanas.reduce((hecho, p) => {
    const { secciones, lugar } = deLaPestana(hecho, p.id)
    const mesas = secciones.reduce((van, x) => {
      const [de, a] = [lugarDe(antes, x.id) ?? lugar[x.id], lugar[x.id]]
      // La barra va siempre pegada abajo.
      const seMueve = x.id === mudada || (x.barra && a.y0 !== de.y0) || van.some((m) => m.zona === x.id && !dentro(m, a))
      return seMueve ? trasladar(van, x.id, de, a) : van
    }, hecho.mesas)
    const bien = secciones.every((x) => lugar[x.id].y0 >= 1 && (x.barra || lugar[x.id].y1 - lugar[x.id].y0 >= ALTO_MINIMO) && mesas.every((m) => m.zona !== x.id || dentro(m, lugar[x.id])))
    return bien ? { ...hecho, mesas } : alAlto({ ...hecho, mesas }, p.id, p.alto)
  }, s)
}

/** Una pestaña que se quedó sin secciones se va sola. */
const sinVacias = (s: Salon): Salon => ({ ...s, pestanas: s.pestanas.filter((p) => s.secciones.some((x) => x.pestana === p.id)) })

// ─── Cómo se llama y qué le pasa ────────────────────────────────────────────

/** Lo que va dentro de la mesa: «12» o «Privado». */
export const comoSeLlama = (m: Pick<Mesa, 'n' | 'nombre'>) => m.nombre ?? String(m.n)
/** Para una frase: «La 12» o «Privado». */
const dicha = (m: Pick<Mesa, 'n' | 'nombre'>) => m.nombre ?? `La ${m.n}`
export const conCuenta = (m: Pick<Mesa, 'estado'>) => !['libre', 'reservada', 'fuera'].includes(m.estado)

/** Lo que no deja quitar una mesa de la vista, y qué hacer. */
function ocupacion(m: Mesa, mesas: readonly Mesa[]): { esta: string; haz: string } | null {
  if (m.estado === 'unida' || m.unidaCon !== undefined) return { esta: `está unida a ${mesas.find((x) => x.n === m.unidaCon)?.nombre ?? `la ${m.unidaCon}`}`, haz: 'Sepárala primero.' }
  if (m.estado === 'reservada') return { esta: `tiene una reserva${m.reserva ? ` a las ${m.reserva.hora}` : ''}`, haz: 'Pásala a otra mesa primero.' }
  if (!conCuenta(m)) return null
  return m.comensales > 0 ? { esta: 'tiene la cuenta abierta', haz: 'Se quita cuando la cobres.' } : { esta: 'está en uso', haz: 'Se quita cuando quede libre.' }
}
export function porQueNoSeQuita(m: Mesa, mesas: readonly Mesa[]): string | null {
  const o = ocupacion(m, mesas)
  return o && `${o.esta[0].toUpperCase()}${o.esta.slice(1)}. ${o.haz}`
}

/** «Terraza», o «Terraza, Piso 2» si hay varios pisos. */
function donde(s: Pick<Salon, 'pestanas' | 'secciones'>, zona: string) {
  const sec = seccionDe(s, zona)
  const piso = s.pestanas.find((p) => p.id === sec?.pestana)
  return s.pestanas.length > 1 && piso && !mismoNombre(piso.nombre, sec!.nombre) ? `${sec!.nombre}, ${piso.nombre}` : (sec?.nombre ?? 'otra sección')
}

/** El que sigue del más alto; si ya no hay más altos, el primero libre. */
export function siguiente(mesas: readonly Pick<Mesa, 'n'>[]) {
  const alto = Math.max(0, ...mesas.map((m) => m.n)) + 1
  if (alto <= MAX_NUMERO) return alto
  const hay = new Set(mesas.map((m) => m.n))
  let n = 1
  while (hay.has(n)) n++
  return n
}

/** A quién le tocan más mesas ahí. */
function quienAtiende(mesas: readonly Mesa[]) {
  const cuantas = (k: number) => mesas.filter((m) => m.mesero === k).length
  // En una sección vacía, nadie; en la demostración todos son alguien y va el primero.
  return mesas.reduce((gana, m) => (cuantas(m.mesero) > cuantas(gana) ? m.mesero : gana), mesas[0]?.mesero ?? Math.max(0, MESEROS.findIndex((m) => m.nadie)))
}

// ─── Mesas ──────────────────────────────────────────────────────────────────

const NO_ESTA = no('Esa mesa ya no está en el mapa.')
const SIN_SECCION = no('Esa sección ya no está en el mapa.')
const laMesa = (s: Salon, n: number) => s.mesas.find((m) => m.n === n)
const conMesa = (s: Salon, m: Mesa, n = m.n): Salon => ({ ...s, mesas: s.mesas.map((x) => (x.n === n ? m : x)) })
const pestanaDe = (s: Salon, zona: string) => seccionDe(s, zona)?.pestana

export function anadirMesa(s: Salon, seccion: string, cual?: { forma: Forma; sillas: number }, como: Partial<Mesa> = {}): Cambio {
  if (!seccionDe(s, seccion)) return SIN_SECCION
  const suyas = s.mesas.filter((m) => m.zona === seccion)
  const { forma, sillas } = cual ?? laMasUsada(suyas)
  const n = siguiente(s.mesas)
  return { ok: true, salon: caerEn(s, { ...nuevaMesa(n, seccion, forma, sillas), id: crypto.randomUUID(), mesero: quienAtiende(suyas), ...como }, seccion), n, pestana: pestanaDe(s, seccion), seccion }
}

/** En cuál sección cae ese punto. Fuera de todas, se queda en la suya; una nueva va a la más cercana. */
function seccionEn(s: Salon, pestana: string, x: number, y: number, suya?: string): string | undefined {
  const { lugar } = deLaPestana(s, pestana)
  const lejos = (r: Region) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1))
  const cerca = Object.entries(lugar).sort(([, a], [, b]) => lejos(a) - lejos(b))[0]
  if (!cerca) return undefined
  return lejos(cerca[1]) > 0 && suya && lugar[suya] ? suya : cerca[0]
}

export type AlSoltar = { salon: Salon; guias: Guias; seccion: string; n: number; /** `false`: ahí ya no hay hueco. */ cabe: boolean }
/** Dónde cae lo que se lleva en el dedo. Sólo mira. */
export function alSoltar(s: Salon, que: EnMano, pestana: string, x: number, y: number): AlSoltar | null {
  const esta = typeof que === 'number' ? laMesa(s, que) : undefined
  if (typeof que === 'number' && !esta) return null
  const seccion = seccionEn(s, pestana, x, y, esta?.zona)
  if (!seccion) return null
  const m = esta ?? { ...nuevaMesa(siguiente(s.mesas), seccion, (que as { forma: Forma }).forma, (que as { sillas: number }).sillas, LEJOS, LEJOS), mesero: quienAtiende(s.mesas.filter((a) => a.zona === seccion)) }
  const lugar = lugarDe(s, seccion)!
  if (!esMenor(m, lugar)) return { salon: s, guias: {}, seccion, n: m.n, cabe: false }
  const { mesas, guias } = soltar(esta ? s.mesas : [...s.mesas, m], m.n, x, y, lugar, seccion)
  const cayo = mesas.find((a) => a.n === m.n)!
  const cabe = cayo.x !== LEJOS && cayo.zona === seccion
  return { salon: cabe ? { ...s, mesas } : s, guias, seccion, n: m.n, cabe }
}

export function soltarMesa(s: Salon, que: EnMano, pestana: string, x: number, y: number): Cambio {
  const v = alSoltar(s, que, pestana, x, y)
  if (!v) return typeof que === 'number' && !laMesa(s, que) ? NO_ESTA : no('Ese piso ya no está en el mapa.')
  const { n, seccion } = v
  if (v.cabe) return { ok: true, salon: v.salon, n, pestana, seccion }
  // Ahí ya no cabe: la sección crece y la mesa cae abajo.
  return typeof que === 'number' ? { ok: true, salon: caerEn(s, laMesa(s, que)!, seccion), n, pestana, seccion } : anadirMesa(s, seccion, que)
}

/** Cuánto hay entre dos mesas. Negativo: encimadas. */
const aire = (a: Mesa, b: Mesa) => Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.y - b.y) - (a.h + b.h) / 2)
/** Cuánto le falta a una mesa para llegar a la orilla de su sección. */
const aLaOrilla = (m: Mesa, r: Region) => Math.min(m.x - m.w / 2 - r.x0, r.x1 - m.x - m.w / 2, m.y - m.h / 2 - r.y0, r.y1 - abajo(m))

/**
 * Correr una mesa tantito, con las flechas: sin pegarse a sus vecinas, sin recorrer a nadie y sin salir de su sección.
 * La que ya estaba más junta de lo debido sí puede alejarse.
 */
export function correrMesa(s: Salon, n: number, dx: number, dy: number): Cambio {
  const m = laMesa(s, n)
  if (!m) return NO_ESTA
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return no('No se entendió hacia dónde moverla.', n)
  const queda = { ...m, x: m.x + dx, y: m.y + dy }
  const r = lugarDe(s, m.zona)!
  if (aLaOrilla(queda, r) < Math.min(ORILLA, aLaOrilla(m, r))) return no(`Hasta ahí llega ${seccionDe(s, m.zona)!.nombre}.`, n)
  const vecina = s.mesas.find((x) => x.n !== n && x.zona === m.zona && aire(queda, x) < Math.min(PASILLO, aire(m, x)))
  if (vecina) return no(`Ahí queda muy junto a ${vecina.nombre ?? `la ${vecina.n}`}.`, vecina.n)
  return { ok: true, salon: conMesa(s, queda), n, pestana: pestanaDe(s, m.zona), seccion: m.zona }
}

/** Pone una mesa que cambió de tamaño: las demás le dejan lugar. `null`: no hay para dónde. */
function abrirLugar(s: Salon, m: Mesa): Mesa[] | null {
  const r = lugarDe(s, m.zona)!
  if (!esMenor(m, r)) return null
  const entre = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b)
  const enSitio = { ...m, x: entre(m.x, r.x0 + m.w / 2, r.x1 - m.w / 2), y: entre(m.y, r.y0 + m.h / 2, r.y1 - m.h / 2) }
  return apartar(conMesa(s, enSitio).mesas, m.n, r)
}

/** Donde estaba ya no cabe: el hueco más cercano de su sección. `null`: no hay. */
function otroHueco(s: Salon, m: Mesa): Mesa[] | null {
  const r = lugarDe(s, m.zona)!
  if (!esMenor(m, r)) return null
  const { mesas } = soltar(conMesa(s, { ...m, x: LEJOS, y: LEJOS }).mesas, m.n, m.x, m.y, r)
  return mesas.find((x) => x.n === m.n)!.x === LEJOS ? null : mesas
}

/** Jalar la esquina, y si se pudo. Sólo mira. */
export function alJalarla(s: Salon, n: number, w: number, h: number): { mesas: readonly Mesa[]; cabe: boolean } {
  const m = laMesa(s, n)
  if (!m) return { mesas: s.mesas, cabe: false }
  // Una larga parada se mide acostada y se vuelve a parar.
  const echada = parada(m) ? alJalar(girar(m), h, w) : alJalar(m, w, h)
  const quiere = parada(m) && echada.forma === 'larga' ? girar(echada) : echada
  if (quiere.forma === m.forma && quiere.w === m.w && quiere.h === m.h) return { mesas: s.mesas, cabe: true }
  if (!esMenor(quiere, lugarDe(s, m.zona)!)) return { mesas: s.mesas, cabe: false }
  const mesas = parada(m) ? abrirLugar(s, { ...quiere, x: m.x - m.w / 2 + quiere.w / 2, y: m.y - m.h / 2 + quiere.h / 2 }) : jalar(s.mesas, n, w, h, lugarDe(s, m.zona)!)
  const queda = mesas?.find((x) => x.n === n)
  return queda && queda.w === quiere.w && queda.h === quiere.h ? { mesas: mesas!, cabe: true } : { mesas: s.mesas, cabe: false }
}

/** Quedarse con `sillas` le quitaría la suya a alguien que ya está sentado. (Con una silla cabe uno: aquí siempre son varios.) */
const faltarian = (m: Mesa, sillas: number) => sillas < Math.min(m.sillas, m.comensales)

const NO_CABE = 'Ahí no hay lugar para que crezca. Muévela o acomoda primero.'
export function jalarMesa(s: Salon, n: number, w: number, h: number): Cambio {
  const m = laMesa(s, n)
  if (!m) return NO_ESTA
  const { mesas, cabe } = alJalarla(s, n, w, h)
  if (faltarian(m, mesas.find((x) => x.n === n)!.sillas)) return no(`Hay ${m.comensales} personas sentadas.`, n)
  return cabe ? { ok: true, salon: { ...s, mesas }, n } : no(NO_CABE, n)
}

/** Las sillas repartidas como siempre no se anotan. */
const sinSobra = (m: Mesa): Mesa => (m.lados && ladosDe({ ...m, lados: undefined }).every((c, k) => c === m.lados![k]) ? { ...m, lados: undefined } : m)

/** Cambia la forma o la gente de una mesa, con el tamaño que le toca. */
function conMedida(s: Salon, m: Mesa, forma: Forma, sillas: number, deLado: boolean): Cambio {
  const [w, h] = medidaDe(forma, sillas)
  const echada: Mesa = { ...m, forma, sillas, w, h, lados: undefined }
  const nueva = deLado && forma === 'larga' ? girar(echada) : echada
  if (nueva.w === m.w && nueva.h === m.h) return { ok: true, salon: conMesa(s, nueva), n: m.n }
  const mesas = abrirLugar(s, nueva) ?? otroHueco(s, nueva)
  return mesas ? { ok: true, salon: { ...s, mesas }, n: m.n } : no(NO_CABE, m.n)
}

export function ponerSillas(s: Salon, n: number, sillas: number): Cambio {
  const m = laMesa(s, n)
  if (!m) return NO_ESTA
  if (m.forma === 'banco') return sillas === 1 ? { ok: true, salon: s, n } : no('Un banco de barra es para una persona.', n)
  if (!Number.isInteger(sillas) || sillas < 1 || sillas > MAX_SILLAS) return no(`Una mesa lleva de 1 a ${MAX_SILLAS} personas.`, n)
  if (faltarian(m, sillas)) return no(`Hay ${m.comensales} personas sentadas.`, n)
  return sillas === m.sillas ? { ok: true, salon: s, n } : conMedida(s, m, m.forma, sillas, parada(m))
}

export function ponerForma(s: Salon, n: number, forma: Forma): Cambio {
  const m = laMesa(s, n)
  if (!m) return NO_ESTA
  if (forma === m.forma) return { ok: true, salon: s, n }
  if (forma === 'banco' || m.forma === 'banco') return no('Un banco de barra no cambia de forma.', n)
  return conMedida(s, m, forma, forma === 'larga' ? Math.max(m.sillas, 6) : m.sillas, false)
}

export function girarMesa(s: Salon, n: number): Cambio {
  const m = laMesa(s, n)
  if (!m) return NO_ESTA
  if (m.forma !== 'larga') return no('Sólo se gira una mesa larga.', n)
  const girada = sinSobra(girar(m))
  const mesas = abrirLugar(s, girada) ?? otroHueco(s, girada)
  return mesas ? { ok: true, salon: { ...s, mesas }, n } : no('Ahí no hay lugar para girarla. Muévela o acomoda primero.', n)
}

/** Cuántas sillas caben en un lado (0 arriba, 1 derecha, 2 abajo, 3 izquierda). */
export const cabenEnLado = (m: Mesa, lado: number) => Math.floor(((lado % 2 ? m.h : m.w) * 0.76) / 3.3)

export function moverSillaDe(s: Salon, n: number, de: number, a: number): Cambio {
  const m = laMesa(s, n)
  if (!m) return NO_ESTA
  if (de === a) return { ok: true, salon: s, n }
  const lados = ladosDe(m)
  if (m.forma === 'banco' || !lados[de] || lados[a] === undefined) return no('De ese lado no hay silla que mover.', n)
  if (lados[a] >= cabenEnLado(m, a)) return no('De ese lado ya no cabe otra silla.', n)
  return { ok: true, salon: conMesa(s, sinSobra(moverSilla(m, de, a))), n }
}

/** «12» o «Mesa 12» es su número; lo demás, su nombre; vacío, le quita el nombre. Ni uno ni otro se repiten en todo el negocio. */
export function nombrarMesa(s: Salon, n: number, texto: string): Cambio {
  const m = laMesa(s, n)
  if (!m) return NO_ESTA
  const escrito = texto.trim().replace(/\s+/g, ' ')
  const otras = s.mesas.filter((x) => x.n !== n)
  const cifras = /^(?:mesa )?(\d+)$/i.exec(escrito)?.[1]
  if (!escrito) return { ok: true, salon: conMesa(s, { ...m, nombre: undefined }), n }
  if (cifras) {
    const numero = Number(cifras)
    if (numero < 1 || numero > MAX_NUMERO) return no(`El número va del 1 al ${MAX_NUMERO}.`, n)
    const repetida = otras.find((x) => x.n === numero)
    // Si se llama de otra forma, su número no se ve en el plano: se dice de quién es.
    if (repetida) return no(repetida.nombre ? `Es el número de ${repetida.nombre}, en ${donde(s, repetida.zona)}.` : `La ${numero} ya está en ${donde(s, repetida.zona)}.`, numero)
    const grupo = (x: Mesa) => x.grupo?.includes(n) && { grupo: x.grupo.map((g) => (g === n ? numero : g)) }
    const mesas = s.mesas.map((x) => (x.n === n ? { ...x, n: numero, nombre: undefined, ...grupo(x) } : x.unidaCon === n ? { ...x, unidaCon: numero, ...grupo(x) } : x.grupo?.includes(n) ? { ...x, ...grupo(x) } : x))
    return { ok: true, salon: { ...s, mesas }, n: numero }
  }
  if (escrito.length > MAX_LETRAS) return no(`El nombre lleva hasta ${MAX_LETRAS} letras.`, n)
  const repetida = otras.find((x) => x.nombre && mismoNombre(x.nombre, escrito))
  if (repetida) return no(`${repetida.nombre} ya está en ${donde(s, repetida.zona)}.`, repetida.n)
  return { ok: true, salon: conMesa(s, { ...m, nombre: escrito }), n }
}

export function pasarASeccion(s: Salon, n: number, seccion: string): Cambio {
  const m = laMesa(s, n)
  if (!m) return NO_ESTA
  const pestana = pestanaDe(s, seccion)
  if (!pestana) return SIN_SECCION
  if (m.zona === seccion) return { ok: true, salon: s, n, pestana, seccion }
  return { ok: true, salon: encoger(caerEn(s, m, seccion), pestanaDe(s, m.zona)!), n, pestana, seccion }
}

/** `soloEsas`: es a quién le tocan de fijo, y no quién lleva ahora la cuenta de un grupo. */
export function ponerQuienAtiende(s: Salon, ns: readonly number[], mesero: number, soloEsas = false): Cambio {
  if (!MESEROS[mesero]) return no('Esa persona ya no está en el equipo.')
  // Las de un grupo las lleva la misma persona.
  const todas = s.mesas.filter((m) => (soloEsas ? ns.includes(m.n) : grupoDe(s.mesas, m.n).some((x) => ns.includes(x)))).map((m) => m.n)
  if (!todas.length && ns.length) return NO_ESTA
  return { ok: true, salon: { ...s, mesas: s.mesas.map((m) => (todas.includes(m.n) ? { ...m, mesero } : m)) }, atiende: todas, ...(ns.length === 1 && { n: ns[0] }) }
}

export function duplicarMesa(s: Salon, n: number): Cambio {
  const m = laMesa(s, n)
  return m ? anadirMesa(s, m.zona, { forma: m.forma, sillas: m.sillas }, { mesero: m.mesero, lados: parada(m) ? undefined : m.lados }) : NO_ESTA
}

export function quitarMesa(s: Salon, n: number): Cambio {
  const m = laMesa(s, n)
  if (!m) return NO_ESTA
  const o = ocupacion(m, s.mesas)
  if (o) return no(`${dicha(m)} ${o.esta}. ${o.haz}`, n)
  return { ok: true, salon: encoger({ ...s, mesas: s.mesas.filter((x) => x.n !== n) }, pestanaDe(s, m.zona)!), pestana: pestanaDe(s, m.zona) }
}

// ─── Secciones y pisos ──────────────────────────────────────────────────────

/** Las filas de una sección, en orden. `null`: así no salen bien (una fila con más mesas de las que caben). */
function enFilas(s: Salon, id: string): Salon | null {
  const r = lugarDe(s, id)!
  const mesas = acomodar(s.mesas, id, r)
  const suyas = mesas.filter((m) => m.zona === id)
  if (sinPasillo(suyas).length || suyas.some((m) => !dentro(m, { ...r, y1: Infinity }))) return null
  const sale = Math.max(...suyas.map((m) => abajo(m) - r.y1), 0)
  return crecer({ ...s, mesas }, id, sale > 0 ? sale + ORILLA : 0)
}

/** Ordena esas secciones. No cambia números, sillas ni formas; hacerlo dos veces da lo mismo. */
export function acomodarSecciones(s: Salon, ids: readonly string[]): Cambio {
  const hay = ids.filter((id) => seccionDe(s, id))
  if (!hay.length) return SIN_SECCION
  const una = (x: Salon, id: string): Salon => {
    const listas = enFilas(x, id)
    if (listas) return listas
    // Están tan revueltas que no se ven sus filas: vuelven a caer una por una, en el orden en que se leen.
    const orden = filasDe(x.mesas.filter((m) => m.zona === id)).flatMap((f) => f.mesas)
    const caidas = orden.reduce<Salon>((y, m) => caerEn(y, m, id), { ...x, mesas: x.mesas.filter((m) => m.zona !== id) })
    const de = new Map(caidas.mesas.map((m) => [m.n, m]))
    const enOrden = { ...caidas, mesas: x.mesas.map((m) => de.get(m.n)!) }
    return enFilas(enOrden, id) ?? enOrden
  }
  const pestanas = [...new Set(hay.map((id) => pestanaDe(s, id)!))]
  const todas = (x: Salon) => pestanas.reduce(encoger, hay.reduce(una, x))
  // Al encogerse el plano cambia el aire entre filas: se repite hasta que ya nada se mueve.
  let salon = todas(s)
  for (let k = 0; k < 12; k++) {
    const otra = todas(salon)
    if (JSON.stringify(otra) === JSON.stringify(salon)) break
    salon = otra
  }
  return { ok: true, salon }
}

const libreDe = (hay: readonly { nombre: string }[], base: string, desde: number) => {
  let k = desde
  while (hay.some((x) => mismoNombre(x.nombre, `${base} ${k}`))) k++
  return `${base} ${k}`
}
/** El nombre ya limpio, o por qué no sirve. */
function nombreLimpio(texto: string): string | No {
  const nombre = texto.trim().replace(/\s+/g, ' ')
  if (!nombre) return no('Escribe un nombre.')
  return nombre.length > MAX_LETRAS ? no(`El nombre lleva hasta ${MAX_LETRAS} letras.`) : nombre
}

export function seccionNueva(s: Salon, pestana: string): Cambio {
  if (!s.pestanas.some((p) => p.id === pestana)) return no('Ese piso ya no está en el mapa.')
  const suyas = s.secciones.filter((x) => x.pestana === pestana)
  const id = crypto.randomUUID()
  const nueva: Seccion = { id, nombre: libreDe(suyas, 'Sección', suyas.length + 1), pestana }
  return { ok: true, salon: recolocar(s, { ...s, secciones: [...s.secciones, nueva] }), pestana, seccion: id }
}

export function pisoNuevo(s: Salon): Cambio {
  const nombre = libreDe(s.pestanas, 'Piso', s.pestanas.length + 1)
  const [pestana, seccion] = [crypto.randomUUID(), crypto.randomUUID()]
  return { ok: true, salon: { ...s, pestanas: [...s.pestanas, { id: pestana, nombre, alto: ALTO }], secciones: [...s.secciones, { id: seccion, nombre, pestana }] }, pestana, seccion }
}

/** La sección sola en un piso que se llama igual: cambian de nombre juntos. */
const vanJuntos = (s: Salon, p: Pestana) => {
  const suyas = s.secciones.filter((x) => x.pestana === p.id)
  return suyas.length === 1 && mismoNombre(suyas[0].nombre, p.nombre) ? suyas[0] : undefined
}
function renombrar(s: Salon, nombre: string, pestana?: string, seccion?: string): Salon {
  return { ...s, pestanas: s.pestanas.map((p) => (p.id === pestana ? { ...p, nombre } : p)), secciones: s.secciones.map((x) => (x.id === seccion ? { ...x, nombre } : x)) }
}

export function nombrarSeccion(s: Salon, id: string, texto: string): Cambio {
  const sec = seccionDe(s, id)
  if (!sec) return SIN_SECCION
  const nombre = nombreLimpio(texto)
  if (typeof nombre !== 'string') return nombre
  const piso = s.pestanas.find((p) => p.id === sec.pestana)!
  if (s.secciones.some((x) => x.id !== id && x.pestana === sec.pestana && mismoNombre(x.nombre, nombre))) return no(`Ya hay una sección que se llama ${nombre}.`)
  const juntos = vanJuntos(s, piso) && !s.pestanas.some((p) => p.id !== piso.id && mismoNombre(p.nombre, nombre))
  return { ok: true, salon: renombrar(s, nombre, juntos ? piso.id : undefined, id), pestana: piso.id, seccion: id }
}

export function nombrarPiso(s: Salon, id: string, texto: string): Cambio {
  const piso = s.pestanas.find((p) => p.id === id)
  if (!piso) return no('Ese piso ya no está en el mapa.')
  const nombre = nombreLimpio(texto)
  if (typeof nombre !== 'string') return nombre
  if (s.pestanas.some((p) => p.id !== id && mismoNombre(p.nombre, nombre))) return no(`Ya hay un piso que se llama ${nombre}.`)
  return { ok: true, salon: renombrar(s, nombre, id, vanJuntos(s, piso)?.id), pestana: id }
}

/** Las que no dejan cerrar o quitar una sección. */
function seOcupan(s: Salon, sec: Seccion, verbo: 'cierra' | 'quita'): No | null {
  const ocupadas = s.mesas.filter((m) => m.zona === sec.id && ocupacion(m, s.mesas))
  if (!ocupadas.length) return null
  const [m] = ocupadas
  if (ocupadas.length === 1) return no(`${dicha(m)} ${ocupacion(m, s.mesas)!.esta}. ${sec.nombre} se ${verbo} cuando quede libre.`, m.n)
  return no(`En ${sec.nombre} hay ${ocupadas.length} mesas ocupadas o reservadas. Se ${verbo} cuando queden libres.`, m.n)
}

export function abrirSeccion(s: Salon, id: string, abierta: boolean): Cambio {
  const sec = seccionDe(s, id)
  if (!sec) return SIN_SECCION
  const estorba = abierta || sec.apagada ? null : seOcupan(s, sec, 'cierra')
  return estorba ?? { ok: true, salon: { ...s, secciones: s.secciones.map((x) => (x.id === id ? { ...x, apagada: abierta ? undefined : true } : x)) }, pestana: sec.pestana, seccion: id }
}

export function quitarSeccion(s: Salon, id: string): Cambio {
  const sec = seccionDe(s, id)
  if (!sec) return SIN_SECCION
  if (s.secciones.length === 1) return no(`${sec.nombre} es la única sección. Agrega otra antes de quitarla.`)
  const estorba = seOcupan(s, sec, 'quita')
  if (estorba) return estorba
  const queda = sinVacias({ ...s, secciones: s.secciones.filter((x) => x.id !== id), mesas: s.mesas.filter((m) => m.zona !== id) })
  const salon = recolocar(s, queda)
  const sigue = queda.pestanas.some((p) => p.id === sec.pestana) ? sec.pestana : queda.pestanas[0].id
  return { ok: true, salon: encoger(salon, sigue), pestana: sigue }
}

/** Saca una sección a su propia pestaña, junto a la que deja. */
export function sacarSeccion(s: Salon, id: string): Cambio {
  const sec = seccionDe(s, id)
  if (!sec) return SIN_SECCION
  if (s.secciones.filter((x) => x.pestana === sec.pestana).length === 1) return no(`${sec.nombre} ya tiene su propia pestaña.`)
  const pestana = crypto.randomUUID()
  const nombre = s.pestanas.some((p) => mismoNombre(p.nombre, sec.nombre)) ? libreDe(s.pestanas, sec.nombre, 2) : sec.nombre
  const i = s.pestanas.findIndex((p) => p.id === sec.pestana)
  const pestanas = [...s.pestanas.slice(0, i + 1), { id: pestana, nombre, alto: ALTO }, ...s.pestanas.slice(i + 1)]
  const salon = recolocar(s, { ...s, pestanas, secciones: s.secciones.map((x) => (x.id === id ? { ...x, pestana } : x)) }, id)
  return { ok: true, salon: encoger(salon, sec.pestana), pestana, seccion: id }
}

/** Lleva una sección a la pestaña de otras. */
export function juntarSeccion(s: Salon, id: string, pestana: string): Cambio {
  const sec = seccionDe(s, id)
  if (!sec) return SIN_SECCION
  const piso = s.pestanas.find((p) => p.id === pestana)
  if (!piso) return no('Ese piso ya no está en el mapa.')
  if (sec.pestana === pestana) return { ok: true, salon: s, pestana, seccion: id }
  const suyas = s.secciones.filter((x) => x.pestana === pestana)
  if (suyas.some((x) => mismoNombre(x.nombre, sec.nombre))) return no(`En ${piso.nombre} ya hay una sección que se llama ${sec.nombre}.`)
  if (sec.barra && suyas.some((x) => x.barra)) return no(`En ${piso.nombre} ya hay una barra.`)
  const salon = recolocar(s, sinVacias({ ...s, secciones: s.secciones.map((x) => (x.id === id ? { ...x, pestana } : x)) }), id)
  return { ok: true, salon: encoger(salon, sec.pestana), pestana, seccion: id }
}

// ─── Del mapa guardado al salón, y de regreso ───────────────────────────────

/** Lo de una mesa que es del mapa. Con todas sus llaves: así, lo que ya no lleva (su nombre, sus lados) se le quita. */
const delMapa = (m: MesaDelMapa) => ({ id: m.id, n: m.n, nombre: m.nombre, zona: m.zona, forma: m.forma, sillas: m.sillas, x: m.x, y: m.y, w: m.w, h: m.h, lados: m.lados })
/** La mesa sin nadie. */
export const libre = (m: MesaDelMapa): Mesa => ({ ...delMapa(m), estado: 'libre', mesero: m.mesero, comensales: 0, minutos: 0, consumo: 0 })
/** Pone lo del mapa en una mesa, sin tocar su estado ni su cuenta. */
export function puesta(viva: Mesa, m: MesaDelMapa): Mesa {
  const suyo = delMapa(m)
  return (Object.keys(suyo) as (keyof typeof suyo)[]).every((k) => viva[k] === suyo[k]) ? viva : { ...viva, ...suyo }
}

export const estaAbierta = (mapa: Pick<Mapa, 'secciones'>, zona: string) => mapa.secciones.some((x) => x.id === zona && !x.apagada)

/** El mapa con lo que pasa ahora en cada mesa. `aparte`: cómo estaban las que no se ven (site/datos/estado.ts). */
export function salonDe(mapa: Mapa, vivas: readonly Mesa[], aparte: Readonly<Record<string, Mesa>> = {}): Salon {
  const de = new Map(vivas.map((m) => [m.n, m]))
  return { ...mapa, mesas: mapa.mesas.map((m) => { const viva = de.get(m.n) ?? aparte[m.id]; return viva ? puesta(viva, m) : libre(m) }) }
}

/** Lo que se guarda de un salón. A quién le toca cada mesa sale de `antes`, salvo en las que se cambió. */
export function mapaDe(s: Salon, antes?: Mapa, atiende: readonly number[] = []): Mapa {
  const previas = new Map(antes?.mesas.map((m) => [m.id, m.mesero]))
  const mesas = s.mesas.map((m): MesaDelMapa => {
    const { id = crypto.randomUUID(), n, nombre, zona, forma, sillas, x, y, w, h, lados } = m
    return { id, n, ...(nombre !== undefined && { nombre }), zona, forma, sillas, x, y, w, h, ...(lados && { lados }), mesero: atiende.includes(n) ? m.mesero : (previas.get(id) ?? m.mesero) }
  })
  return { pestanas: s.pestanas, secciones: s.secciones, mesas }
}

/** El de siempre: Salón, Terraza y Barra en un piso. */
export const MAPA_DE_SIEMPRE: Mapa = mapaDe({
  pestanas: [{ id: 'p1', nombre: 'Piso 1', alto: ALTO }],
  secciones: [
    { id: 'salon', nombre: 'Salón', pestana: 'p1' },
    { id: 'terraza', nombre: 'Terraza', pestana: 'p1' },
    { id: 'barra', nombre: 'Barra', pestana: 'p1', barra: true },
  ],
  mesas: SALON_INICIAL.map((m) => ({ ...m, id: `m${m.n}` })),
})

export const mismoMapa = (a: Mapa, b: Mapa) => a === b || JSON.stringify(a) === JSON.stringify(b)

/** Las secciones abiertas, como las leen las pantallas de todos los días. Si dos pisos tienen su «Barra», cada una dice de cuál es. Con el motor, una cerrada puede tener todavía `mesas` en uso. */
export function zonasDe(mapa: Pick<Mapa, 'pestanas' | 'secciones'>, mesas: readonly Pick<Mesa, 'zona'>[] = []): Zonas {
  const nombre = (x: Seccion) => (mapa.secciones.some((y) => y.id !== x.id && mismoNombre(y.nombre, x.nombre)) ? donde(mapa, x.id) : x.nombre)
  return Object.fromEntries(mapa.secciones.filter((x) => !x.apagada || mesas.some((m) => m.zona === x.id)).map((x) => [x.id, { nombre: nombre(x), ...(x.barra && { mueble: true }) }]))
}

/** Una mesa ocupada que con ese mapa dejaría de verse. */
export function seOcultaria(hoy: Salon, mapa: Mapa): No | null {
  const quedan = new Set(mapa.mesas.filter((m) => estaAbierta(mapa, m.zona)).map((m) => m.id))
  const m = hoy.mesas.find((x) => estaAbierta(hoy, x.zona) && !quedan.has(x.id!) && ocupacion(x, hoy.mesas))
  return m ? no(`${dicha(m)} ${ocupacion(m, hoy.mesas)!.esta}: no puede dejar de verse.`, m.n) : null
}

/** Una mesa a la que ese mapa le quitaría sillas con la gente ya sentada. */
export function seQuedaSinSillas(hoy: Salon, mapa: Mapa): No | null {
  const van = new Map(mapa.mesas.map((m) => [m.id, m.sillas]))
  const m = hoy.mesas.find((x) => faltarian(x, van.get(x.id!) ?? x.sillas))
  return m ? no(`${dicha(m)} tiene ${m.comensales} personas sentadas: le faltarían sillas.`, m.n) : null
}

// ─── Deshacer ───────────────────────────────────────────────────────────────

/** Cambia en `hoy` sólo lo que ese paso cambió. Sin nada de por medio, es volver tal cual. */
function llevar<T extends { id: string }>(hoy: readonly T[], de: readonly T[], a: readonly T[]): readonly T[] {
  const dice = (x?: T) => JSON.stringify(x)
  if (JSON.stringify(hoy) === JSON.stringify(de)) return a
  const era = new Map(de.map((x) => [x.id, x]))
  const sera = new Map(a.map((x) => [x.id, x]))
  const cambio = (id: string) => dice(era.get(id)) !== dice(sera.get(id))
  const siguen = hoy.flatMap((x) => (!cambio(x.id) ? [x] : sera.has(x.id) ? [sera.get(x.id)!] : []))
  return [...siguen, ...a.filter((x) => cambio(x.id) && !hoy.some((y) => y.id === x.id))]
}
/** Deshace (o rehace) un paso, de `de` hacia `a`, sobre el mapa de ahora. */
export const alPaso = (hoy: Mapa, de: Mapa, a: Mapa): Mapa => ({ pestanas: llevar(hoy.pestanas, de.pestanas, a.pestanas), secciones: llevar(hoy.secciones, de.secciones, a.secciones), mesas: llevar(hoy.mesas, de.mesas, a.mesas) })

// ─── Leer lo guardado ───────────────────────────────────────────────────────

const repetido = <T, K>(lista: readonly T[], llave: (x: T) => K) => lista.find((x, i) => lista.findIndex((y) => llave(y) === llave(x)) < i)

/** Por qué un mapa no se sostiene: lo que se guardó mal, o lo que choca al deshacer. */
export function loQueNoCuadra(mapa: Mapa): No | null {
  const { pestanas, secciones, mesas } = mapa
  if (!secciones.length || pestanas.some((p) => !secciones.some((x) => x.pestana === p.id))) return no('Tiene que quedar un piso con una sección.')
  if ([pestanas, secciones, mesas].some((lista) => repetido<{ id: string }, string>(lista, (x) => x.id))) return no('Algo está dos veces en el mapa.')
  if (secciones.some((x) => !pestanas.some((p) => p.id === x.pestana))) return no('El piso donde estaba ya no está en el mapa.')
  if (repetido(secciones.filter((x) => x.barra), (x) => x.pestana)) return no('En ese piso ya hay una barra.')
  const perdida = mesas.find((m) => !secciones.some((x) => x.id === m.zona))
  if (perdida) return no(`La sección donde estaba ${perdida.nombre ?? `la ${perdida.n}`} ya no está en el mapa.`)
  const doble = repetido(mesas, (m) => m.n)
  if (doble) return no(`El número ${doble.n} ya lo tiene otra mesa, en ${donde(mapa, mesas.find((m) => m.n === doble.n)!.zona)}.`, doble.n)
  const tocaya = repetido(mesas.filter((m) => m.nombre), (m) => m.nombre!.toLocaleLowerCase('es'))
  return tocaya ? no(`Ya hay otra mesa que se llama ${tocaya.nombre}.`, tocaya.n) : null
}

const FORMAS: readonly unknown[] = ['redonda', 'cuadrada', 'larga', 'banco'] satisfies Forma[]
type Crudo = Record<string, unknown>
const esCosa = (v: unknown): v is Crudo => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown, max = MAX_LETRAS * 4): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= max
const medida = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max
const entero = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && medida(v, min, max)

function leerPestana(v: unknown): Pestana | null {
  if (!esCosa(v) || !texto(v.id) || !texto(v.nombre, MAX_LETRAS) || !medida(v.alto, ALTO, 5000)) return null
  return { id: v.id, nombre: v.nombre, alto: v.alto }
}
function leerSeccion(v: unknown): Seccion | null {
  if (!esCosa(v) || !texto(v.id) || !texto(v.nombre, MAX_LETRAS) || !texto(v.pestana)) return null
  return { id: v.id, nombre: v.nombre, pestana: v.pestana, ...(v.barra === true && { barra: true }), ...(v.apagada === true && { apagada: true }), ...(medida(v.fondo, BARRA, 5000) && { fondo: v.fondo }) }
}
function leerMesa(v: unknown): MesaDelMapa | null {
  if (!esCosa(v) || !texto(v.id) || !entero(v.n, 1, MAX_NUMERO) || !texto(v.zona) || !FORMAS.includes(v.forma) || !entero(v.sillas, 1, MAX_SILLAS)) return null
  if (!medida(v.x, 0, 100) || !medida(v.y, 0, 5000) || !medida(v.w, 1, 100) || !medida(v.h, 1, 100)) return null
  if (v.nombre !== undefined && !texto(v.nombre, MAX_LETRAS)) return null
  const lados = v.lados as readonly unknown[] | undefined
  if (lados !== undefined && !(Array.isArray(lados) && lados.length === 4 && lados.every((c) => entero(c, 0, MAX_SILLAS)) && (lados as number[]).reduce((a, b) => a + b, 0) === v.sillas)) return null
  return {
    id: v.id,
    n: v.n,
    ...(v.nombre !== undefined && { nombre: v.nombre }),
    zona: v.zona,
    forma: v.forma as Forma,
    sillas: v.sillas,
    x: v.x,
    y: v.y,
    w: v.w,
    h: v.h,
    ...(lados && { lados: lados as unknown as Lados }),
    // Alguien del equipo que ya no está: le toca a quien va primero.
    mesero: entero(v.mesero, 0, MESEROS.length - 1) ? v.mesero : 0,
  }
}

/** Lo guardado, revisado de punta a punta. `null`: no sirve (o no hay), y se queda el de siempre. */
export function leerMapa(guardado: unknown): Mapa | null {
  if (!esCosa(guardado) || !Array.isArray(guardado.pestanas) || !Array.isArray(guardado.secciones) || !Array.isArray(guardado.mesas)) return null
  const pestanas = guardado.pestanas.map(leerPestana)
  const secciones = guardado.secciones.map(leerSeccion)
  const mesas = guardado.mesas.map(leerMesa)
  if ([...pestanas, ...secciones, ...mesas].includes(null)) return null
  const mapa = { pestanas, secciones, mesas } as Mapa
  return loQueNoCuadra(mapa) ? null : mapa
}

// ─── Como lo pide `guardar-mapa` (packages/contracts) ───────────────────────

/** El mapa como lo guarda el servidor (site/datos/guardar-mapa.ts lo manda). Allá no hay lugar para cuál es la barra; quién atiende y lo cerrado van aparte. */
export const paraElServidor = (mapa: Mapa): { pisos: readonly PisoDelSalon[]; zonas: readonly ZonaPorGuardar[]; mesas: readonly MesaPorGuardar[] } => ({
  pisos: mapa.pestanas.map(({ id, nombre }, orden) => ({ id, nombre, orden })),
  zonas: mapa.secciones.map(({ id, nombre, pestana }, orden) => ({ id, nombre, orden, pisoId: pestana })),
  mesas: mapa.mesas.map((m) => ({
    id: m.id,
    numero: m.n,
    nombre: m.nombre ?? null,
    zonaId: m.zona,
    capacidad: m.sillas,
    forma: m.forma === 'larga' ? 'rectangular' : m.forma === 'banco' ? 'redonda' : m.forma,
    acomodo: { x: m.x, y: m.y, ancho: m.w, alto: m.h, giro: parada(m) ? 90 : 0, sillas: ladosDe(m as unknown as Mesa), banco: m.forma === 'banco' },
  })),
})

export function delServidor(m: MesaPorGuardar, mesero = 0): MesaDelMapa {
  const { x, y, ancho: w, alto: h, sillas: lados, banco } = m.acomodo
  const forma: Forma = banco ? 'banco' : m.forma === 'rectangular' ? 'larga' : m.forma
  const una = { id: m.id, n: m.numero, ...(m.nombre !== null && { nombre: m.nombre }), zona: m.zonaId ?? '', forma, sillas: m.capacidad, x, y, w, h, mesero }
  const deSiempre = ladosDe(una as unknown as Mesa).every((c, k) => c === lados[k])
  return deSiempre ? una : { ...una, lados }
}
