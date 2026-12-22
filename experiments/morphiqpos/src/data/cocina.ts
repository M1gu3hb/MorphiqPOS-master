import type { Fase } from '~/site/idavuelta'

import { COMANDA_EJEMPLO, MESA_EJEMPLO, opcionesDe, platillo, resumenDe, type Categoria, type Linea, type Opciones } from './menu'
import { COCINA } from './restaurante'
import { meseroDe } from './salon'

// La cocina de ejemplo de MorphiqPOS: tres estaciones y las comandas que están en curso a las 19:40.

export type Estacion = 'brasa' | 'linea' | 'barra'

export const ESTACIONES: Record<Estacion, { nombre: string }> = {
  brasa: { nombre: 'Brasa' },
  linea: { nombre: 'Línea' },
  barra: { nombre: 'Barra' },
}

const DE: Record<Categoria, Estacion> = { entradas: 'linea', brasa: 'brasa', mar: 'linea', tacos: 'brasa', postres: 'linea', bebidas: 'barra' }

export const estacionDe = (platilloId: string) => DE[platillo(platilloId).categoria]

export type Pieza = {
  id: string
  platillo: string
  cantidad: number
  /** Lo que cocina tiene que leer: término, sin cebolla, la nota del mesero. */
  detalle: string
  hecha: boolean
  /** Cuántas de estas se cancelaron después de mandarlas: cocina lo ve tachado, con su aviso. */
  canceladas?: number
}

/** Por qué una comanda no llegó (o no se supo si llegó): este aparato no tiene red, o cocina no contestó a tiempo. */
export type FalloEnvio = 'sinConexion' | 'sinRespuesta'

export type Comanda = {
  /** Su id es lo que evita duplicarla: reintentar manda esta misma comanda, no otra. */
  id: string
  mesa: number
  /** Quien la mandó (índice en MESEROS). */
  mesero: number
  /** Cuándo la mandó el mesero, en ms de reloj: desde ahí corre su tiempo. */
  entro: number
  piezas: readonly Pieza[]
  /** La ida, vista desde quien la mandó: va en camino, o no se supo si llegó. Al confirmarse se quita. */
  envio?: { fase: 'enviando' | 'fallo'; intento: number; fallo?: FalloEnvio }
  /** Llegó a cocina (aunque su respuesta se haya perdido: entonces `envio` sigue en fallo). */
  llego?: number
  /** Al reintentar, cocina ya la tenía: no se duplicó. */
  yaEstaba?: boolean
  /** Cuándo lo supo quien la mandó: volvió la respuesta de cocina. */
  supo?: number
  /** Alguien en cocina la tomó. */
  vista?: number
  /** Cuándo salió de cocina: está en el pase, lista para servir. Sin esto, sigue en curso. */
  salio?: number
  /** El mesero ya la llevó a la mesa. */
  servida?: number
  /** Se mandó desde este aparato: quien la mandó es quien la sigue y la sirve. */
  propia?: boolean
}

/** La ida y vuelta de una comanda, como la ve quien la mandó (site/idavuelta.ts). */
export const faseDeComanda = (c: Comanda): Fase => (c.envio ? c.envio.fase : c.salio ? 'listo' : c.vista ? 'encurso' : 'recibido')
/** Está en cocina y no ha salido: lo que cuenta la pantalla de Cocina. */
export const enCocina = (c: Comanda) => c.llego !== undefined && !c.salio
/** Llegó y nadie la ha tomado. */
export const esNueva = (c: Comanda) => enCocina(c) && !c.vista
/** Todavía le importa a quien la mandó: va en camino, se cocina o espera en el pase. */
export const pendiente = (c: Comanda) => !c.servida
export const hechasDe = (c: Comanda) => c.piezas.filter((p) => p.hecha).length

/** Minutos: hasta `bien` va en tiempo, hasta `meta` hay que apurarse, después va atrasada. */
export const RITMO = { bien: 8, meta: COCINA.meta } as const

export type Urgencia = 'bien' | 'alerta' | 'mal'

export const urgenciaDe = (segundos: number): Urgencia => (segundos >= RITMO.meta * 60 ? 'mal' : segundos >= RITMO.bien * 60 ? 'alerta' : 'bien')

/** «11:40» a partir de segundos. */
export const reloj = (segundos: number) => `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(Math.floor(segundos % 60)).padStart(2, '0')}`

type Receta = [platillo: string, cantidad: number, opciones?: Opciones, nota?: string, hecha?: boolean]

/** El id de la ronda número `k` de una mesa. Se sabe antes de mandarla: así la comanda en pantalla ya es la misma pieza. */
export const idDeRonda = (mesa: number, k: number) => `r${mesa}.${k}`

/** Una comanda que ya está en cocina desde hace `haceSegundos`; `tomada`, si alguien ya la empezó. */
export function comandaDe(mesa: number, haceSegundos: number, recetas: readonly Receta[], { id = idDeRonda(mesa, 1), tomada = true }: { id?: string; tomada?: boolean } = {}): Comanda {
  const entro = Date.now() - haceSegundos * 1000
  return {
    id,
    mesa,
    mesero: meseroDe(mesa),
    entro,
    llego: entro + 900,
    vista: tomada ? entro + Math.min(20, haceSegundos / 2) * 1000 : undefined,
    piezas: recetas.map(([plat, cantidad, opciones, nota, hecha], k) => ({
      id: `${id}-${k}`,
      platillo: plat,
      cantidad,
      detalle: resumenDe({ platillo: plat, opciones: { ...opcionesDe(platillo(plat)), ...opciones }, nota }),
      hecha: !!hecha,
    })),
  }
}

/** Las piezas de cocina de unas líneas de la comanda de una mesa. */
export const piezasDeLineas = (id: string, lineas: readonly Linea[], hechas: readonly string[] = []): Pieza[] =>
  lineas.map((l) => ({ id: `${id}-${l.id}`, platillo: l.platillo, cantidad: l.cantidad, detalle: resumenDe(l), hecha: hechas.includes(l.id) }))

/** La ronda de la mesa del ejemplo de «Tomar orden»: sus mismas líneas, en cocina desde hace nueve minutos. */
export const RONDA_EJEMPLO = idDeRonda(MESA_EJEMPLO, 1)

/**
 * Lo que hay en cocina al abrir, de la más vieja a la más nueva. Cada comanda es de una mesa que espera su comida
 * (5, 10 y 18) o que ya come y pidió otra ronda (8, 12, 14 y 15): el mapa de mesas y la cocina cuentan lo mismo.
 * La de la 15 acaba de llegar y nadie la ha tomado.
 */
export const comandasIniciales = (): Comanda[] => [
  comandaDe(10, 15 * 60 + 42, [
    ['ribeye', 2, { termino: ['tres'] }, undefined, true],
    ['arrachera', 1, { termino: ['medio'], sin: ['cebolla'] }],
    ['pulpo', 1, undefined, undefined, true],
  ]),
  { ...comandaDe(MESA_EJEMPLO, 9 * 60 + 10, [], { id: RONDA_EJEMPLO }), piezas: piezasDeLineas(RONDA_EJEMPLO, COMANDA_EJEMPLO, ['e1', 'e6', 'e7']) },
  comandaDe(8, 6 * 60 + 5, [
    ['aguachile', 2],
    ['tostada', 2, { sin: ['cebolla'] }],
    ['pescado', 1, { picante: ['suave'] }, 'Alergia a la nuez'],
  ]),
  comandaDe(18, 5 * 60 + 5, [
    ['tuetano', 1, { extras: ['tortillas'] }],
    ['pollo', 1, { picante: ['bravo'] }],
    ['mezcal', 2, undefined, undefined, true],
  ]),
  comandaDe(14, 3 * 60 + 30, [
    ['esquites', 2],
    ['sopa', 1, { sin: ['lacteos'] }],
    ['margarita', 2, undefined, undefined, true],
  ]),
  comandaDe(12, 72, [
    ['flan', 2],
    ['churros', 1],
    ['cafe', 3],
  ]),
  comandaDe(
    15,
    20,
    [
      ['taco-ribeye', 2],
      ['taco-lechon', 1, { picante: ['bravo'] }],
      ['cerveza', 3, undefined, 'Dos IPA y una stout'],
    ],
    { tomada: false },
  ),
]

/**
 * Lo que mandan los otros meseros mientras Cocina está abierta: las dos mesas que aún no pedían (6 y 21) y otra ronda
 * de dos que ya comen.
 */
export const LLEGADAS: readonly { mesa: number; recetas: readonly Receta[] }[] = [
  { mesa: 6, recetas: [['queso', 1, { extras: ['aguacate'] }], ['taco-camaron', 2], ['jamaica', 2]] },
  { mesa: 21, recetas: [['betabel', 1], ['ribeye', 1, { termino: ['rojo'] }], ['cerveza', 2]] },
  { mesa: 1, recetas: [['nieve', 2], ['cafe', 2]] },
  { mesa: 12, recetas: [['taco-hongos', 3], ['guacamole', 1, { picante: ['suave'] }], ['margarita', 1]] },
]
