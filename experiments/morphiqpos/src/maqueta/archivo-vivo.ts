import * as T from 'three'

import { RESORTES } from '~/tokens'

import { CABEN, CARPETA, pintaCarpeta, type Carpeta, type ConArchivo } from './archivo-pintado'
import { alumbra, mesaRedonda } from './cuenta'
import { FORMAS_DE_VER, type FormaDeVer } from './cuenta-lugares'
import { escribeEn, montarEscenario, type Viva } from './escenario'
import { Muelle } from './muelle'
import { Taller } from './taller'

// LA CAJA DE ARCHIVO (P12). Lo que se saca sube de la caja, lo que se trae cae adentro y lo que se va queda recargado enfrente.

export type ArchivoVivo = Viva<ConArchivo>
const ANCHO = 3.5
const ALTO = (ANCHO * CARPETA.alto) / CARPETA.ancho
const CAJA = { ancho: 4, alto: 1.75, fondo: 2.7, grueso: 0.1 } as const
/** Atrás, la primera; cada una un paso más al frente. */
const lugarEn = (i: number, cuantas: number) => ({ z: -CAJA.fondo / 2 + 0.36 + ((CAJA.fondo - 0.72) * i) / Math.max(1, cuantas - 1), giro: -0.1 })
type Puesta = { g: T.Group; tela: T.CanvasTexture; tapa: T.MeshPhysicalMaterial; dice: string; muelle: { y: Muelle; z: Muelle; x: Muelle; gira: Muelle } }
type Mesa = Readonly<{ taller: Taller; puestas: readonly Puesta[] }>
const muelles = () => ({ y: new Muelle(RESORTES.suave), z: new Muelle(RESORTES.suave), x: new Muelle(RESORTES.suave), gira: new Muelle(RESORTES.suave) })

/** Dónde va cada una según lo que le toca. */
function destino(c: Carpeta, i: number, todas: readonly Carpeta[]) {
  const { z, giro } = lugarEn(i, todas.length)
  if (c.donde === 'dentro') return { x: 0, y: 0.16, z, gira: giro }
  if (c.donde === 'sube') return { x: 0, y: CAJA.alto - 0.42, z, gira: giro * 0.6 }
  const fuera = todas.filter((o) => o.donde === 'fuera')
  const n = fuera.indexOf(c)
  return { x: (n - (fuera.length - 1) / 2) * 0.62, y: 0.02, z: CAJA.fondo / 2 + 1.25 - n * 0.3, gira: -0.34 }
}
function armar(noche: boolean, forma: FormaDeVer, muelle: readonly Puesta['muelle'][]): Mesa {
  const t = new Taller(noche)
  const { mesa, vista } = FORMAS_DE_VER[forma]
  mesaRedonda(t, mesa)
  const puestas: Puesta[] = []
  t.sombra(vista.centro[0], 0.006, 0.2, 6, 4.8, 0.55)
  t.dentro(vista.centro[0], 0, -0.35, (g) => {
    g.rotation.y = -0.16
    const carton = t.material('#c99e6a', { roughness: 0.82, clearcoat: 0 })
    const claro = t.material('#dcb98c', { roughness: 0.8, clearcoat: 0 })
    const { ancho, alto, fondo, grueso } = CAJA
    t.caja(ancho, grueso, fondo, 0.03, carton, 0, grueso / 2, 0)
    for (const lado of [-1, 1]) t.caja(grueso, alto, fondo, 0.03, carton, (lado * (ancho - grueso)) / 2, alto / 2, 0)
    t.caja(ancho, alto, grueso, 0.03, carton, 0, alto / 2, (-fondo + grueso) / 2)
    t.caja(ancho, alto * 0.82, grueso, 0.03, claro, 0, alto * 0.41, (fondo - grueso) / 2)
    // La jaladera y el papel de la etiqueta.
    t.caja(0.9, 0.24, 0.03, 0.02, '#7d5a36', 0, alto * 0.58, fondo / 2 + 0.004)
    t.caja(1.5, 0.42, 0.02, 0.01, '#fffefa', 0, alto * 0.27, fondo / 2 + 0.006)
    for (let i = 0; i < CABEN; i++) {
      const tela = t.tela(CARPETA.ancho, CARPETA.alto, () => {})
      const tapa = t.material('#ffffff', { map: tela, roughness: 0.7, clearcoat: 0.05, alphaTest: 0.5, side: T.DoubleSide })
      const suya = t.dentro(0, 0, 0, () => {
        const o = t.lamina(ANCHO, ALTO, tapa, 0, ALTO / 2, 0)
        o.castShadow = true
        // Las hojas que trae.
        t.caja(ANCHO - 0.3, ALTO * 0.74, 0.07, 0.01, t.material('#fffdf8', { roughness: 0.8, clearcoat: 0 }), 0, ALTO * 0.39, -0.05)
      })
      puestas.push({ g: suya, tela, tapa, dice: '', muelle: muelle[i]! })
    }
  })
  alumbra(t)
  return { taller: t, puestas }
}
export const montarArchivo = ({ lienzo, alPerder }: { lienzo: HTMLCanvasElement; alPerder: () => void }): Promise<ArchivoVivo> =>
  montarEscenario<Mesa, ConArchivo>(lienzo, ['500 60px Geist'], alPerder, (tablas) => {
    const suyos = Array.from({ length: CABEN }, muelles)
    let es: ConArchivo | null = null
    const escribe = (p: Puesta, c: Carpeta, i: number) => {
      const dice = `${c.nombre}|${c.cuantos}|${c.color}|${i}`
      if (p.dice === dice) return
      p.dice = dice
      escribeEn(p.tela, (l) => pintaCarpeta(l, c, i))
    }
    return {
      muelles: suyos.flatMap((m) => Object.values(m)),
      armar: (noche, forma) => armar(noche, forma, suyos),
      poner(hay, que, { primera, nueva }) {
        const antes = es
        es = que
        que.carpetas.slice(0, CABEN).forEach((c, i) => {
          const p = hay.puestas[i]!
          const a = destino(c, i, que.carpetas)
          escribe(p, c, i)
          const m = p.muelle
          const otra = antes?.carpetas[i]?.id !== c.id
          // La que llega cae desde arriba; lo demás se mueve de donde estaba.
          if (nueva && (!primera || tablas.calma)) for (const e of ['x', 'y', 'z', 'gira'] as const) m[e].salta(a[e])
          else if (primera || otra) {
            m.x.salta(a.x)
            m.z.salta(lugarEn(i, que.carpetas.length).z)
            m.gira.salta(a.gira)
            m.y.salta(a.y + 2.6 + i * 0.5)
          }
          for (const e of ['x', 'y', 'z', 'gira'] as const) m[e].meta = a[e]
          if (antes && que.toque !== antes.toque && c.donde === 'sube' && !tablas.calma) m.y.salta(a.y + 0.55)
        })
      },
      paso: () => false,
      coloca(hay) {
        const cuantas = es?.carpetas.length ?? 0
        hay.puestas.forEach((p, i) => {
          p.g.visible = i < cuantas
          p.g.position.set(p.muelle.x.valor, p.muelle.y.valor, p.muelle.z.valor)
          p.g.rotation.x = p.muelle.gira.valor
        })
      },
    }
  })
