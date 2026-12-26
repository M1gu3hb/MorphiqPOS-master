import type { ComponentType, CSSProperties, ReactNode } from 'react'

import { aLch, contraste, deLch, type Hex } from '~/portal/colores'

import { mezcla, type ColoresDeCara } from '../colores'
import { azar } from '../formas'

// EL DIBUJO DE CADA DISEÑO. Es un SVG hecho en código que se acomoda a tres lugares: la tarjeta, la imagen ancha que va a la cartera
// del teléfono y la pared de la página del cliente. Todo va en unidades de 100 de ancho y en colores ya resueltos, sin hojas de
// estilo: así el servidor puede volverlo imagen tal cual. Lo único que ponen las hojas es el movimiento al sellar.

export type Lugar = 'tarjeta' | 'franja'
export type DeArte = Readonly<{
  /** Para que dos tarjetas en pantalla no se quiten sus luces. */
  id: string
  donde: Lugar
  w: number
  h: number
  /** En la franja, entre qué alturas queda a la vista: lo demás lo tapa la cartera. */
  util: Readonly<{ y: number; h: number }>
  c: ColoresDeCara
  /** Cuántas lleva y de cuántas. Con puntos, `n` trae fracción: la última va a medio llenar. */
  n: number
  de: number
  /** En cuáles hay premio, contando desde 1. */
  premios: readonly number[]
  /** Lo que lleva, para el dibujo que lo trae grabado. Sólo en la franja: en la tarjeta lo dice su letrero. */
  cifra?: number
  /** Las que van cayendo, en orden. */
  nuevos: readonly number[]
}>

/** Dónde va cada letrero, en centésimos de la tarjeta. */
export type Letrero = Readonly<{
  x: number
  y: number
  w: number
  al?: 'izq' | 'centro' | 'der'
  /** De qué tamaño. */
  talla?: number
  /** Sobre qué va, si no es la tarjeta: pinta su propia tinta. */
  tinta?: (c: ColoresDeCara) => Hex
  /** Lo que tiene debajo: lo revisa la prueba de lectura. */
  sobre?: (c: ColoresDeCara) => readonly Hex[]
  estilo?: (c: ColoresDeCara) => CSSProperties
}>
export type Letreros = Readonly<{
  marca: Letrero & { h: number; max: number }
  /** `apilada`: «de 8» va debajo; `si crece`, sólo cuando el número ya no cabe a su lado. */
  cifra: (Letrero & { apilada?: boolean | 'si crece'; numero: number }) | null
  sigue: Letrero & { caben: number; renglones?: 2 }
  cliente?: Letrero
  frase?: Letrero
}>
/** De qué color es esa pared: el de los sellos, el de la tarjeta, ése más hondo o uno claro. */
export type Pared = 'sello' | 'base' | 'hondo' | 'claro'
export type DePared = Readonly<{ c: ColoresDeCara; en: Hex; id: string }>
export type Arte = Readonly<{
  /** Lo que no cambia con las visitas. */
  Fondo: ComponentType<DeArte>
  /** Lo que se junta. */
  Cuenta: ComponentType<DeArte>
  /** Lo que se repite en la pared de la página del cliente: un cuadro de 100. */
  Pared: ComponentType<DePared>
  pared: Pared
  letreros: Letreros
  /** En cuántas partes se junta cuando son puntos. */
  dePuntos: number
  /** Dónde caben sellos sueltos, si el negocio prefiere los suyos. */
  zona: Readonly<{ x: number; y: number; w: number; h: number }>
  /** Cómo cae lo que se junta. */
  cae: 'florece' | 'rebota' | 'prende' | 'entra' | 'sube' | 'estampa' | 'cuelga' | 'voltea' | 'corre' | 'abre'
}>

export const claro = (h: Hex, k: number) => mezcla(h, '#ffffff', k)
export const oscuro = (h: Hex, k: number) => mezcla(h, '#000000', k)
/** Se aparta de la tinta: lo que se pinte así no le quita lectura a los letreros. */
export const aparta = (c: ColoresDeCara, h: Hex, k: number) => (c.oscura ? oscuro(h, k) : claro(h, k))
/** La tinta que pide el diseño, si con los colores del negocio se lee; si no, la de la tarjeta. */
export const tintaDe = (c: ColoresDeCara, pide: Hex, sobre: Hex = c.base): Hex => (contraste(pide, sobre) >= 5 ? pide : c.tinta)
/** El color que le hace contraste, del otro lado de la rueda. */
export const opuesto = (h: Hex, luz = 0.79): Hex => {
  const [, c, t] = aLch(h)
  return deLch([luz, Math.min(0.17, Math.max(0.125, c)), t + Math.PI])
}
/** El mismo color, girado en la rueda: `grados` más allá. */
export const rueda = (h: Hex, grados: number, luz?: number): Hex => {
  const [l, c, t] = aLch(h)
  return deLch([luz ?? l, Math.max(0.11, c), t + (grados * Math.PI) / 180])
}
/** El mismo color con otra luz: hacia arriba tira a amarillo, como lo que arde. */
export const deLchLuz = (h: Hex, luz: number): Hex => {
  const [l, c, t] = aLch(h)
  return deLch([luz, Math.min(c, 0.19), luz > l ? t + (luz - l) * 1.6 : t])
}
export const giro = (grados: number) => (grados * Math.PI) / 180
export const p2 = (v: number) => Math.round(v * 100) / 100
export const enCirculo = (x: number, y: number, r: number, grados: number) => [p2(x + r * Math.cos(giro(grados))), p2(y + r * Math.sin(giro(grados)))] as const
/** Cuánto lleva la parte `i`: 1 llena, 0 vacía, o a medias con puntos. */
export const lleva = (n: number, i: number) => Math.min(1, Math.max(0, n - i))
/** Un poco de mano: lo mismo siempre para la misma parte. */
export const mano = (i: number, cuanto: number, que = 0) => p2((azar(i, que) - 0.5) * 2 * cuanto)
export const veces = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: Math.max(0, Math.round(n)) }, (_, i) => f(i))

/** Lo que la hoja necesita para mover la parte `i` si va cayendo. */
export const seMueve = (p: Pick<DeArte, 'nuevos'>, i: number) => {
  const turno = p.nuevos.indexOf(i)
  return { className: 'fa-parte', ...(turno >= 0 && { 'data-cae': true, style: { '--turno': `${turno * 170}ms` } as CSSProperties }) }
}
/** Una parte de lo que se junta: si va cayendo, trae su turno; la hoja la mueve. */
export function Parte({ i, p, va, children, x, y, vacia }: { i: number; p: DeArte; va?: number; x: number; y: number; vacia?: ReactNode; children: ReactNode }) {
  const cuanto = va ?? lleva(p.n, i)
  const turno = p.nuevos.indexOf(i)
  return (
    <g transform={`translate(${p2(x)} ${p2(y)})`}>
      {vacia}
      <g className="fa-parte" opacity={cuanto < 1 && cuanto > 0 ? p2(0.25 + cuanto * 0.6) : cuanto} data-cae={turno >= 0 || undefined} style={turno >= 0 ? ({ '--turno': `${turno * 170}ms` } as CSSProperties) : undefined}>
        {children}
      </g>
    </g>
  )
}
