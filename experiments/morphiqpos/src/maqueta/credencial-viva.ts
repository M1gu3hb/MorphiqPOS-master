import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { DADOS } from '~/data/puestos-del-equipo'
import { RESORTES, type Resorte } from '~/tokens'

import { armarCredencial, CENTRO, LARGO_CINTA, type Credencial } from './credencial'
import { CredencialPintada, type EnLaCredencial } from './credencial-pintada'
import { Muelle } from './muelle'
import { PIDE_3D, pideTarjeta } from './tarjeta'

// LA CREDENCIAL VIVA (P10). Baja y se mece al llegar; al elegir a otra persona sube y baja la suya; al enseñar el PIN se
// voltea. Sólo dibuja cuando algo se mueve. Cómo se ve lo dice la hoja de estilos, en el lienzo:
//   --cabe    cuántas unidades se ven de alto, por lo menos (la tarjeta mide 3.3)
//   --baja    cuánto se corre hacia abajo lo dibujado, en px
//   --corre   y cuánto a la derecha
//   --libre   lo que se le deja libre de ancho, en px: el lienzo sigue por detrás de la lista y de los datos, para que al
//             mecerse no se corte

export type CredencialViva = {
  vestir: (que: EnLaCredencial, noche: boolean) => Promise<void>
  quieto: (si: boolean) => void
  desmontar: () => void
}
const MIRADA = 18
/** Lo que mide de ancho ya de lado: la tarjeta siempre cabe entera. */
const DE_ANCHO = 2.16
/** De lado se le ve el grueso; al voltearla, del otro. */
const DE_LADO = -0.3
const VOLTEADA = Math.PI + 0.24
/** Lo que sube para irse, y con cuánto vuelo llega. */
const SE_VA = 5.4
const VUELO = 0.13
/** Una cinta que cuelga: tarda en quedarse quieta, no es un control. */
const PENDULO: Resorte = { rigidez: 34, amortiguacion: 3.6, masa: 1 }

export async function montarCredencial({ lienzo, negocio, alPerder }: { lienzo: HTMLCanvasElement; negocio: string; alPerder: () => void }): Promise<CredencialViva> {
  const context = pideTarjeta(lienzo)
  if (!context) throw new Error('Sin tarjeta de video para la credencial')
  await document.fonts.load('300 40px Geist')
  const pintada = new CredencialPintada(negocio)
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, context, ...PIDE_3D })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  dibujo.debug.checkShaderErrors = false
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const ojo = new T.PerspectiveCamera(MIRADA, 1, 1, 80)

  let hay: Credencial | null = null
  let deNoche: boolean | null = null
  let es: EnLaCredencial | null = null
  /** La que sigue: baja cuando la de ahora ya subió. */
  let sigue: EnLaCredencial | null = null
  let vez = 0
  let cuadro = 0
  let antes = 0
  let calma = false
  /** En el teléfono, mientras se ve la lista. */
  let escondida = false
  const sube = new Muelle(RESORTES.firme)
  const mece = new Muelle(PENDULO)
  const vuelta = new Muelle(RESORTES.flotar)
  const color = new T.Color()

  const pintaCaras = (c: Credencial) => {
    for (const [tela, cual] of [[c.frente, 'frente'], [c.vuelta, 'vuelta']] as const) {
      const lapiz = (tela.image as HTMLCanvasElement).getContext('2d')
      if (lapiz) pintada[cual](lapiz)
      tela.needsUpdate = true
    }
  }
  const pinta = () => {
    if (!hay || !es) return
    hay.colgada.position.y = LARGO_CINTA + sube.valor * SE_VA
    hay.colgada.rotation.z = mece.valor
    // La tarjeta va un poco atrás de la cinta.
    hay.tarjeta.rotation.set(0, DE_LADO + vuelta.valor * (VOLTEADA - DE_LADO) + mece.valor * 0.9, mece.valor * 0.35)
    dibujo.render(hay.taller.escena, ojo)
  }
  const viste = (que: EnLaCredencial, deUna: boolean) => {
    es = que
    pintada.viste(que, deUna || calma)
    color.set(DADOS[que.puesto].color)
    vuelta.meta = que.pin ? 1 : 0
    if (deUna) {
      vuelta.salta(vuelta.meta)
      hay?.cinta.color.copy(color)
    }
    if (hay) pintaCaras(hay)
  }
  const paso = (ahora: number) => {
    cuadro = 0
    const dt = Math.min(0.05, antes ? (ahora - antes) / 1000 : 0.016)
    antes = ahora
    if (sigue && (calma || sube.valor > 0.82)) {
      viste(sigue, true)
      sigue = null
      sube.meta = 0
      mece.salta(calma ? 0 : VUELO)
      mece.meta = 0
    }
    const pintando = pintada.paso(dt)
    if (hay) {
      if (pintando) pintaCaras(hay)
      hay.cinta.color.lerp(color, calma ? 1 : Math.min(1, dt * 9))
    }
    for (const m of [sube, mece, vuelta]) {
      if (calma) m.salta(m.meta)
      else m.paso(dt)
    }
    pinta()
    if (sigue || pintando || [sube, mece, vuelta].some((m) => !m.quieto)) pide()
    else antes = 0
  }
  const pide = () => {
    cuadro ||= requestAnimationFrame(paso)
  }
  const mide = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    escondida = !w || !h
    if (escondida) return
    const estilo = getComputedStyle(lienzo)
    const de = (cual: string, si: number) => parseFloat(estilo.getPropertyValue(cual)) || si
    dibujo.setPixelRatio(Math.min(devicePixelRatio, 2))
    dibujo.setSize(w, h, false)
    ojo.aspect = w / h
    const cabe = Math.max(de('--cabe', 4.6), (DE_ANCHO * h) / Math.max(120, w - de('--libre', 72)))
    ojo.position.set(0, CENTRO + 0.5, cabe / 2 / Math.tan((MIRADA * Math.PI) / 360))
    ojo.lookAt(0, CENTRO, 0)
    ojo.setViewOffset(w, h, -de('--corre', 0), -de('--baja', 0), w, h)
    ojo.updateProjectionMatrix()
    pinta()
  }

  async function vestir(que: EnLaCredencial, noche: boolean) {
    const mia = ++vez
    if (deNoche !== noche) {
      const nueva = armarCredencial(noche, DADOS[que.puesto].color)
      nueva.taller.escena.environment = estudio.texture
      nueva.taller.escena.environmentIntensity = noche ? 0.4 : 0.85
      await dibujo.compileAsync(nueva.taller.escena, ojo)
      if (mia !== vez) return nueva.taller.desmontar()
      hay?.taller.desmontar()
      hay = nueva
      const primera = deNoche === null
      deNoche = noche
      viste(que, true)
      sigue = null
      // Llega desde arriba, como todas: mientras se armaba no había un hueco que llenar de golpe.
      if (primera && !calma) {
        sube.salta(1)
        sube.meta = 0
        mece.salta(VUELO)
      }
      mece.meta = 0
      mide()
    } else if (es && es.id !== que.id) {
      sigue = que
      sube.meta = 1
      // La de antes no estaba a la vista: sólo baja la nueva.
      if (escondida) sube.salta(1)
    } else if (sigue) sigue = que
    else viste(que, false)
    pide()
  }

  const orilla = new ResizeObserver(mide)
  orilla.observe(lienzo)
  const perdido = (e: Event) => {
    e.preventDefault()
    alPerder()
  }
  lienzo.addEventListener('webglcontextlost', perdido)
  // Quien la quiera copiar (routes/piezas/personas-relevo.tsx) la necesita recién dibujada.
  lienzo.addEventListener('retrato', pinta)
  return {
    vestir,
    quieto(si) {
      calma = si
      pide()
    },
    desmontar() {
      vez++
      cancelAnimationFrame(cuadro)
      orilla.disconnect()
      lienzo.removeEventListener('webglcontextlost', perdido)
      lienzo.removeEventListener('retrato', pinta)
      hay?.taller.desmontar()
      hay = null
      estudio.dispose()
      dibujo.dispose()
      if (!context.isContextLost()) dibujo.forceContextLoss()
    },
  }
}
