import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { RESORTES } from '~/tokens'

import { Muelle } from './muelle'
import type { Taller } from './taller'
import { PIDE_3D, pideTarjeta } from './tarjeta'
import { armarTelefono, PANTALLA, POSE, type VestidoTelefono } from './telefono'

// EL TELÉFONO VIVO. Sólo dibuja cuando algo cambia. Con cada cuadro entrega la matriz que acomoda el portal (HTML) justo
// sobre la pantalla del teléfono, vista por la misma cámara: por eso sus letras salen nítidas y se puede tocar.

/** Lo que mide el portal por dentro. */
export const PORTAL = { ancho: 390, alto: 844 }
/** Qué parte de la pantalla se está enseñando. */
export type Parte = 'arriba' | 'medio' | 'abajo'
/** `alto`: cuántas unidades caben de arriba a abajo. `x`, `y`: hacia dónde se corre lo que se ve, en partes del lienzo. */
export type Encuadre = { alto: number; ancho?: number; x: number; y: number; /** En el teléfono no cabe entero: se corre para enseñar la parte que cambió. */ corre?: number; /** Sin lugar para la mesa puesta: sólo el teléfono. */ solo?: boolean }

export type Telefono = {
  vestir: (v: VestidoTelefono) => Promise<void>
  encuadrar: (e: Encuadre) => void
  /** Se inclina hacia la parte que cambió. */
  ensena: (p: Parte) => void
  /** Otro diseño: el teléfono da la vuelta y llega ya cambiado. */
  estrena: () => void
  quieta: (si: boolean) => void
  senalado: (x: number, y: number) => string | null
  /** Levanta el acrílico al señalarlo. */
  levantar: (id: string | null) => void
  desmontar: () => void
}
type Opciones = { lienzo: HTMLCanvasElement; alPerder: () => void; alAcomodar: (css: string) => void; /** Dónde cae el centro de su columna, en px desde el centro del lienzo. */ centro?: () => { x: number; ancho: number } }

const MIRA = new T.Vector3(0, 4.35, 0)
const HACIA = new T.Vector3(-0.02, 0.2, 1).normalize()
const LENTE = 18
const INCLINA: Record<Parte, number> = { arriba: 0.045, medio: 0, abajo: -0.045 }
const CORRE: Record<Parte, number> = { arriba: 1, medio: 0, abajo: -1 }

export function montarTelefono({ lienzo, alPerder, alAcomodar, centro }: Opciones): Telefono {
  const context = pideTarjeta(lienzo)
  if (!context) throw new Error('Sin tarjeta de video para el teléfono')
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, context, ...PIDE_3D })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  dibujo.shadowMap.autoUpdate = false
  dibujo.debug.checkShaderErrors = false
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const camara = new T.PerspectiveCamera(LENTE, 1, 1, 200)
  const rayo = new T.Raycaster()
  const inclina = new Muelle(RESORTES.suave)
  const corre = new Muelle(RESORTES.suave)
  corre.salta(1)
  const sube = new Muelle(RESORTES.vivo)
  const gira = new Muelle(RESORTES.suave)
  let encuadre: Encuadre = { alto: 10.6, x: 0, y: 0 }
  let columna = { x: 0, ancho: 0 }
  let taller: Taller | null = null
  let vez = 0
  let cuadro = 0
  let antes = 0
  let vuelve = 0
  let deGolpe = false

  const acomoda = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    const alto = Math.max(encuadre.alto, encuadre.ancho ? (encuadre.ancho * h) / w : 0)
    const lejos = alto / 2 / Math.tan((LENTE * Math.PI) / 360)
    camara.position.copy(MIRA).addScaledVector(HACIA, lejos)
    camara.lookAt(MIRA)
    camara.aspect = w / h
    camara.setViewOffset(w, h, -(columna.x + encuadre.x * (columna.ancho || w)), -(encuadre.y + (encuadre.corre ?? 0) * corre.valor) * h, w, h)
    camara.updateMatrixWorld()
    const g = taller?.grupos.get('telefono')
    if (g) g.rotation.set(POSE.recarga + inclina.valor, POSE.giro + gira.valor, 0, 'YXZ')
    const a = taller?.grupos.get('codigo')
    if (a) {
      a.position.y = 0.42 * sube.valor
      a.scale.setScalar(1 + 0.05 * sube.valor)
    }
    for (const id of ['codigo', 'salsa', 'limon-1', 'limon-2']) {
      const o = taller?.grupos.get(id)
      if (o) o.visible = !encuadre.solo
    }
    for (const o of taller?.escena.children ?? []) if (o.name === 'sombra-puesta') o.visible = !encuadre.solo
    taller?.escena.updateMatrixWorld()
  }
  const lienzoA = new T.Matrix4()
  const ponPortal = () => {
    const p = taller?.escena.getObjectByName('pantalla')
    if (!p) return
    const { clientWidth: w, clientHeight: h } = lienzo
    lienzoA.set(w / 2, 0, 0, w / 2, 0, -h / 2, 0, h / 2, 0, 0, 1, 0, 0, 0, 0, 1)
    const m = lienzoA.multiply(camara.projectionMatrix).multiply(camara.matrixWorldInverse).multiply(p.matrixWorld)
    m.multiply(new T.Matrix4().makeScale(PANTALLA.ancho / PORTAL.ancho, -PANTALLA.alto / PORTAL.alto, 1)).multiply(new T.Matrix4().makeTranslation(-PORTAL.ancho / 2, -PORTAL.alto / 2, 0))
    const e = m.elements
    const k = 1 / e[15]!
    // La hondura no se usa: el portal es plano y va encima del lienzo.
    const v = [e[0]! * k, e[1]! * k, 0, e[3]! * k, e[4]! * k, e[5]! * k, 0, e[7]! * k, 0, 0, 1, 0, e[12]! * k, e[13]! * k, 0, 1]
    alAcomodar(`matrix3d(${v.map((n) => +n.toFixed(7)).join(',')})`)
  }
  const pinta = (ahora: number) => {
    cuadro = 0
    if (!taller) return
    const dt = antes ? Math.min(0.033, (ahora - antes) / 1000) : 0.016
    antes = ahora
    const muelles = [inclina, corre, sube, gira]
    const mueve = [inclina, sube, gira].some((m) => !m.quieto)
    for (const m of muelles) {
      if (deGolpe) m.salta(m.meta)
      else m.paso(dt)
    }
    acomoda()
    if (mueve) dibujo.shadowMap.needsUpdate = true
    dibujo.render(taller.escena, camara)
    ponPortal()
    if (muelles.some((m) => !m.quieto)) pide()
    else antes = 0
  }
  const pide = () => {
    if (!cuadro) cuadro = requestAnimationFrame(pinta)
  }
  const mide = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    if (centro) columna = centro()
    dibujo.setPixelRatio(Math.min(devicePixelRatio, 2))
    dibujo.setSize(w, h, false)
    cancelAnimationFrame(cuadro)
    pinta(performance.now())
  }
  const orilla = new ResizeObserver(mide)
  orilla.observe(lienzo)
  const perdido = (e: Event) => {
    e.preventDefault()
    alPerder()
  }
  lienzo.addEventListener('webglcontextlost', perdido)

  return {
    async vestir(v) {
      const mia = ++vez
      const nuevo = armarTelefono(v)
      nuevo.escena.environment = estudio.texture
      nuevo.escena.environmentIntensity = v.noche ? 0.2 : 0.75
      acomoda()
      await dibujo.compileAsync(nuevo.escena, camara)
      if (mia !== vez) return nuevo.desmontar()
      taller?.desmontar()
      taller = nuevo
      dibujo.shadowMap.needsUpdate = true
      mide()
    },
    encuadrar(e) {
      encuadre = e
      pide()
    },
    ensena(p) {
      clearTimeout(vuelve)
      inclina.meta = INCLINA[p]
      corre.meta = CORRE[p]
      // Se inclina, y vuelve a su lugar.
      vuelve = window.setTimeout(() => {
        inclina.meta = 0
        pide()
      }, 900)
      pide()
    },
    estrena() {
      if (deGolpe) return
      gira.salta(-0.85)
      gira.meta = 0
      pide()
    },
    quieta(si) {
      deGolpe = si
    },
    senalado(x, y) {
      if (!taller) return null
      const r = lienzo.getBoundingClientRect()
      rayo.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camara)
      const a = taller.grupos.get('codigo')
      return a && rayo.intersectObject(a, true).length ? 'codigo' : null
    },
    levantar(id) {
      const meta = id === 'codigo' ? 1 : 0
      if (sube.meta === meta) return
      sube.meta = meta
      pide()
    },
    desmontar() {
      vez++
      clearTimeout(vuelve)
      cancelAnimationFrame(cuadro)
      orilla.disconnect()
      lienzo.removeEventListener('webglcontextlost', perdido)
      taller?.desmontar()
      taller = null
      estudio.dispose()
      dibujo.dispose()
      if (!context.isContextLost()) dibujo.forceContextLoss()
    },
  }
}
