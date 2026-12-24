import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { RESORTES } from '~/tokens'

import { AL_FRENTE, armarAcrilicos, TELA, type Lugar, type Pinta, type VestidoAcrilicos } from './acrilicos'
import { Muelle } from './muelle'
import type { Taller } from './taller'
import { PIDE_3D, pideTarjeta } from './tarjeta'

// LOS ACRÍLICOS VIVOS. Tocar uno lo trae al frente y el otro vuelve a su lugar; cambiar un código parte el de ahora y deja
// caer el nuevo; imprimir los va llenando, uno tras otro. Sólo dibuja cuando algo se mueve.

export type EncuadreAcrilicos = { alto: number; ancho?: number; x: number; y: number }
export type Acrilicos = {
  vestir: (v: VestidoAcrilicos, elegido: number) => Promise<void>
  elegir: (n: number) => void
  encuadrar: (e: EncuadreAcrilicos) => void
  /** Vuelve a pintar todas las caras: cambió el diseño. */
  repinta: (caras: readonly { n: number; pinta: Pinta }[]) => void
  /** El de ahora se parte y cae el nuevo, ya con su código. */
  rompe: (n: number, nueva: Pinta) => void
  /** A cuáles les falta imprimir: en la repisa están vacíos; al frente, su código se ve pálido. */
  vacia: (ns: readonly number[]) => void
  /** Les entra su papel, uno tras otro. */
  imprime: (ns: readonly number[]) => void
  quieta: (si: boolean) => void
  senalado: (x: number, y: number) => number | null
  desmontar: () => void
}

const MIRA = new T.Vector3(0, 4, 0)
const HACIA = new T.Vector3(-0.03, 0.27, 1).normalize()
const LENTE = 18
const CAIDA = 11
/** Cuánto se ve el código que todavía no se imprime. */
const PALIDO = 0.42
type Vuelo = { o: T.Object3D; v: T.Vector3; g: T.Vector3 }

export function montarAcrilicos({ lienzo, alPerder, centro }: { lienzo: HTMLCanvasElement; alPerder: () => void; centro: () => { x: number; ancho: number } }): Acrilicos {
  const context = pideTarjeta(lienzo)
  if (!context) throw new Error('Sin tarjeta de video para los acrílicos')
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
  const pasos = new Map<number, Muelle>()
  const cae = new Muelle(RESORTES.vivo)
  let taller: Taller | null = null
  let encuadre: EncuadreAcrilicos = { alto: 9, x: 0, y: 0 }
  let columna = { x: 0, ancho: 0 }
  let elegido = 0
  let cuadro = 0
  let antes = 0
  let vez = 0
  let deGolpe = false
  let vuelos: Vuelo[] = []
  let relojes: number[] = []
  let faltan = new Set<number>()

  const luego = (f: () => void, ms: number) => void relojes.push(window.setTimeout(f, ms))
  const pasoDe = (n: number) => {
    let m = pasos.get(n)
    if (!m) pasos.set(n, (m = new Muelle(RESORTES.suave)))
    return m
  }
  const papelDe = (n: number) => taller?.grupos.get(`m${n}`)?.getObjectByName('papel') as T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial> | undefined
  const viste = (n: number) => {
    const papel = papelDe(n)
    if (!papel) return
    const alFrente = Math.min(1, Math.max(0, pasos.get(n)?.valor ?? 0))
    const falta = faltan.has(n)
    papel.visible = !falta || alFrente > 0.02
    papel.material.opacity = falta ? PALIDO * alFrente : 1
  }
  const acomoda = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    const alto = Math.max(encuadre.alto, encuadre.ancho ? (encuadre.ancho * h) / (columna.ancho || w) : 0)
    camara.position.copy(MIRA).addScaledVector(HACIA, alto / 2 / Math.tan((LENTE * Math.PI) / 360))
    camara.lookAt(MIRA)
    camara.aspect = w / h
    camara.setViewOffset(w, h, -(columna.x + encuadre.x * (columna.ancho || w)), -encuadre.y * h, w, h)
    camara.updateMatrixWorld()
    for (const [n, m] of pasos) {
      const g = taller?.grupos.get(`m${n}`)
      if (!g) continue
      const c = g.userData.casa as Lugar
      const p = m.valor
      const va = (de: number, a: number) => de + (a - de) * p
      // Va por el aire: se levanta al salir de su tabla y se asienta al llegar.
      g.position.set(va(c.x, AL_FRENTE.x), va(c.y, AL_FRENTE.y) + Math.sin(Math.PI * Math.min(1, Math.max(0, p))) * 0.8 + (n === elegido ? cae.valor : 0), va(c.z, AL_FRENTE.z))
      g.rotation.y = 0.2 * p
      g.scale.setScalar(va(c.talla, AL_FRENTE.talla))
      viste(n)
    }
  }
  const vuela = (dt: number) => {
    for (const { o, v, g } of vuelos) {
      v.y -= CAIDA * dt
      o.position.addScaledVector(v, dt)
      o.rotation.x += g.x * dt
      o.rotation.y += g.y * dt
      o.rotation.z += g.z * dt
      if (o.position.y < 0.06 && v.y < 0) {
        o.position.y = 0.06
        v.set(v.x * 0.5, 0, v.z * 0.5)
        g.multiplyScalar(0.2)
        o.rotation.x += (-Math.PI / 2 - o.rotation.x) * 0.3
      }
    }
  }
  const pinta = (ahora: number) => {
    cuadro = 0
    if (!taller) return
    const dt = antes ? Math.min(0.033, (ahora - antes) / 1000) : 0.016
    antes = ahora
    const todos = [...pasos.values(), cae]
    for (const m of todos) {
      if (deGolpe) m.salta(m.meta)
      else m.paso(dt)
    }
    if (vuelos.length) vuela(dt)
    acomoda()
    dibujo.shadowMap.needsUpdate = true
    dibujo.render(taller.escena, camara)
    if (vuelos.length || todos.some((m) => !m.quieto)) pide()
    else antes = 0
  }
  const pide = () => {
    if (!cuadro) cuadro = requestAnimationFrame(pinta)
  }
  const mide = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    columna = centro()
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
    async vestir(v, n) {
      const mia = ++vez
      const nuevo = armarAcrilicos(v)
      nuevo.escena.environment = estudio.texture
      nuevo.escena.environmentIntensity = v.noche ? 0.2 : 0.75
      elegido = n
      pasos.clear()
      pasoDe(n).salta(1)
      const viejo = taller
      faltan = new Set(v.acrilicos.filter((a) => a.vacio).map((a) => a.n))
      taller = nuevo
      acomoda()
      taller = viejo
      await dibujo.compileAsync(nuevo.escena, camara)
      if (mia !== vez) return nuevo.desmontar()
      viejo?.desmontar()
      taller = nuevo
      mide()
    },
    elegir(n) {
      if (n === elegido) return
      pasoDe(elegido).meta = 0
      pasoDe(n).meta = 1
      elegido = n
      cae.salta(0)
      pide()
    },
    encuadrar(e) {
      encuadre = e
      if (taller) mide()
    },
    repinta(caras) {
      for (const { n, pinta: p } of caras) taller?.repinta(`m${n}`, p)
      pide()
    },
    rompe(n, nueva) {
      const g = taller?.grupos.get(`m${n}`)
      const pedazos = taller?.grupos.get('pedazos')
      const cuerpo = g?.getObjectByName('cuerpo')
      if (!taller || !g || !pedazos || !cuerpo) return
      if (deGolpe) {
        taller.repinta(`m${n}`, nueva)
        return pide()
      }
      // Los pedazos toman el lugar del acrílico, con el código de antes.
      const vieja = taller.tela(TELA[0], TELA[1], (c) => c.drawImage(taller!.telaDe(`m${n}`)!.image as HTMLCanvasElement, 0, 0))
      const cara = (pedazos.children[0] as T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial[]>).material[0]!
      cara.map = vieja
      cara.needsUpdate = true
      pedazos.position.copy(g.position)
      pedazos.rotation.copy(g.rotation)
      pedazos.scale.copy(g.scale)
      pedazos.visible = true
      vuelos = pedazos.children.map((o, i) => {
        o.position.copy(o.userData.de as T.Vector3)
        o.rotation.set(-0.13, 0, 0)
        const lado = Math.sign(o.position.x || i - 2)
        return { o, v: new T.Vector3(lado * (0.5 + 0.22 * i), 0.7 + 0.25 * i, 0.5 + 0.18 * (i % 3)), g: new T.Vector3(-1.2 - 0.3 * i, lado * 0.8, -lado * (1 + 0.4 * i)) }
      })
      cuerpo.visible = false
      pide()
      luego(() => {
        taller?.repinta(`m${n}`, nueva)
        cuerpo.visible = true
        cae.salta(5)
        cae.meta = 0
        pide()
      }, 620)
      luego(() => {
        pedazos.visible = false
        vuelos = []
        pide()
      }, 1500)
    },
    vacia(ns) {
      faltan = new Set(ns)
      for (const id of taller?.grupos.keys() ?? []) if (/^m\d+$/.test(id)) viste(Number(id.slice(1)))
      pide()
    },
    imprime(ns) {
      // Se vacían y se van llenando: es lo que sale de la impresora.
      const entra = (n: number) => {
        faltan.delete(n)
        viste(n)
        pide()
      }
      if (deGolpe) return ns.forEach(entra)
      for (const n of ns) {
        faltan.add(n)
        viste(n)
      }
      ns.forEach((n, i) => luego(() => entra(n), 260 + i * 55))
    },
    quieta(si) {
      deGolpe = si
    },
    senalado(x, y) {
      if (!taller) return null
      const r = lienzo.getBoundingClientRect()
      rayo.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camara)
      for (const { object } of rayo.intersectObjects(taller.escena.children, true)) {
        for (let o: T.Object3D | null = object; o; o = o.parent) {
          const id = o.userData.id as string | undefined
          if (id?.startsWith('m')) return Number(id.slice(1))
        }
      }
      return null
    },
    desmontar() {
      vez++
      relojes.forEach(clearTimeout)
      relojes = []
      cancelAnimationFrame(cuadro)
      orilla.disconnect()
      lienzo.removeEventListener('webglcontextlost', perdido)
      taller?.desmontar()
      estudio.dispose()
      dibujo.dispose()
      dibujo.forceContextLoss()
    },
  }
}
