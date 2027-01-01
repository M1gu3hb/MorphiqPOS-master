import { miles } from '../cara/palabras'
import { canjeables, type Avance, type PremioPublico } from '../datos/vista'
import { unPremio } from '../textos'

// DE UN VISTAZO: qué tengo, qué me falta y qué gano. El camino reparte los premios parejo (dos cercanos no se enciman) y mide entre
// uno y otro lo andado.

export type Estado = 'ya' | 'sigue' | 'lejos' | 'dado'
export type EnCamino = Readonly<{ premio: PremioPublico; /** En centésimos del ancho. */ x: number; estado: Estado; grande: boolean }>
export type Camino = Readonly<{ premios: readonly EnCamino[]; va: number; /** Una por visita; con puntos no hay. */ pasos: readonly Readonly<{ x: number; lleno: boolean }>[] }>

const lugares = (n: number): readonly number[] => (n === 1 ? [70] : n === 2 ? [28, 75] : Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * 100))
const redondo = (v: number) => Math.round(v * 100) / 100

export function caminoDe(a: Avance): Camino {
  const xs = lugares(a.premios.length)
  const aqui = (v: number) => {
    const i = a.premios.findIndex((p) => p.en >= v)
    if (i < 0) return xs.at(-1) ?? 0
    const [de, x0] = i ? [a.premios[i - 1].en, xs[i - 1]] : [0, 0]
    return redondo(x0 + ((v - de) / (a.premios[i].en - de)) * (xs[i] - x0))
  }
  const suyos = new Set(canjeables(a).map((x) => x.premio.id))
  const estado = (id: string): Estado => (suyos.has(id) ? 'ya' : a.entregados?.includes(id) ? 'dado' : a.sigue?.premio.id === id ? 'sigue' : 'lejos')
  const grande = a.premios.filter((p) => suyos.has(p.id)).at(-1)?.id ?? a.sigue?.premio.id ?? a.premios.at(-1)?.id
  const saldo = Math.max(0, a.saldo)
  return {
    premios: a.premios.map((premio, i) => ({ premio, x: redondo(xs[i]), estado: estado(premio.id), grande: premio.id === grande })),
    va: saldo ? aqui(saldo) : 0,
    pasos: a.como === 'visitas' && a.premios.length ? Array.from({ length: a.cuantas }, (_, i) => ({ x: aqui(i + 1), lleno: i < saldo })) : [],
  }
}

const mayuscula = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1)
/** Lo primero que se lee. */
export function enGrande(a: Avance): Readonly<{ titulo: string; debajo: string }> {
  const listos = canjeables(a)
  const suyos = listos.map((x) => x.premio)
  const unidad = (n: number) => (a.como === 'visitas' ? (n === 1 ? 'visita' : 'visitas') : n === 1 ? 'punto' : 'puntos')
  // Los que se ganó antes (con visitas) ya son suyos; con los puntos, escoge en qué gastarlos.
  if (a.como === 'puntos' && listos.length > a.ganados.length) return { titulo: 'Ya te alcanza', debajo: `${mayuscula(unPremio(suyos.at(-1)!))}. Pide tu premio al pagar.` }
  if (suyos.length > 2) return { titulo: 'Ya son tuyos', debajo: `${suyos.length} premios. Pídelos al pagar.` }
  if (suyos.length === 2) return { titulo: 'Ya son tuyos', debajo: `${mayuscula(unPremio(suyos[0]))} y ${unPremio(suyos[1])}. Pídelos al pagar.` }
  if (suyos.length) return { titulo: 'Ya ganaste', debajo: `${mayuscula(unPremio(suyos[0]))}. Pide tu premio al pagar.` }
  if (!a.sigue) return { titulo: `Llevas ${miles(a.saldo)}`, debajo: unidad(a.saldo) }
  const { falta, premio } = a.sigue
  return { titulo: `Te ${falta === 1 ? 'falta' : 'faltan'} ${miles(falta)}`, debajo: `${unidad(falta)} para ${unPremio(premio)}` }
}
