import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { RESORTES } from '~/tokens'

import { armarAparatos, PANTALLAS, SALE, type Tipo, type VestidoAparatos } from './aparatos'
import { Muelle } from './muelle'
import type { Taller } from './taller'
import { PIDE_3D, pideTarjeta } from './tarjeta'

// LOS APARATOS VIVOS (P13 y P14). Sólo dibuja cuando algo se mueve. La prueba se ve pasar: sale del aparato, viaja por el
// cable y, si llega, la impresora saca papel o se abre el cajón; si no, se queda donde se atoró. Con cada cuadro entrega la
// matriz que acomoda cada pantalla de verdad (HTML) sobre la suya.

/** `alto`, `ancho`: cuántas unidades caben a lo alto del lienzo y a lo ancho de su columna. `x`, `y`: hacia dónde se corre, en partes del lienzo. `mira`: a qué altura. */
/** `en`: frente a qué punto del mostrador se para la cámara. */
export type Encuadre = { alto: number; ancho?: number; x: number; y: number; mira?: number; en?: number; /** Qué tan desde arriba se ve. */ sube?: number }
/** Hasta dónde llegó: 0 no salió del aparato, 1 llegó a la impresora. */
export type Prueba = { id: string; que: 'impresora' | 'cajon'; hasta: number; bien: boolean }

export type Aparatos3D = {
  vestir: (v: VestidoAparatos) => Promise<void>
  encuadrar: (e: Encuadre) => void
  /** Vuelve a pintar una pantalla sin armar nada otra vez. */
  repinta: (id: string, pinta: (c: CanvasRenderingContext2D, ancho: number, alto: number) => void) => void
  prueba: (p: Prueba | null) => void
  elige: (id: string | null) => void
  senalado: (x: number, y: number) => string | null
  quieta: (si: boolean) => void
  desmontar: () => void
}
type Opciones = {
  lienzo: HTMLCanvasElement
  alPerder: () => void
  /** Dónde va la pantalla de cada aparato. Sólo las de `conPantalla`. */
  alAcomodar?: (id: string, css: string) => void
  conPantalla?: readonly { id: string; tipo: Tipo }[]
  /** Dónde cae el centro de su columna, en px desde el centro del lienzo. */
  centro?: () => { x: number; ancho: number }
}

const LENTE = 18
/** Lo que se levanta el elegido, y lo que dura cada parte de la prueba, en segundos. */
const LEVANTA = 0.16
const VIAJE = 0.75
const SE_QUEDA = 2.6

export function montarAparatos({ lienzo, alPerder, alAcomodar, conPantalla = [], centro }: Opciones): Aparatos3D {
  const context = pideTarjeta(lienzo)
  if (!context) throw new Error('Sin tarjeta de video para los aparatos')
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, context, ...PIDE_3D })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  dibujo.shadowMap.autoUpdate = false
  dibujo.debug.checkShaderErrors = false
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const camara = new T.PerspectiveCamera(LENTE, 1, 1, 260)
  const rayo = new T.Raycaster()
  let encuadre: Encuadre = { alto: 12, x: 0, y: 0 }
  // La cámara va de un aparato a otro sin brincar.
  const [en, alto, ancho, mira] = [0, 0, 0, 0].map(() => new Muelle(RESORTES.suave)) as [Muelle, Muelle, Muelle, Muelle]
  let parada = false
  let columna = { x: 0, ancho: 0 }
  let taller: Taller | null = null
  let vez = 0
  let cuadro = 0
  let antes = 0
  let deGolpe = false
  let elegido: string | null = null
  const suben = new Map<string, Muelle>()
  const cajon = new Muelle(RESORTES.suave)
  const papel = new Muelle(RESORTES.firme)
  let va: (Prueba & { t: number; desde: number; lleva: number }) | null = null

  const acomoda = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    const cabe = Math.max(alto.valor, (ancho.valor * h) / (columna.ancho || w))
    const lejos = cabe / 2 / Math.tan((LENTE * Math.PI) / 360)
    const punto = new T.Vector3(en.valor, mira.valor, 0)
    camara.position.copy(punto).addScaledVector(new T.Vector3(0, encuadre.sube ?? 0.2, 1).normalize(), lejos)
    camara.lookAt(punto)
    camara.aspect = w / h
    camara.setViewOffset(w, h, -(columna.x + encuadre.x * (columna.ancho || w)), -encuadre.y * h, w, h)
    for (const [cual, x] of [['sol', -7], ['lampara', -5]] as const) taller?.escena.getObjectByName(cual)?.position.setX(en.valor + x)
    const sol = taller?.escena.getObjectByName('sol') as T.DirectionalLight | undefined
    if (sol) sol.target.position.x = en.valor
    camara.updateMatrixWorld()
    for (const [id, m] of suben) {
      const g = taller?.grupos.get(id)
      if (g) g.position.y = LEVANTA * m.valor
    }
    taller?.escena.updateMatrixWorld()
  }
  const lienzoA = new T.Matrix4()
  const ponPantallas = () => {
    for (const { id, tipo } of conPantalla) {
      const p = taller?.escena.getObjectByName(`pantalla:${id}`)
      if (!p || !alAcomodar) continue
      const { clientWidth: w, clientHeight: h } = lienzo
      const { ancho, alto, px } = PANTALLAS[tipo]
      lienzoA.set(w / 2, 0, 0, w / 2, 0, -h / 2, 0, h / 2, 0, 0, 1, 0, 0, 0, 0, 1)
      const m = lienzoA.multiply(camara.projectionMatrix).multiply(camara.matrixWorldInverse).multiply(p.matrixWorld)
      m.multiply(new T.Matrix4().makeScale(ancho / px[0], -alto / px[1], 1)).multiply(new T.Matrix4().makeTranslation(-px[0] / 2, -px[1] / 2, 0))
      const e = m.elements
      const k = 1 / e[15]!
      // La hondura no se usa: la pantalla es plana y va encima del lienzo.
      const v = [e[0]! * k, e[1]! * k, 0, e[3]! * k, e[4]! * k, e[5]! * k, 0, e[7]! * k, 0, 0, 1, 0, e[12]! * k, e[13]! * k, 0, 1]
      alAcomodar(id, `matrix3d(${v.map((n) => +n.toFixed(7)).join(',')})`)
    }
  }
  /** Mueve la cuenta por el cable; al llegar, sale el papel o se abre el cajón. */
  const avanza = (dt: number) => {
    if (!va) return false
    va.t += deGolpe ? VIAJE : dt
    const cuenta = taller?.escena.getObjectByName(`cuenta:${va.id}`)
    const k = Math.min(1, va.t / VIAJE)
    va.lleva = va.desde + (va.hasta - va.desde) * k * (2 - k)
    if (cuenta) {
      cuenta.visible = va.t < VIAJE + (va.bien ? 0.1 : SE_QUEDA)
      cuenta.position.copy((cuenta.userData.via as T.Curve<T.Vector3>).getPointAt(va.lleva))
    }
    if (va.bien && va.t >= VIAJE) (va.que === 'cajon' ? cajon : papel).meta = va.t < VIAJE + SE_QUEDA ? 1 : 0
    if (va.t < VIAJE + SE_QUEDA + 0.2) return true
    if (cuenta) cuenta.visible = false
    cajon.meta = papel.meta = 0
    va = null
    return true
  }
  const pinta = (ahora: number) => {
    cuadro = 0
    if (!taller) return
    const dt = antes ? Math.min(0.033, (ahora - antes) / 1000) : 0.016
    antes = ahora
    const probando = avanza(dt)
    const muelles = [cajon, papel, en, alto, ancho, mira, ...suben.values()]
    const mueve = probando || muelles.some((m) => !m.quieto)
    for (const m of muelles) {
      if (deGolpe) m.salta(m.meta)
      else m.paso(dt)
    }
    const de = va?.id ?? ultimo
    const [c, p] = [taller.escena.getObjectByName(`cajon:${de}`), taller.escena.getObjectByName(`papel:${de}`)]
    if (c) c.position.z = SALE.cajon * cajon.valor
    if (p) p.position.y = SALE.papel * papel.valor
    acomoda()
    if (mueve) dibujo.shadowMap.needsUpdate = true
    dibujo.render(taller.escena, camara)
    ponPantallas()
    if (va || muelles.some((m) => !m.quieto)) pide()
    else antes = 0
  }
  let ultimo = ''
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
      const nuevo = armarAparatos(v)
      nuevo.escena.environment = estudio.texture
      nuevo.escena.environmentIntensity = v.noche ? 0.2 : 0.75
      acomoda()
      await dibujo.compileAsync(nuevo.escena, camara)
      if (mia !== vez) return nuevo.desmontar()
      taller?.desmontar()
      taller = nuevo
      suben.clear()
      for (const p of v.lista) suben.set(p.id, new Muelle(RESORTES.vivo))
      if (elegido) suben.get(elegido)?.salta(1)
      dibujo.shadowMap.needsUpdate = true
      mide()
    },
    encuadrar(e) {
      encuadre = e
      for (const [m, a] of [[en, e.en ?? 0], [alto, e.alto], [ancho, e.ancho ?? 0], [mira, e.mira ?? 3.4]] as const) {
        if (parada) m.meta = a
        else m.salta(a)
      }
      parada = true
      pide()
    },
    repinta(id, p) {
      taller?.repinta(`pantalla:${id}`, p)
      pide()
    },
    prueba(p) {
      const cuenta = va && taller?.escena.getObjectByName(`cuenta:${va.id}`)
      if (cuenta) cuenta.visible = false
      cajon.salta(0)
      papel.salta(0)
      // La que ya iba en camino sigue desde donde está.
      const desde = p && va?.id === p.id && va.que === p.que ? va.lleva : 0
      va = p && { ...p, t: 0, desde, lleva: desde }
      if (p) ultimo = p.id
      pide()
    },
    elige(id) {
      elegido = id
      for (const [k, m] of suben) m.meta = k === id ? 1 : 0
      pide()
    },
    senalado(x, y) {
      if (!taller) return null
      const r = lienzo.getBoundingClientRect()
      rayo.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camara)
      let cerca: { id: string; d: number } | null = null
      for (const [id, g] of taller.grupos) {
        const d = rayo.intersectObject(g, true)[0]?.distance
        if (d !== undefined && (!cerca || d < cerca.d)) cerca = { id, d }
      }
      return cerca?.id ?? null
    },
    quieta(si) {
      deGolpe = si
    },
    desmontar() {
      vez++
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
