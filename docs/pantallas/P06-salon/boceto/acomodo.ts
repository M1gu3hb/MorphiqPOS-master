import { TAMANO, type Forma, type Mesa as MesaDeHoy } from '~/data/salon'

// P06 · Cómo se acomodan solas. Cuentas puras, en los puntos del plano (100 de ancho; una redonda de cuatro mide 11).
// La caja de una mesa ya trae sus sillas, así que el pasillo se mide de silla a silla.

/** La mesa de hoy, en cualquier sección (hoy sólo hay tres). */
export type Mesa = Omit<MesaDeHoy, 'zona'> & { zona: string }
export type Region = { x0: number; y0: number; x1: number; y1: number }
export type Lados = readonly [number, number, number, number]
type Fila = { y: number; alto: number; mesas: Mesa[] }

/** Las mesas caen cada medio punto. */
export const PASO = 0.5
/** Lo menos que queda entre las sillas de dos mesas. */
export const PASILLO = 2
/** Lo menos que queda entre una mesa y la orilla de su sección. */
export const ORILLA = 1
/** A esta distancia, la mesa que se arrastra se pega a la línea de su vecina. */
export const IMAN = 1.5
/** Al soltar una mesa se recorren cuando mucho estas. Si harían falta más, la que se suelta busca otro hueco. */
export const SE_RECORREN = 3
/** Dos mesas son de la misma fila si sus centros no se separan más de esta parte de su alto. */
const MISMA_FILA = 0.7

const cae = (v: number) => Math.round(v / PASO) * PASO
const suma = (v: readonly number[]) => v.reduce((a, b) => a + b, 0)
const entre = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b)
const izq = (m: Mesa) => m.x - m.w / 2
const der = (m: Mesa) => m.x + m.w / 2
const abajo = (m: Mesa) => m.y + m.h / 2
/** Cambia unas mesas por otras y agrega las nuevas. Nunca toca las que recibe. */
const con = (mesas: readonly Mesa[], cambian: readonly Mesa[]) => [...mesas.map((m) => cambian.find((c) => c.n === m.n) ?? m), ...cambian.filter((c) => !mesas.some((m) => m.n === c.n))]
/** Cuánto hay entre dos mesas. Negativo: encimadas. */
const separadas = (a: Mesa, b: Mesa) => Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.y - b.y) - (a.h + b.h) / 2)
const dentro = (m: Mesa, r: Region) => izq(m) >= r.x0 && der(m) <= r.x1 && m.y - m.h / 2 >= r.y0 && abajo(m) <= r.y1

// ─── Medidas ────────────────────────────────────────────────────────────────

const REDONDA: readonly (readonly [number, number])[] = [[2, 9], [4, 11], [6, 13.5], [8, 16], [10, 18.5]]
const LARGA: readonly (readonly [number, number])[] = [[6, 16], [8, 20], [10, 24], [12, 28]]

/** Lo que mide una mesa según su forma y su gente. Hasta 8 personas, lo mismo que hoy. */
export function medidaDe(forma: Forma, sillas: number): [number, number] {
  if (forma === 'redonda' && sillas > 4) return [REDONDA.find(([s]) => s >= sillas)?.[1] ?? 18.5, REDONDA.find(([s]) => s >= sillas)?.[1] ?? 18.5]
  if (forma === 'larga' && sillas > 8) return [LARGA.find(([s]) => s >= sillas)?.[1] ?? 28, 10.5]
  if (forma === 'cuadrada' && sillas > 4) return [14, 14]
  return TAMANO[forma](sillas)
}

/** Jalar la esquina: la forma y las sillas que le tocan a ese tamaño. Una cuadrada estirada de lado se vuelve larga. */
export function alJalar(m: Mesa, w: number, h: number): Mesa {
  const cerca = (tabla: typeof LARGA, v: number) => tabla.reduce((a, b) => (Math.abs(b[1] - v) < Math.abs(a[1] - v) ? b : a))[0]
  if (m.forma === 'banco') return m
  const forma: Forma = m.forma === 'redonda' ? 'redonda' : w > 13.5 && w > h * 1.25 ? 'larga' : 'cuadrada'
  const sillas = forma === 'redonda' ? cerca(REDONDA, Math.max(w, h)) : forma === 'larga' ? cerca(LARGA, w) : Math.max(w, h) > 12.5 ? 8 : 4
  const [nw, nh] = medidaDe(forma, sillas)
  // La esquina de arriba a la izquierda no se mueve: la mesa crece hacia donde se jala.
  return { ...m, forma, sillas, w: nw, h: nh, x: izq(m) + nw / 2, y: m.y - m.h / 2 + nh / 2, lados: undefined }
}

export const ladosDe = (m: Mesa): Lados => m.lados ?? (m.forma === 'larga' ? [Math.ceil(m.sillas / 2), 0, Math.floor(m.sillas / 2), 0] : m.sillas === 2 ? [0, 1, 0, 1] : ([0, 1, 2, 3].map((k) => Math.floor((m.sillas + 3 - k) / 4)) as unknown as Lados))

/** Una silla pasa de un lado a otro. La gente que cabe no cambia. */
export const moverSilla = (m: Mesa, de: number, a: number): Mesa => ({ ...m, lados: ladosDe(m).map((c, k) => c - Number(k === de) + Number(k === a)) as unknown as Lados })

/** Girar: la larga se para. */
export const girar = (m: Mesa): Mesa => {
  const [n, e, s, o] = ladosDe(m)
  return { ...m, w: m.h, h: m.w, lados: [o, n, e, s] }
}

// ─── Filas ──────────────────────────────────────────────────────────────────

/** Las filas de una sección, de arriba abajo, cada una de izquierda a derecha. Dos mesas una sobre otra nunca son de la misma. */
export function filasDe(mesas: readonly Mesa[]): Fila[] {
  const media = (f: readonly Mesa[]) => suma(f.map((m) => m.y)) / f.length
  const cabe = (f: readonly Mesa[], m: Mesa) => Math.abs(m.y - media(f)) <= MISMA_FILA * Math.min(m.h, ...f.map((x) => x.h)) && f.every((x) => Math.abs(x.x - m.x) >= Math.max(x.w, m.w) / 2)
  const filas = [...mesas]
    .sort((a, b) => a.y - b.y)
    .reduce<Mesa[][]>((hechas, m) => {
      // La fila más cercana donde quepa sin quedar encima de otra.
      const suya = hechas.filter((f) => cabe(f, m)).sort((f, g) => Math.abs(m.y - media(f)) - Math.abs(m.y - media(g)))[0]
      return suya ? hechas.map((f) => (f === suya ? [...f, m] : f)) : [...hechas, [m]]
    }, [])
  return filas.map((f) => ({ y: cae(media(f)), alto: Math.max(...f.map((m) => m.h)), mesas: [...f].sort((a, b) => a.x - b.x) })).sort((a, b) => a.y - b.y)
}

/** Reparte una fila con el mismo aire entre todas, de una orilla a la otra. */
function repartir(mesas: readonly Mesa[], x0: number, x1: number): Mesa[] {
  const aire = mesas.length > 1 ? (x1 - x0 - suma(mesas.map((m) => m.w))) / (mesas.length - 1) : 0
  return mesas.map((m, i) => ({ ...m, x: cae(x0 + suma(mesas.slice(0, i).map((a) => a.w + aire)) + m.w / 2) }))
}

// ─── Añadir ─────────────────────────────────────────────────────────────────

/** La forma y las sillas que más se repiten. A igualdad, la primera. */
export function laMasUsada(mesas: readonly Mesa[]): { forma: Forma; sillas: number } {
  const clave = (m: Mesa) => `${m.forma}-${m.sillas}`
  const cuantas = (m: Mesa) => mesas.filter((x) => clave(x) === clave(m)).length
  const gana = mesas.reduce<Mesa | null>((a, m) => (a && cuantas(a) >= cuantas(m) ? a : m), null)
  return gana ? { forma: gana.forma, sillas: gana.sillas } : { forma: 'redonda', sillas: 4 }
}

export const nuevaMesa = (n: number, zona: string, forma: Forma, sillas: number, x = 0, y = 0): Mesa => {
  const [w, h] = medidaDe(forma, sillas)
  return { n, zona, forma, sillas, x, y, w, h, estado: 'libre', mesero: 0, comensales: 0, minutos: 0, consumo: 0 }
}

/** El hueco libre de una fila, sin mover a nadie: en línea con una de la fila vecina si queda junto. */
function huecoEn(fila: Fila, columnas: readonly number[], w: number, r: Region): number | null {
  const topes = [r.x0 + ORILLA - PASILLO, ...fila.mesas.flatMap((m) => [izq(m), der(m)]), r.x1 - ORILLA + PASILLO]
  for (let i = 0; i < topes.length; i += 2) {
    const desde = topes[i] + PASILLO + w / 2
    const hasta = topes[i + 1] - PASILLO - w / 2
    if (hasta >= desde) return columnas.find((c) => c >= desde && c <= Math.min(hasta, desde + w * 0.8)) ?? Math.ceil(desde / PASO) * PASO
  }
  return null
}

/**
 * «Añadir mesa»: dónde cae y quién se recorre para dejarle lugar. En este orden:
 *   1. un hueco de una fila que ya existe, sin mover a nadie;
 *   2. una fila donde cabe si las suyas se recorren;
 *   3. una fila nueva abajo, juntando las demás hacia arriba;
 *   4. una fila nueva abajo, y el plano crece (`crece`: cuánto).
 */
export function anadir(mesas: readonly Mesa[], zona: string, n: number, r: Region, cual?: { forma: Forma; sillas: number }): { mesas: Mesa[]; crece: number } {
  const suyas = mesas.filter((m) => m.zona === zona)
  const { forma, sillas } = cual ?? laMasUsada(suyas)
  const nueva = nuevaMesa(n, zona, forma, sillas)
  const filas = filasDe(suyas)
  const listo = (cambian: readonly Mesa[], crece = 0) => ({ mesas: con(mesas, cambian), crece })
  if (!filas.length) return listo([{ ...nueva, x: cae(r.x0 + 4 + nueva.w / 2), y: cae(r.y0 + 4 + nueva.h / 2) }])
  for (const [i, f] of filas.entries()) {
    const x = f.alto >= nueva.h ? huecoEn(f, (filas[i - 1] ?? filas[i + 1])?.mesas.map((m) => m.x) ?? [], nueva.w, r) : null
    if (x !== null) return listo([{ ...nueva, x, y: f.y }])
  }
  const ancho = r.x1 - r.x0 - ORILLA * 2
  const apretada = filas.find((f) => suma([...f.mesas, nueva].map((m) => m.w)) + PASILLO * f.mesas.length <= ancho && f.alto >= nueva.h)
  if (apretada) return listo(repartir([...apretada.mesas, nueva], r.x0 + ORILLA, r.x1 - ORILLA).map((m) => ({ ...m, y: apretada.y })))
  const x = cae(Math.min(...filas.map((f) => izq(f.mesas[0]))) + nueva.w / 2)
  const altos = [...filas.map((f) => f.alto), nueva.h]
  const aire = (r.y1 - r.y0 - ORILLA * 2 - suma(altos)) / filas.length
  if (aire >= PASILLO) {
    const y = altos.map((a, i) => cae(r.y0 + ORILLA + suma(altos.slice(0, i).map((b) => b + aire)) + a / 2))
    return listo([...filas.flatMap((f, i) => f.mesas.map((m) => ({ ...m, y: y[i] }))), { ...nueva, x, y: y[filas.length] }])
  }
  const y = cae(Math.max(...suyas.map(abajo)) + PASILLO + nueva.h / 2)
  return listo([{ ...nueva, x, y }], Math.max(0, y + nueva.h / 2 + ORILLA - r.y1))
}

// ─── Arrastrar ──────────────────────────────────────────────────────────────

/** Las demás se hacen a un lado, lo menos posible, hasta que ninguna quede encimada. `null`: no hay para dónde. */
export function apartar(mesas: readonly Mesa[], n: number, r: Region, tope = Infinity): Mesa[] | null {
  const quietas = new Map<number, Mesa>([[n, mesas.find((m) => m.n === n)!]])
  const porVer = [n]
  while (porVer.length) {
    const a = quietas.get(porVer.shift()!)!
    for (const b of mesas) {
      if (b.zona !== a.zona || quietas.has(b.n) || separadas(a, b) >= PASILLO - 0.01) continue
      const dx = (a.w + b.w) / 2 + PASILLO
      const dy = (a.h + b.h) / 2 + PASILLO
      const lugar = [{ ...b, x: a.x + dx }, { ...b, x: a.x - dx }, { ...b, y: a.y + dy }, { ...b, y: a.y - dy }]
        .filter((c) => dentro(c, r) && [...quietas.values()].every((q) => separadas(q, c) >= PASILLO - 0.01))
        .sort((c, d) => Math.hypot(c.x - b.x, c.y - b.y) - Math.hypot(d.x - b.x, d.y - b.y))[0]
      if (!lugar || quietas.size > tope) return null
      quietas.set(b.n, lugar)
      porVer.push(b.n)
    }
  }
  return con(mesas, [...quietas.values()])
}

/** Jalar la esquina de una mesa: crece por pasos y las demás le dejan lugar. Si ya no hay para dónde, se queda como estaba. */
export function jalar(mesas: readonly Mesa[], n: number, w: number, h: number, r: Region): Mesa[] {
  const crecio = alJalar(mesas.find((m) => m.n === n)!, w, h)
  const enSitio = { ...crecio, x: entre(crecio.x, r.x0 + crecio.w / 2, r.x1 - crecio.w / 2), y: entre(crecio.y, r.y0 + crecio.h / 2, r.y1 - crecio.h / 2) }
  return apartar(con(mesas, [enSitio]), n, r) ?? [...mesas]
}

export type Guias = { x?: number; y?: number }

/** Soltar una mesa: se pega a la línea de sus vecinas, y si no hay lugar para todas cae en el hueco más cercano. */
export function soltar(mesas: readonly Mesa[], n: number, x: number, y: number, r: Region, zona?: string): { mesas: Mesa[]; guias: Guias } {
  const m = { ...mesas.find((a) => a.n === n)!, ...(zona && { zona }) }
  const otras = mesas.filter((a) => a.n !== n && a.zona === m.zona)
  const cerca = (v: number, eje: 'x' | 'y') => otras.map((a) => a[eje]).filter((a) => Math.abs(a - v) <= IMAN).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]
  const guias = { x: cerca(x, 'x'), y: cerca(y, 'y') }
  const enSitio = (px: number, py: number): Mesa => ({ ...m, x: entre(px, r.x0 + ORILLA + m.w / 2, r.x1 - ORILLA - m.w / 2), y: entre(py, r.y0 + ORILLA + m.h / 2, r.y1 - ORILLA - m.h / 2) })
  const cayo = enSitio(guias.x ?? cae(x), guias.y ?? cae(y))
  const juntas = apartar(con(mesas, [cayo]), n, r, SE_RECORREN)
  if (juntas) return { mesas: juntas, guias: { x: cayo.x === guias.x ? guias.x : undefined, y: cayo.y === guias.y ? guias.y : undefined } }
  const huecos: Mesa[] = []
  for (let py = r.y0 + m.h / 2 + ORILLA; py <= r.y1 - m.h / 2 - ORILLA; py += PASO) for (let px = r.x0 + m.w / 2 + ORILLA; px <= r.x1 - m.w / 2 - ORILLA; px += PASO) if (otras.every((o) => separadas(o, { ...m, x: px, y: py }) >= PASILLO)) huecos.push({ ...m, x: px, y: py })
  const mejor = huecos.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]
  return { mesas: mejor ? con(mesas, [mejor]) : [...mesas], guias: {} }
}

// ─── Acomodar ───────────────────────────────────────────────────────────────

/** Pone cada mesa en una columna, sin cambiarlas de orden: la columna libre más cercana. */
function enColumnas(mesas: readonly Mesa[], columnas: readonly number[]): Mesa[] {
  let desde = 0
  return mesas.map((m, i) => {
    const libres = columnas.slice(desde, columnas.length - (mesas.length - 1 - i))
    const x = libres.reduce((a, c) => (Math.abs(c - m.x) < Math.abs(a - m.x) ? c : a))
    desde = columnas.indexOf(x) + 1
    return { ...m, x }
  })
}

/** El aire que se deja entre mesas al acomodar, cuando sobra lugar. */
const AIRE = { x: 8, y: 8.5 }
/** La primera fila de cada sección empieza a la misma altura, para que las de al lado queden en línea. */
const DE_ARRIBA = 3.5

/**
 * «Acomodar»: cada fila en su línea, las filas a la misma distancia y las mesas en columnas, al centro de su
 * sección y desde arriba. La fila con más mesas pone las columnas; la que no cabe en ellas (una mesa larga) se reparte de orilla a
 * orilla. No cambia números, sillas, formas ni el orden. Hacerlo dos veces da lo mismo.
 */
export function acomodar(mesas: readonly Mesa[], zona: string, r: Region): Mesa[] {
  const filas = filasDe(mesas.filter((m) => m.zona === zona))
  if (!filas.length) return [...mesas]
  const guia = filas.reduce((a, f) => (f.mesas.length > a.mesas.length ? f : a)).mesas
  const pide = (v: readonly Mesa[], aire: number) => suma(v.map((m) => m.w)) + aire * (v.length - 1)
  const columna = Math.max(...guia.map((m) => m.w))
  const lleno = r.x1 - r.x0 - ORILLA * 2
  const ancho = Math.min(lleno, Math.max(columna * guia.length + AIRE.x * (guia.length - 1), ...filas.map((f) => pide(f.mesas, PASILLO))))
  const a = (r.x0 + r.x1 - ancho) / 2
  const columnas = guia.map((_, i) => cae(guia.length > 1 ? a + columna / 2 + (i * (ancho - columna)) / (guia.length - 1) : a + ancho / 2))
  const conPasillo = (v: readonly Mesa[]) => v.every((m, i) => (i === 0 || separadas(v[i - 1], m) >= PASILLO - PASO) && izq(m) >= r.x0 && der(m) <= r.x1)
  const enFila = (f: Fila) => {
    const puestas = enColumnas(f.mesas, columnas)
    return conPasillo(puestas) ? puestas : repartir(f.mesas, a, a + ancho)
  }
  const altos = filas.map((f) => f.alto)
  const libre = r.y1 - r.y0 - suma(altos)
  const huecos = filas.length - 1
  const margen = Math.max(ORILLA, Math.min(DE_ARRIBA, (libre - PASILLO * huecos) / 2))
  const aire = huecos ? Math.max(PASILLO, Math.min(AIRE.y, (libre - margen - ORILLA) / huecos)) : 0
  const arriba = r.y0 + margen
  return con(mesas, filas.flatMap((f, i) => enFila(f).map((m) => ({ ...m, y: cae(arriba + suma(altos.slice(0, i).map((h) => h + aire)) + altos[i] / 2) }))))
}

/** Los pares que quedan encimados o sin pasillo: para probar la regla. */
export const sinPasillo = (mesas: readonly Mesa[], minimo = PASILLO) => mesas.flatMap((a, i) => mesas.slice(i + 1).filter((b) => a.zona === b.zona && separadas(a, b) < minimo - PASO).map((b) => `${a.n}-${b.n}`))
