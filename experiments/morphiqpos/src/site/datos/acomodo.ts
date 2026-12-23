import { PLANO, type Zona } from '~/data/salon'

// DEL PLANO DEL MOTOR AL DE LA PANTALLA. El motor guarda dónde va cada mesa en los puntos de su editor (la esquina de cada
// una, en un lienzo por zona y sin límite); la pantalla dibuja 100 × 62 unidades y cada mesa da su centro. Aquí se
// acomodan: ninguna encimada ni fuera, y cada una sigue a la derecha, a la izquierda, arriba o abajo de las que tenía.
// Se escala y se empuja lo justo; si de plano no caben, se achican todas por igual. Con lo mismo, siempre da lo mismo.

/** Una mesa por acomodar: su centro y su medida en puntos, y lo que mide en el plano. */
export type Pieza = Readonly<{ n: number; zona: Zona; px: number; py: number; pw: number; ph: number; w: number; h: number }>
export type Lugar = Readonly<{ x: number; y: number; w: number; h: number }>
type Region = Readonly<{ x0: number; x1: number; y0: number; y1: number }>
type Regiones = Readonly<Partial<Record<Zona, Region>>>

/** Lo que queda libre entre dos mesas, en unidades del plano. */
const HUECO = 1.6
/** Puntos → unidades: una mesa mediana mide 80 puntos allá y 11 unidades acá. Con espacio de sobra se separan un poco más. */
const ESCALA_MAX = (11 / 80) * 1.35
/** Dos mesas que allá casi están en línea, acá quedan en línea (puntos). */
const EN_LINEA = 14
/** Mesas puestas en el mismo punto (las que nadie ha acomodado): a qué distancia se reparten (puntos). */
const REPARTO = 130

/** Dónde va cada zona según cuáles hay. Con las tres, los lugares de siempre; `barra` puede crecer hacia arriba. */
function regiones(hay: ReadonlySet<Zona>, barra: number): Regiones {
  const abajo = hay.has('barra') ? barra - 2.5 : 59
  const deBarra = hay.has('barra') ? { barra: { x0: 64.5, x1: 99.5, y0: barra, y1: 59 } } : {}
  if (!hay.has('terraza')) return { salon: { x0: 1.5, x1: 98.5, y0: 3, y1: abajo }, ...deBarra }
  return { salon: { x0: 1.5, x1: 59, y0: 3, y1: 57.5 }, terraza: { x0: 63.5, x1: 99.5, y0: 3, y1: abajo }, ...deBarra }
}
/** Dónde empieza la barra, del lugar de siempre hacia arriba: sólo crece si así caben las mesas más grandes. */
const BARRAS = [50.5, 41, 32, 23] as const

// ─── Un eje ─────────────────────────────────────────────────────────────────

type Eje = Readonly<{ centro: (p: Pieza) => number; medida: (p: Pieza) => number; puntos: (p: Pieza) => number }>
const EN_X: Eje = { centro: (p) => p.px, medida: (p) => p.w, puntos: (p) => p.pw }
const EN_Y: Eje = { centro: (p) => p.py, medida: (p) => p.h, puntos: (p) => p.ph }

/** Las piezas en filas (o columnas) de lo que está en línea, de menor a mayor. */
function enFilas(piezas: readonly Pieza[], eje: Eje, holgura: number): Pieza[][] {
  const filas: Pieza[][] = []
  for (const p of [...piezas].sort((a, b) => eje.centro(a) - eje.centro(b) || a.n - b.n)) {
    const ultima = filas[filas.length - 1]
    if (ultima && eje.centro(p) - eje.centro(ultima[0]) <= holgura) ultima.push(p)
    else filas.push([p])
  }
  return filas
}

type Plan = Readonly<{ filas: Pieza[][]; /** Lo que separa a la fila i de la j (i < j), sin achicar. */ entre: number[][]; media: number[] }>

/** Con qué se separa cada par: en `x` o en `y`, lo que ya los separe más. `null`: dos quedarían en la misma fila y columna. */
function planear(piezas: readonly Pieza[], holgura: number, sesgo: number): { x: Plan; y: Plan } | null {
  const enX = (a: Pieza, b: Pieza) => (Math.abs(a.px - b.px) / (a.pw + b.pw)) * sesgo >= Math.abs(a.py - b.py) / (a.ph + b.ph)
  const plan = (eje: Eje, toca: (a: Pieza, b: Pieza) => boolean): Plan | null => {
    const filas = enFilas(piezas, eje, holgura)
    if (filas.some((f) => f.some((a, i) => f.some((b, j) => i < j && toca(a, b))))) return null
    const entre = filas.map((f, i) =>
      filas.map((g, j) => {
        let min = 0
        if (i < j) for (const a of f) for (const b of g) if (toca(a, b)) min = Math.max(min, (eje.medida(a) + eje.medida(b)) / 2 + HUECO)
        return min
      }),
    )
    return { filas, entre, media: filas.map((f) => Math.max(...f.map(eje.medida)) / 2) }
  }
  const x = plan(EN_X, enX)
  const y = plan(EN_Y, (a, b) => !enX(a, b))
  return x && y && { x, y }
}

/** Lo más a la izquierda (o arriba) que puede ir cada fila, con todo achicado por `f`. */
function apretadas({ filas, entre, media }: Plan, desde: number, f: number): number[] {
  const pos: number[] = []
  for (let j = 0; j < filas.length; j++) {
    let p = desde + media[j] * f
    for (let i = 0; i < j; i++) p = Math.max(p, pos[i] + entre[i][j] * f)
    pos.push(p)
  }
  return pos
}
const cabe = (plan: Plan, desde: number, hasta: number, f: number) => apretadas(plan, desde, f).every((p, i) => p + plan.media[i] * f <= hasta + 1e-9)

/** Dónde queda cada fila: su sitio a escala, empujada lo justo para no encimarse ni salirse, y el conjunto al centro. */
function colocar({ filas, entre, media }: Plan, eje: Eje, desde: number, hasta: number, f: number): number[] {
  const todas = filas.flat()
  const [min, max] = [Math.min(...todas.map((p) => eje.centro(p) - eje.puntos(p) / 2)), Math.max(...todas.map((p) => eje.centro(p) + eje.puntos(p) / 2))]
  const escala = Math.min(ESCALA_MAX, (hasta - desde) / Math.max(1, max - min))
  const inicio = (desde + hasta - (max - min) * escala) / 2
  const pos = filas.map((fila) => inicio + (fila.reduce((s, p) => s + eje.centro(p), 0) / fila.length - min) * escala)
  for (let j = 0; j < pos.length; j++) {
    pos[j] = Math.max(pos[j], desde + media[j] * f)
    for (let i = 0; i < j; i++) pos[j] = Math.max(pos[j], pos[i] + entre[i][j] * f)
  }
  for (let i = pos.length - 1; i >= 0; i--) {
    pos[i] = Math.min(pos[i], hasta - media[i] * f)
    for (let j = i + 1; j < pos.length; j++) pos[i] = Math.min(pos[i], pos[j] - entre[i][j] * f)
  }
  // Lo que sobre a los lados, parejo.
  const izquierda = Math.min(...pos.map((p, i) => p - media[i] * f - desde))
  const derecha = Math.min(...pos.map((p, i) => hasta - media[i] * f - p))
  return pos.map((p) => p + (derecha - izquierda) / 2)
}

// ─── Una zona ───────────────────────────────────────────────────────────────

type Solucion = Readonly<{ f: number; x: Plan; y: Plan }>

/**
 * Las maneras de separarlas, de la más ordenada a la más suelta: la primera en la que quepan enteras, o la que menos las
 * achique. Con holgura -1 cada mesa va por su cuenta: ésa siempre tiene salida, estén como estén.
 */
const MANERAS = [EN_LINEA, 0, -1].flatMap((holgura) => [1, 0.7, 1.45, 0.45, 2.2].map((sesgo) => ({ holgura, sesgo })))

function resolver(piezas: readonly Pieza[], r: Region): Solucion {
  let mejor: Solucion | null = null
  for (const { holgura, sesgo } of MANERAS) {
    const planes = planear(piezas, holgura, sesgo)
    if (!planes) continue
    const bien = (f: number) => cabe(planes.x, r.x0, r.x1, f) && cabe(planes.y, r.y0, r.y1, f)
    if (bien(1)) return { f: 1, ...planes }
    let [si, no] = [0, 1]
    for (let k = 0; k < 14; k++) {
      const f = (si + no) / 2
      if (bien(f)) si = f
      else no = f
    }
    if (!mejor || si > mejor.f + 0.01) mejor = { f: si, ...planes }
  }
  return mejor!
}

/** Las que están en el mismo punto se reparten en cuadro desde ahí, por número: nadie las ha acomodado todavía. */
function desapilar(piezas: readonly Pieza[]): Pieza[] {
  const montones = new Map<string, Pieza[]>()
  for (const p of [...piezas].sort((a, b) => a.n - b.n)) {
    const k = `${p.zona}:${Math.round(p.px / 8)}:${Math.round(p.py / 8)}`
    montones.set(k, [...(montones.get(k) ?? []), p])
  }
  return [...montones.values()].flatMap((m) => {
    const lado = Math.ceil(Math.sqrt(m.length))
    return m.map((p, i) => (m.length === 1 ? p : { ...p, px: m[0].px + (i % lado) * REPARTO, py: m[0].py + Math.floor(i / lado) * REPARTO }))
  })
}

const redondo = (x: number) => Math.round(x * 100) / 100

/** Acomoda todas las mesas del salón. Las tres zonas se achican igual: una mesa de cuatro mide lo mismo en todas. */
export function acomodar(crudas: readonly Pieza[]): ReadonlyMap<number, Lugar> {
  const piezas = desapilar(crudas)
  const hay = new Set(piezas.map((p) => p.zona))
  const de = (z: Zona) => piezas.filter((p) => p.zona === z)
  let mejor: { f: number; regiones: Regiones; zonas: [Zona, Solucion][] } | null = null
  for (const barra of hay.has('barra') ? BARRAS : [BARRAS[0]]) {
    const rs = regiones(hay, barra)
    const zonas = [...hay].map((z): [Zona, Solucion] => [z, resolver(de(z), rs[z]!)])
    const f = Math.min(1, ...zonas.map(([, s]) => s.f))
    if (!mejor || f > mejor.f + 0.02) mejor = { f, regiones: rs, zonas }
    if (mejor.f === 1) break
  }
  const { f, regiones: rs, zonas } = mejor!
  const lugares = new Map<number, Lugar>()
  for (const [z, { x, y }] of zonas) {
    const r = rs[z]!
    const enX = colocar(x, EN_X, r.x0, r.x1, f)
    const enY = colocar(y, EN_Y, r.y0, r.y1, f)
    const fila = new Map(y.filas.flatMap((g, i) => g.map((p) => [p.n, enY[i]] as const)))
    x.filas.forEach((g, i) => g.forEach((p) => lugares.set(p.n, { x: redondo(enX[i]), y: redondo(fila.get(p.n)!), w: redondo(p.w * f), h: redondo(p.h * f) })))
  }
  return lugares
}

/** Para las pruebas: ninguna fuera del plano ni encima de otra. */
export const dentro = (l: Lugar) => l.x - l.w / 2 >= 0 && l.x + l.w / 2 <= PLANO.ancho && l.y - l.h / 2 >= 0 && l.y + l.h / 2 <= PLANO.alto
export const encimadas = (a: Lugar, b: Lugar) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2
