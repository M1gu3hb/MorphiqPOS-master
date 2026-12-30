import { estacionDe } from '~/site/estaciones'
import type { Fase } from '~/site/idavuelta'

import { cuentaDe, lineasDeCuenta, PEDIDOS, type Pedido } from './llevar'
import { COMANDA_EJEMPLO, GRUPOS, MESA_EJEMPLO, opcionesDe, platillo, resumenDe, type Linea, type Opciones } from './menu'
import { deMuestra, MENU, opcionesDeMuestra } from './menus'
import { meseroDe } from './salon'

// La cocina de ejemplo de MorphiqPOS: las comandas que están en curso a las 19:40. Sus estaciones y sus minutos son los de
// Configuración → Cocina (site/estaciones.ts).

export type Pieza = {
  id: string
  platillo: string
  cantidad: number
  /** Lo que cocina tiene que leer: término, sin cebolla, la nota del mesero. */
  detalle: string
  hecha: boolean
  /** Quién la prepara. Se decide al mandarla: mover la carta de estación vale desde la próxima comanda. */
  estacion: string
  /** Cuántas de estas se cancelaron después de mandarlas: cocina lo ve tachado, con su aviso. */
  canceladas?: number
  /** En cocina ya vieron que se canceló: deja de estorbar. */
  enterada?: boolean
  // ── Sólo con el motor: su carta no es la de aquí, así que el platillo llega con lo suyo. ──
  nombre?: string
  /** Los que dicen lo mismo se preparan juntos. Nulo: éste va solo. */
  igualA?: string | null
  /** Minutos que suele tardar. Nulo: no se sabe. */
  tarda?: number | null
  /** Quién lo quitó de la cuenta. */
  quito?: string
  /** Su estación ya lo tomó. */
  empezada?: boolean
  /** La línea de la comanda de la que salió, si la cuenta se está viendo aquí. */
  linea?: string
}

/** Cómo se llama en la carta. */
export const nombreDePieza = (p: Pick<Pieza, 'nombre' | 'platillo'>) => p.nombre ?? platillo(p.platillo).nombre
/** Lo canceló quien atiende y en cocina nadie se ha dado por enterado. */
export const porVer = (p: Pieza) => p.cantidad === 0 && !!p.canceladas && !p.enterada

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
  /** Salió al cobrar: la mesa paga y se queda esperándola. Cocina la termina igual. */
  alCobrar?: true
  // ── Sólo con el motor ──
  /** El id de su cuenta: con él se mueven sus platillos. */
  cuenta?: string
  /** Quien la atiende, en corto. Cocina no recibe la lista del equipo. */
  atiende?: string
  /** Es para llevar: a nombre de quién y para qué hora. */
  bolsa?: Pedido
  /** No es de una mesa ni para llevar. */
  lugar?: string
  /** Ya estaba al abrir esta pantalla: no acaba de llegar. */
  deAntes?: true
  /** Salió, pero trae algo cancelado que nadie en cocina ha visto: ahí se queda hasta que lo vean. */
  porVer?: true
}

/** La ida y vuelta de una comanda, como la ve quien la mandó (site/idavuelta.ts). */
export const faseDeComanda = (c: Comanda): Fase => (c.envio ? c.envio.fase : c.salio ? 'listo' : c.vista ? 'encurso' : 'recibido')
/** Está en cocina y no ha salido: lo que cuenta la pantalla de Cocina. */
export const enCocina = (c: Comanda) => c.llego !== undefined && (!c.salio || !!c.porVer)
/** Llegó y nadie la ha tomado. */
export const esNueva = (c: Comanda) => enCocina(c) && !c.vista
/** Todavía le importa a quien la mandó: va en camino, se cocina o espera en el pase. */
export const pendiente = (c: Comanda) => !c.servida
export const hechasDe = (c: Comanda) => c.piezas.filter((p) => p.hecha).length
/** De cuántas. Lo cancelado que nadie va a hacer no cuenta. */
export const porHacerDe = (c: Comanda) => c.piezas.filter((p) => p.hecha || p.cantidad > 0).length
/** De qué línea de la comanda es esa pieza. */
export const lineaDePieza = (c: Comanda, p: Pieza) => p.linea ?? p.id.slice(c.id.length + 1)

export type Urgencia = 'bien' | 'alerta' | 'mal'

/** Hasta el ámbar va en tiempo, hasta el rojo hay que apurarse, después va atrasada. */
export const urgenciaDe = (segundos: number, { ambar, roja }: { ambar: number; roja: number }): Urgencia => (segundos >= roja * 60 ? 'mal' : segundos >= ambar * 60 ? 'alerta' : 'bien')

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
    piezas: recetas.map(([deFabrica, cantidad, opciones, nota, hecha], k) => {
      const plat = deMuestra(deFabrica)
      const suyas = opcionesDeMuestra(platillo(plat), opciones, GRUPOS)
      return {
        id: `${id}-${k}`,
        platillo: plat,
        cantidad,
        detalle: resumenDe({ platillo: plat, opciones: { ...opcionesDe(platillo(plat)), ...suyas }, nota }),
        hecha: !!hecha,
        estacion: estacionDe(plat),
      }
    }),
  }
}

/** Las piezas de cocina de unas líneas de la comanda de una mesa. */
export const piezasDeLineas = (id: string, lineas: readonly Linea[], hechas: readonly string[] = []): Pieza[] =>
  lineas.map((l) => ({ id: `${id}-${l.id}`, platillo: l.platillo, cantidad: l.cantidad, detalle: resumenDe(l), hecha: hechas.includes(l.id), estacion: estacionDe(l.platillo) }))

/** La ronda de la mesa del ejemplo de «Tomar orden»: sus mismas líneas, en cocina desde hace nueve minutos. */
export const RONDA_EJEMPLO = idDeRonda(MESA_EJEMPLO, 1)

/**
 * Lo que hay en cocina al abrir, de la más vieja a la más nueva. Cada comanda es de una mesa que espera su comida
 * (5, 10 y 18) o que ya come y pidió otra ronda (8, 12, 14 y 15): el mapa de mesas y la cocina cuentan lo mismo.
 * La de la 15 acaba de llegar y nadie la ha tomado.
 */
export const comandasIniciales = (): Comanda[] => [...deMesas(), ...deLlevar()]

/** Las bolsas que aún se cocinan, revueltas con las mesas: es la misma cocina. */
const HACE: Record<number, number> = { 10: 11 * 60 + 20, 11: 7 * 60 + 25, 12: 5 * 60 + 40, 13: 34, 14: 12 }
const deLlevar = (): Comanda[] =>
  PEDIDOS.filter((p) => HACE[p.numero] && p.lineas.some((l) => !l.lista)).map((p) => {
    const c = comandaDe(cuentaDe(p), HACE[p.numero]!, [], { tomada: p.numero < 13 })
    const lineas = lineasDeCuenta(p)
    return { ...c, piezas: piezasDeLineas(c.id, lineas, lineas.filter((_, i) => p.lineas[i].lista).map((l) => l.id)) }
  })

const deMesas = (): Comanda[] => [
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
      ['cerveza', 3, undefined, MENU ? 'Van primero' : 'Dos IPA y una stout'],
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
