import * as T from 'three'

import { RESORTES } from '~/tokens'

import { ALTA, armarBascula, SOBRE_EL_PLATO, type Bascula } from './bascula'
import { armarCosa, type Cosa } from './bascula-cosas'
import { pintaEtiqueta, pintaPantalla, type EnLaBascula } from './bascula-pintada'
import { FORMAS_DE_VER } from './cuenta-lugares'
import { escribeEn, montarEscenario, type Viva } from './escenario'
import { Muelle } from './muelle'

// LA BÁSCULA VIVA (P09). Al elegir otra cosa sube la que está y cae la nueva: el plato se hunde y los números corren hasta lo que
// pesa. La cámara y el lienzo son de maqueta/escenario.ts.

export type BasculaViva = Viva<EnLaBascula>
/** De dónde cae. */
const ALTO = 6.4
const GIRO = -0.16

export const montarBascula = ({ lienzo, alPerder }: { lienzo: HTMLCanvasElement; alPerder: () => void }): Promise<BasculaViva> =>
  montarEscenario<Bascula, EnLaBascula>(lienzo, ['300 90px Geist', '500 60px Geist'], alPerder, (tablas) => {
    let cosa: Cosa | null = null
    let es: EnLaBascula | null = null
    /** La que sigue: cae cuando la de ahora ya subió. */
    let sigue: EnLaBascula | null = null
    let toco = true
    /** Los números corren de uno a otro. */
    let [de, a] = [0, 0]
    const cae = new Muelle(RESORTES.suave)
    const hunde = new Muelle(RESORTES.vivo)
    const corre = new Muelle(RESORTES.suave)
    const marcado = () => de + (a - de) * Math.min(1, Math.max(0, corre.valor))
    const marca = (valor: number, desde: number) => {
      ;[de, a] = [desde, valor]
      corre.salta(0)
      corre.meta = 1
      if (tablas.calma) corre.salta(1)
    }
    const golpe = (fuerza: number) => {
      hunde.salta(tablas.calma ? 0 : -fuerza)
      hunde.meta = 0
    }
    const escribe = (que: EnLaBascula) => {
      es = que
      if (!cosa) return
      escribeEn(cosa.etiqueta, (c) => pintaEtiqueta(c, que.etiqueta, que.color))
      const cuantas = que.lleno <= 0 ? 0 : Math.max(1, Math.round(que.lleno * cosa.dentro.length))
      cosa.dentro.forEach((o, i) => {
        o.visible = i < cuantas
      })
    }
    const suelta = () => {
      cosa?.g.removeFromParent()
      cosa?.g.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        o.geometry.dispose()
        for (const m of [o.material].flat() as T.Material[]) m.dispose()
      })
      cosa?.etiqueta.dispose()
      cosa = null
    }
    const sube = (hay: Bascula, que: EnLaBascula) => {
      suelta()
      cosa = armarCosa(hay.taller, que)
      hay.plato.add(cosa.g)
      escribe(que)
    }
    return {
      muelles: [cae, hunde, corre],
      armar: (noche, forma) => armarBascula(noche, FORMAS_DE_VER[forma].mesa, FORMAS_DE_VER[forma].vista.centro[0]),
      suelta,
      poner(hay, que, { primera, nueva }) {
        if (nueva) {
          sigue = null
          sube(hay, que)
          // La primera vez cae; al cambiar de día a noche ya está puesta.
          toco = !primera || tablas.calma
          cae.salta(toco ? 0 : 1)
          cae.meta = 0
          marca(toco ? que.marca.valor : 0, toco ? que.marca.valor : 0)
        } else if (que.id !== (sigue ?? es)?.id) {
          sigue = que
          cae.meta = 1
        } else if (sigue) sigue = que
        else {
          const cambio = es?.marca.valor !== que.marca.valor
          escribe(que)
          if (!cambio || !toco) return
          marca(que.marca.valor, marcado())
          golpe(0.05)
        }
      },
      paso(hay) {
        if (sigue && (tablas.calma || cae.valor > 0.86)) {
          sube(hay, sigue)
          sigue = null
          cae.salta(1)
          cae.meta = 0
          toco = false
          ;[de, a] = [0, 0]
        }
        if (!toco && cae.valor < 0.03 && es) {
          toco = true
          golpe(0.13)
          marca(es.marca.valor, 0)
        }
        return sigue !== null || !toco
      },
      coloca(hay) {
        if (!es) return
        hay.plato.position.y = ALTA + hunde.valor
        if (cosa) {
          const arriba = Math.max(0, cae.valor)
          cosa.g.position.set(arriba * 1.1, SOBRE_EL_PLATO + arriba * ALTO, 0)
          cosa.g.rotation.set(0, GIRO - arriba * 0.7, arriba * -0.22)
          // Al tocar el plato se aplasta un poquito, con él.
          cosa.g.scale.set(1 - hunde.valor * 0.16, 1 + hunde.valor * 0.34, 1)
        }
        const { marca: m, poco } = es
        escribeEn(hay.pantalla, (c) => pintaPantalla(c, marcado(), m.medida, poco ?? false))
      },
    }
  })
