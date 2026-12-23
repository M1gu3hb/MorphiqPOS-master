import { SALON_INICIAL } from '~/data/salon'

import { acomodar, anadir, girar, jalar, moverSilla, nuevaMesa, soltar, type Guias, type Mesa } from './acomodo'
import { ALTO, deLaPestana, sacar, siguiente, type Salon } from './salon'

// P06 · Los casos de las imágenes. Cada uno sale de las mismas cuentas que usa la pantalla, no de posiciones a mano.

/** Lo que se tiene en el dedo: la mesa va suelta en (x, y) y su huella espera donde caerá. */
export type Gesto = { tipo: 'mueve'; n: number; x: number; y: number; guias: Guias } | { tipo: 'crece'; n: number; de: Mesa } | { tipo: 'silla'; n: number; de: number; a: number } | { tipo: 'saca'; id: string } | { tipo: 'junta'; id: string }
export type Dedo = { en: string; dx?: number; dy?: number }
export type Caso = {
  salon: Salon
  /** Cómo estaba antes del último cambio: a eso vuelve «Deshacer». */
  antes?: Salon
  pestana: string
  elegida?: number
  seccion?: string
  gesto?: Gesto
  dedo?: Dedo
  /** De dónde se recorrieron las demás. */
  rastro?: readonly Mesa[]
  escribe?: { texto: string; choca?: number }
  nombraPestana?: boolean
  quitada?: string
  red?: 'sin' | 'fallo'
  carga?: boolean
  reglas?: boolean
}

const uno: Salon = {
  pestanas: [{ id: 'p1', nombre: 'Piso 1', alto: ALTO }],
  secciones: [
    { id: 'salon', nombre: 'Salón', pestana: 'p1' },
    { id: 'terraza', nombre: 'Terraza', pestana: 'p1' },
    { id: 'barra', nombre: 'Barra', pestana: 'p1', barra: true },
  ],
  mesas: SALON_INICIAL,
}

const enFilas = (zona: string, desde: number, filas: readonly (readonly [number, readonly (readonly ['redonda' | 'cuadrada' | 'larga', number, number])[]])[]) => {
  let n = desde
  return filas.flatMap(([y, f]) => f.map(([forma, sillas, x]) => nuevaMesa(n++, zona, forma, sillas, x, y)))
}
const vive = (m: Mesa, estado: Mesa['estado'], comensales: number, minutos: number): Mesa => ({ ...m, estado, comensales, minutos, consumo: comensales * 310, mesero: m.n % 5 })
const arriba = enFilas('piso2', 23, [
  [11, [['larga', 8, 16], ['larga', 8, 44], ['cuadrada', 4, 68], ['cuadrada', 4, 86]]],
  [31, [['redonda', 4, 13], ['redonda', 4, 31], ['redonda', 4, 49.5], ['redonda', 4, 68], ['redonda', 4, 86]]],
  [51, [['larga', 6, 16], ['larga', 6, 44], ['redonda', 2, 68], ['redonda', 2, 86]]],
]).map((m) => (m.n === 23 ? vive(m, 'comiendo', 7, 48) : m.n === 28 ? vive(m, 'comiendo', 4, 33) : m.n === 30 ? vive(m, 'llamando', 3, 41) : m.n === 25 ? vive(m, 'sentada', 2, 5) : m))
const balcon = enFilas('balcon', 36, [
  [21, [['redonda', 2, 20], ['redonda', 2, 40], ['redonda', 2, 60], ['redonda', 2, 80]]],
  [41, [['redonda', 4, 20], ['redonda', 4, 40], ['redonda', 4, 60], ['redonda', 4, 80]]],
]).map((m) => (m.n === 41 ? vive(m, 'comiendo', 4, 26) : m))

const tres: Salon = {
  pestanas: [...uno.pestanas, { id: 'p2', nombre: 'Piso 2', alto: ALTO }, { id: 'p3', nombre: 'Balcón', alto: ALTO }],
  secciones: [...uno.secciones, { id: 'piso2', nombre: 'Piso 2', pestana: 'p2' }, { id: 'balcon', nombre: 'Balcón', pestana: 'p3' }],
  mesas: [...uno.mesas, ...arriba, ...balcon],
}

const conPiso2: Salon = { ...uno, pestanas: [...uno.pestanas, { id: 'p2', nombre: 'Piso 2', alto: ALTO }], secciones: [...uno.secciones, { id: 'piso2', nombre: 'Piso 2', pestana: 'p2' }] }

const lugarDe = (s: Salon, id: string) => deLaPestana(s, s.secciones.find((x) => x.id === id)!.pestana).lugar[id]
const cambia = (s: Salon, n: number, f: (m: Mesa) => Mesa): Salon => ({ ...s, mesas: s.mesas.map((m) => (m.n === n ? f(m) : m)) })

export function anadirEn(s: Salon, zona: string): Salon {
  const r = lugarDe(s, zona)
  const { mesas, crece } = anadir(s.mesas, zona, siguiente(s.mesas), r)
  if (!crece) return { ...s, mesas }
  const sec = s.secciones.find((x) => x.id === zona)!
  // El plano crece hacia abajo, y lo que estaba debajo (la barra) baja con él.
  return { ...s, pestanas: s.pestanas.map((p) => (p.id === sec.pestana ? { ...p, alto: p.alto + crece } : p)), mesas: mesas.map((m) => (s.secciones.some((x) => x.id === m.zona && x.barra && x.pestana === sec.pestana && x.id !== zona) ? { ...m, y: m.y + crece } : m)) }
}

const veces = (s: Salon, zona: string, n: number): Salon => (n ? veces(anadirEn(s, zona), zona, n - 1) : s)

// Un salón que se fue desacomodando con los meses: las mismas mesas, cada una por su lado.
const CORRIDAS: Record<number, [number, number]> = { 1: [-1, 1.5], 2: [1.5, -1], 3: [1, 3], 4: [2, -1.5], 5: [2, -2], 6: [-0.5, 3.5], 7: [1.5, -1.5], 8: [2.5, 3], 9: [-1, -3.5], 10: [3, 2.5], 11: [1.5, -2.5] }
const chueco: Salon = { ...uno, mesas: uno.mesas.map((m) => (CORRIDAS[m.n] ? { ...m, x: m.x + CORRIDAS[m.n][0], y: m.y + CORRIDAS[m.n][1] } : m)) }

const arrastra = (s: Salon, n: number, x: number, y: number, zona: string) => soltar(s.mesas, n, x, y, lugarDe(s, zona), zona)

const muchas = (): Salon => {
  const s = veces(veces(uno, 'salon', 8), 'terraza', 3)
  const nombres: Record<number, string> = { 4: 'La del rincón', 13: 'Terraza 3', 9: 'Ventana', 26: 'Cumpleaños', 17: 'Junto a la fuente' }
  return {
    ...s,
    pestanas: [{ ...s.pestanas[0], nombre: 'Planta baja' }, { id: 'p2', nombre: 'Terraza de arriba', alto: ALTO }, { id: 'p3', nombre: 'Balcón', alto: ALTO }, { id: 'p4', nombre: 'Jardín', alto: ALTO }, { id: 'p5', nombre: 'Cava', alto: ALTO }],
    mesas: s.mesas.map((m) => (nombres[m.n] ? { ...m, nombre: nombres[m.n] } : m)),
  }
}

function caso(id: string): Caso {
  const p1 = { pestana: 'p1' }
  if (/^anade[0-3]$/.test(id)) {
    const n = Number(id.at(-1))
    return { salon: veces(uno, 'salon', n), antes: n ? veces(uno, 'salon', n - 1) : undefined, ...p1, elegida: n ? 22 + n : undefined, dedo: n ? { en: '.sl-anade', dx: 104, dy: 8 } : undefined }
  }
  switch (id) {
    case 'uno':
      return { salon: uno, ...p1 }
    case 'secciones':
      return { salon: tres, ...p1 }
    case 'reglas':
      return { salon: tres, ...p1, reglas: true }
    case 'seccion':
      return { salon: tres, ...p1, seccion: 'terraza' }
    case 'chueco':
      return { salon: chueco, ...p1, dedo: { en: '.sl-acomoda', dx: 48, dy: 14 } }
    case 'acomoda':
      return { salon: { ...chueco, mesas: ['salon', 'terraza', 'barra'].reduce<readonly Mesa[]>((m, z) => acomodar(m, z, lugarDe(chueco, z)), chueco.mesas) }, antes: chueco, ...p1 }
    case 'mueve': {
      const s = arrastra(uno, 4, 12.4, 39.3, 'salon')
      return { salon: { ...uno, mesas: s.mesas }, ...p1, elegida: 4, rastro: uno.mesas, gesto: { tipo: 'mueve', n: 4, x: 15.5, y: 41.5, guias: s.guias }, dedo: { en: '.sl-suelta', dx: 15, dy: 22 } }
    }
    case 'forma': {
      const empezado: Salon = { ...conPiso2, mesas: [...uno.mesas, nuevaMesa(23, 'piso2', 'larga', 6, 14, 12), nuevaMesa(24, 'piso2', 'larga', 6, 40, 12), nuevaMesa(25, 'piso2', 'redonda', 4, 14, 32), nuevaMesa(26, 'piso2', 'cuadrada', 4)] }
      const s = arrastra(empezado, 26, 39, 31, 'piso2')
      return { salon: { ...empezado, mesas: s.mesas }, pestana: 'p2', elegida: 26, gesto: { tipo: 'mueve', n: 26, x: 46, y: 37, guias: s.guias }, dedo: { en: '.sl-suelta', dx: 22, dy: 26 } }
    }
    case 'crece': {
      const de = uno.mesas.find((m) => m.n === 9)!
      return { salon: { ...uno, mesas: jalar(uno.mesas, 9, 13.2, 13.4, lugarDe(uno, 'salon')) }, ...p1, elegida: 9, rastro: uno.mesas, gesto: { tipo: 'crece', n: 9, de }, dedo: { en: '.sl-asa', dx: 13, dy: 13 } }
    }
    case 'silla':
      return { salon: cambia(uno, 7, (m) => moverSilla(m, 0, 1)), ...p1, elegida: 7, gesto: { tipo: 'silla', n: 7, de: 0, a: 1 }, dedo: { en: '.sl-silla-va', dx: 13, dy: 15 } }
    case 'pasa': {
      const s = arrastra(uno, 9, 95.5, 43, 'terraza')
      return { salon: { ...uno, mesas: s.mesas }, ...p1, elegida: 9, rastro: uno.mesas, gesto: { tipo: 'mueve', n: 9, x: 90, y: 47, guias: s.guias }, dedo: { en: '.sl-suelta', dx: 20, dy: 24 } }
    }
    case 'saca':
      return { salon: uno, ...p1, gesto: { tipo: 'saca', id: 'terraza' }, dedo: { en: '.sl-vuela', dx: 24, dy: 30 } }
    case 'sacada':
      return { salon: sacar(uno, 'terraza'), antes: uno, pestana: 'terraza' }
    case 'junta':
      return { salon: sacar(uno, 'terraza'), antes: uno, pestana: 'p1', gesto: { tipo: 'junta', id: 'terraza' }, dedo: { en: '.sl-vuela', dx: 24, dy: 30 } }
    case 'piso2':
      return { salon: conPiso2, antes: uno, pestana: 'p2', nombraPestana: true }
    case 'nombra':
      return { salon: tres, ...p1, elegida: 4, escribe: { texto: 'La del rincón' } }
    case 'repetida':
      return { salon: tres, ...p1, elegida: 9, escribe: { texto: '13', choca: 13 } }
    case 'cuenta':
      return { salon: tres, ...p1, elegida: 10 }
    case 'quitada':
      return { salon: { ...tres, mesas: tres.mesas.filter((m) => m.n !== 9) }, antes: tres, ...p1, quitada: 'Mesa 9' }
    case 'girada':
      return { salon: cambia(tres, 5, girar), antes: tres, ...p1, elegida: 5 }
    case 'sinred':
      return { salon: tres, ...p1, red: 'sin' }
    case 'nosube':
      return { salon: tres, ...p1, elegida: 9, red: 'fallo' }
    case 'carga':
      return { salon: tres, ...p1, carga: true }
    case 'muchas':
      return { salon: muchas(), antes: uno, ...p1, elegida: 26 }
    default:
      return { salon: tres, ...p1, elegida: 9 }
  }
}

const leer = () => {
  try {
    return localStorage.getItem('p06') ?? 'editor'
  } catch {
    return 'editor'
  }
}
export const NOMBRE_CASO = leer()
export const CASO: Caso = caso(NOMBRE_CASO)
/** La pantalla de Mesas de todos los días con tres pestañas. */
export const DIARIO: Salon | null = NOMBRE_CASO === 'hoy3' ? tres : null
