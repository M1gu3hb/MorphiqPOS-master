import * as T from 'three'

import { RESORTES } from '~/tokens'

import { alumbra, mesaRedonda } from './cuenta'
import { FORMAS_DE_VER, type FormaDeVer } from './cuenta-lugares'
import { GAFETE_GRANDE, pintaGafeteGrande, type ConCampana } from './campana-pintada'
import { escribeEn, montarEscenario, type Viva } from './escenario'
import { Muelle } from './muelle'
import { Taller } from './taller'

// LA CAMPANA DE RECEPCIÓN (P11). Se aprieta su botón, el latón tiembla y la onda corre por la mesa hasta el gafete de quien se
// entera. Con otro puesto, un gafete baja y sube el suyo; atrás espera gerencia si nadie va.

export type CampanaViva = Viva<ConCampana>
const ALTO_GAFETE = (1.95 * GAFETE_GRANDE.alto) / GAFETE_GRANDE.ancho
const LUGAR = { quien: { x: 2.5, z: 1.25, giro: -0.3 }, sube: { x: 2.75, z: -1.5, giro: -0.2 } } as const
/** Las ondas de un toque, y cuánto dura cada una (s). */
const ONDAS = 3
const DURA = 1.5

type Parado = Readonly<{ g: T.Group; tela: T.CanvasTexture; sombra: T.Mesh }>
type Mesa = Readonly<{ taller: Taller; laton: T.Group; boton: T.Group; ondas: readonly T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[]; quien: Parado; sube: Parado }>

function gafete(t: Taller, x: number, z: number, giro: number): Parado {
  const sombra = t.sombra(x, 0.012, z + 0.05, 2.7, 1.2, 0.5)
  let tela: T.CanvasTexture | undefined
  const g = t.dentro(x, 0, z, (h) => {
    h.rotation.y = giro
    t.caja(1.5, 0.24, 0.52, 0.08, t.material('#2a2530', { roughness: 0.4, clearcoat: 0.5 }), 0, 0.12, 0)
    t.dentro(0, 0.2, 0, (i) => {
      i.rotation.x = -0.12
      t.caja(2.05, ALTO_GAFETE + 0.1, 0.07, 0.03, t.material('#fdfbf7', { roughness: 0.4, clearcoat: 0.5 }), 0, ALTO_GAFETE / 2 + 0.05, 0)
      tela = t.tela(GAFETE_GRANDE.ancho, GAFETE_GRANDE.alto, () => {})
      t.lamina(1.95, ALTO_GAFETE, t.material('#ffffff', { map: tela, roughness: 0.5, clearcoat: 0.4 }), 0, ALTO_GAFETE / 2 + 0.05, 0.037)
    })
  })
  return { g, tela: tela!, sombra }
}
function armar(noche: boolean, forma: FormaDeVer): Mesa {
  const t = new Taller(noche)
  const { mesa, vista } = FORMAS_DE_VER[forma]
  mesaRedonda(t, mesa)
  const x = vista.centro[0] - 0.95
  t.sombra(x, 0.006, 0.12, 5.6, 4.2, 0.55)
  const oro = t.material('#e8b04b', { metalness: 0.82, roughness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.12, side: T.DoubleSide })
  const negro = t.material('#1d1926', { roughness: 0.32, clearcoat: 0.8 })
  let laton: T.Group | undefined
  let boton: T.Group | undefined
  const ondas: Mesa['ondas'][number][] = []
  t.dentro(x, 0, 0, () => {
    t.torno([[0, 0], [2.02, 0], [2.12, 0.06], [2.12, 0.24], [1.98, 0.36], [0, 0.36]], negro, 0, 0, 0)
    laton = t.dentro(0, 0.44, 0, () => {
      t.torno([[1.86, 0], [1.9, 0.05], [1.87, 0.12], [1.8, 0.45], [1.62, 0.95], [1.28, 1.4], [0.8, 1.7], [0.3, 1.82], [0, 1.83]], oro, 0, 0, 0)
    })
    boton = t.dentro(0, 2.27, 0, () => {
      t.tubo(0.12, 0.12, 0.4, oro, 0, 0.1, 0)
      t.torno([[0, 0.26], [0.3, 0.26], [0.36, 0.31], [0.34, 0.4], [0.2, 0.48], [0, 0.5]], oro, 0, 0, 0)
    })
    for (let i = 0; i < ONDAS; i++) {
      const o = new T.Mesh(new T.RingGeometry(0.965, 1, 96), new T.MeshBasicMaterial({ color: '#c9872a', transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }))
      o.rotation.x = -Math.PI / 2
      o.position.set(x, 0.016, 0)
      o.renderOrder = 3
      t.escena.add(o)
      ondas.push(o)
    }
  })
  const [quien, sube] = [LUGAR.quien, LUGAR.sube].map((l) => gafete(t, vista.centro[0] + l.x - 0.55, l.z, l.giro))
  alumbra(t)
  return { taller: t, laton: laton!, boton: boton!, ondas, quien: quien!, sube: sube! }
}

export const montarCampana = ({ lienzo, alPerder }: { lienzo: HTMLCanvasElement; alPerder: () => void }): Promise<CampanaViva> =>
  montarEscenario<Mesa, ConCampana>(lienzo, ['500 60px Geist'], alPerder, (tablas) => {
    let es: ConCampana | null = null
    /** Lo escrito en cada gafete: cambia cuando ya bajó. */
    const escrito = { quien: '', sube: '' }
    const aprieta = new Muelle(RESORTES.vivo)
    const tiembla = new Muelle({ rigidez: 620, amortiguacion: 5, masa: 1 })
    const alza = { quien: new Muelle(RESORTES.suave), sube: new Muelle(RESORTES.suave) }
    let onda = Infinity
    const PARADOS = ['quien', 'sube'] as const
    const dice = (cual: (typeof PARADOS)[number]) => {
      const g = es?.[cual]
      return g ? `${g.nombre}|${g.abajo ?? ''}|${g.color}` : ''
    }
    const escribe = (hay: Mesa, cual: (typeof PARADOS)[number]) => {
      escrito[cual] = dice(cual)
      const g = es?.[cual]
      if (g) escribeEn(hay[cual].tela, (c) => pintaGafeteGrande(c, g))
    }
    return {
      muelles: [aprieta, tiembla, alza.quien, alza.sube],
      armar,
      poner(hay, que, { primera, nueva }) {
        const toque = es !== null && que.toque !== es.toque
        es = que
        if (nueva) {
          for (const c of PARADOS) {
            escribe(hay, c)
            alza[c].salta(primera && !tablas.calma ? 0 : que[c] ? 1 : 0)
          }
        }
        for (const c of PARADOS) alza[c].meta = que[c] && dice(c) === escrito[c] ? 1 : 0
        if (!toque || tablas.calma) return
        aprieta.salta(-0.16)
        aprieta.meta = 0
        tiembla.salta(0.05)
        tiembla.meta = 0
        onda = 0
      },
      paso(hay, dt) {
        onda += dt
        let sigue = onda < DURA + 0.2 * ONDAS
        for (const c of PARADOS) {
          if (!es?.[c] || dice(c) === escrito[c]) continue
          if (alza[c].valor > 0.06) sigue = true
          else {
            escribe(hay, c)
            alza[c].meta = 1
            sigue = true
          }
        }
        return sigue
      },
      coloca(hay) {
        hay.boton.position.y = 2.27 + aprieta.valor
        hay.laton.rotation.z = tiembla.valor
        hay.laton.rotation.x = tiembla.valor * 0.6
        hay.ondas.forEach((o, i) => {
          const t = (onda - i * 0.2) / DURA
          const va = t > 0 && t < 1 && !tablas.calma
          o.visible = va
          if (!va) return
          const abre = 1 - (1 - t) ** 3
          o.scale.setScalar(2.1 + abre * 3.6)
          o.material.opacity = (1 - t) * 0.5
        })
        for (const c of PARADOS) {
          const v = alza[c].valor
          hay[c].g.visible = hay[c].sombra.visible = v > 0.01
          // Sube desde la mesa, y al llegar la onda se mece.
          hay[c].g.scale.setScalar(Math.max(0.001, v))
          hay[c].g.rotation.x = (1 - v) * -0.9 + (c === 'quien' ? tiembla.valor * 1.4 : 0)
          ;(hay[c].sombra.material as T.MeshBasicMaterial).opacity = 0.5 * Math.min(1, Math.max(0, v))
        }
      },
    }
  })
