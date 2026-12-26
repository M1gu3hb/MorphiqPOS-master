import type { MesaDelSalon, Salon as SalonDelMotor } from '@morphiqpos/contracts'

import { nuevaMesa, ORILLA, PASILLO, PASO, sinPasillo, type Mesa, type Region } from './acomodo'
import { ALTO, ALTO_MINIMO, BARRA, caerEn, delServidor, dentro, lugares, mapaDe, type Mapa, type Pestana, type Salon, type Seccion } from './mapa'

// EL MAPA QUE GUARDA EL SERVIDOR, COMO LO DIBUJA LA PANTALLA. Allá están los pisos, las zonas y el lugar de cada mesa; no está
// cuánto crece el plano ni cuál sección es la barra, y eso sale de lo que ocupan sus mesas y de cómo se llama. Una mesa que
// nadie ha acomodado aquí (la dio de alta el sistema de antes) toma el lugar que ya tenía en la pantalla. Con lo mismo,
// siempre da lo mismo: así todos los aparatos ven el mismo plano.

export type Propios = Readonly<{
  /** El piso y la sección de un negocio que todavía no tiene: se guardan con el primer cambio. */
  piso: string
  seccion: string
  /** El lugar que «quién atiende» le da a quien la tiene de fijo, o a nadie. */
  atiende: (m: MesaDelSalon) => number
}>
type Como = Propios & Readonly<{ /** Dónde se veía cada mesa sin acomodar, por su id. */ vistas: ReadonlyMap<string, Mesa>; esBarra: (nombre: string) => boolean }>

/** Lo guardado va con dos decimales. */
const JUSTO = 0.02
const holgada = (r: Region): Region => ({ x0: r.x0 - JUSTO, y0: r.y0 - JUSTO, x1: r.x1 + JUSTO, y1: r.y1 + JUSTO })
const alPasoDe = (v: number) => Math.ceil(v / PASO) * PASO

/** Cuánto más honda que sus mesas puede ser la barra (la hondura no se guarda; se busca). */
const FONDO_DE_MAS = 20

/** El plano más chico en que cada mesa guardada queda dentro de su sección. `null`: con esas secciones no hay cómo. */
function altoQueLeQueda(secciones: readonly Seccion[], mesas: readonly Mesa[]): { alto: number; fondo?: number } | null {
  const barra = secciones.find((x) => x.barra)
  const deBarra = mesas.filter((m) => m.zona === barra?.id)
  const abajo = (de: readonly Mesa[]) => Math.max(0, ...de.map((m) => m.y + m.h / 2))
  const suFondo = deBarra.length ? Math.max(BARRA, alPasoDe(abajo(deBarra) - Math.min(...deBarra.map((m) => m.y - m.h / 2)))) : BARRA
  const tope = Math.max(ALTO, (abajo(mesas) + ORILLA + BARRA) * Math.max(1, secciones.length))
  for (let fondo = suFondo; fondo <= (barra ? suFondo + FONDO_DE_MAS : suFondo); fondo += PASO) {
    const suyas = secciones.map((x) => (x.barra && fondo > BARRA ? { ...x, fondo } : x))
    for (let alto = ALTO; alto <= tope; alto += PASO) {
      const lugar = lugares(suyas, alto)
      const caben = secciones.every((x) => x.barra || lugar[x.id].y1 - lugar[x.id].y0 >= ALTO_MINIMO)
      if (caben && mesas.every((m) => dentro(m, holgada(lugar[m.zona])))) return { alto, ...(fondo > BARRA && { fondo }) }
    }
  }
  return null
}

/** Las que nadie ha acomodado, juntas y sin moverlas entre ellas, dentro de su sección. `null`: así no caben o quedan encimadas. */
function comoSeVeian(mesas: readonly Mesa[], r: Region): readonly Mesa[] | null {
  const corre = (desde: number, hasta: number, de: number, a: number) => Math.max(de + ORILLA - desde, Math.min(0, a - ORILLA - hasta))
  const dx = corre(Math.min(...mesas.map((m) => m.x - m.w / 2)), Math.max(...mesas.map((m) => m.x + m.w / 2)), r.x0, r.x1)
  const dy = corre(Math.min(...mesas.map((m) => m.y - m.h / 2)), Math.max(...mesas.map((m) => m.y + m.h / 2)), r.y0, r.y1)
  const puestas = mesas.map((m) => ({ ...m, x: m.x + dx, y: m.y + dy }))
  return puestas.every((m) => dentro(m, r)) && !sinPasillo(puestas, PASILLO / 2).length ? puestas : null
}

export function mapaDelMotor({ pisos = [], zonas, mesas }: SalonDelMotor, { piso, seccion, atiende, vistas, esBarra }: Como): Mapa {
  const hayPisos = pisos.length ? pisos : [{ id: piso, nombre: 'Piso 1' }]
  const hayZonas = new Set(zonas.map((z) => z.id))
  const zonaDe = (m: MesaDelSalon) => (m.zonaId !== null && hayZonas.has(m.zonaId) ? m.zonaId : seccion)
  const enPiso = (id: string | null | undefined) => (hayPisos.some((p) => p.id === id) ? id! : hayPisos[0].id)
  const secciones: Seccion[] = zonas.map((z) => ({ id: z.id, nombre: z.nombre, pestana: enPiso(z.pisoId) }))
  if (!zonas.length || mesas.some((m) => zonaDe(m) === seccion)) secciones.unshift({ id: seccion, nombre: 'Salón', pestana: hayPisos[0].id })

  const una = (m: MesaDelSalon): Mesa => {
    if (m.acomodo) return { ...delServidor({ ...m, acomodo: m.acomodo }, atiende(m)), zona: zonaDe(m), estado: 'libre', comensales: 0, minutos: 0, consumo: 0 }
    const v = vistas.get(m.id)
    const nueva = nuevaMesa(m.numero, zonaDe(m), v?.forma ?? 'redonda', Math.max(1, m.capacidad), v?.x, v?.y)
    return { ...nueva, id: m.id, mesero: atiende(m), ...(m.nombre !== null && { nombre: m.nombre }) }
  }
  const todas = mesas.map((m) => ({ mesa: una(m), guardada: !!m.acomodo }))

  const pestanas: Pestana[] = []
  const puestas: Mesa[] = []
  const sueltas: Mesa[] = []
  const suyasDe = new Map<string, readonly Seccion[]>()
  for (const p of hayPisos) {
    const suyas = secciones.filter((x) => x.pestana === p.id)
    if (!suyas.length) continue // Un piso sin secciones no tiene qué enseñar.
    const [guardadas, nuevas] = [true, false].map((g) => todas.filter((t) => t.guardada === g && suyas.some((x) => x.id === t.mesa.zona)).map((t) => t.mesa))
    const barra = suyas.find((x) => esBarra(x.nombre))
    const conBarra = suyas.map((x) => (x === barra ? { ...x, barra: true } : x))
    // La barra es barra si está con otra sección; sola ocupa todo, como cualquiera. Si así sus mesas no caben, al revés.
    const formas = suyas.length > 1 ? [conBarra, suyas] : [suyas, conBarra]
    const [como, cabe] = formas.map((x) => [x, altoQueLeQueda(x, guardadas)] as const).find(([, y]) => y) ?? [formas[0], null]
    const { alto, fondo } = cabe ?? { alto: ALTO }
    const quedan = como.map((x) => (x.barra && fondo !== undefined ? { ...x, fondo } : x))
    pestanas.push({ id: p.id, nombre: p.nombre, alto })
    suyasDe.set(p.id, quedan)
    const lugar = lugares(quedan, alto)
    for (const m of guardadas) (dentro(m, holgada(lugar[m.zona])) ? puestas : sueltas).push(m)
    for (const x of quedan) {
      const deEsa = nuevas.filter((m) => m.zona === x.id)
      const juntas = deEsa.length && !guardadas.some((m) => m.zona === x.id) ? comoSeVeian(deEsa, lugar[x.id]) : null
      ;(juntas ? puestas : sueltas).push(...(juntas ?? deEsa))
    }
  }
  const salon: Salon = { pestanas, secciones: secciones.flatMap((x) => suyasDe.get(x.pestana)?.find((y) => y.id === x.id) ?? []), mesas: puestas }
  // Las que no tenían dónde caen solas, en el orden en que se leían.
  const lleno = [...sueltas].sort((a, b) => a.y - b.y || a.x - b.x || a.n - b.n).reduce((s, m) => caerEn(s, m, m.zona), salon)
  return mapaDe({ ...lleno, mesas: [...lleno.mesas].sort((a, b) => a.n - b.n) })
}
