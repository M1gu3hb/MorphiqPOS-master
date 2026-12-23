import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import type { Categoria } from '~/data/menu'
import { Muelle } from '~/maqueta/muelle'
import { PIDE_3D, pideTarjeta } from '~/maqueta/tarjeta'
import { RESORTES } from '~/tokens'

import { comoVa, LAS_CATEGORIAS, loDe, REGLA, type Cocina, type Parte } from '~/data/estaciones'
import { edadDe, EN_LA_REGLA, PEDIDO } from '~/pase/muestra'
import { letrasListas, pintaComanda, type Escrita } from './comanda'
import { anchoDe, enElRiel, escalaDeHoja, HOJA, lugarDe, lugarDelPlatillo, PASE } from './medidas'
import { armarPase, type Pase } from './pase'

// EL PASE VIVO. Sólo dibuja cuando algo se mueve: el carril que se abre, el platillo que brinca, la comanda que se
// tuesta. Quieto no gasta nada.

export type Vestido = { cocina: Cocina; parte: Parte; elegida: string }
export type PaseVivo = {
  vestir: (que: Vestido, noche: boolean) => Promise<void>
  /** Qué hay bajo el dedo: un platillo, o el carril. */
  en: (x: number, y: number) => { platillo: Categoria | null; estacion: string | null }
  llevar: (c: Categoria, x: number, y: number) => void
  soltar: () => void
  quieto: (si: boolean) => void
  desmontar: () => void
}
type CarrilVivo = { x: Muelle; esta: Muelle; sale: Muelle; ancho: number; antes: number; estira: Muelle }
type HojaViva = { x: Muelle; esta: Muelle; k: Muelle; sale: Muelle; edad: Muelle; escrita: Escrita; pintada: string; espera: number }
type PlatoVivo = { de: T.Vector3; a: T.Vector3; t: Muelle; k: Muelle; espera: number; brinca: number }
const suave = () => new Muelle(RESORTES.suave)

export async function montarPase({ lienzo, alPerder }: { lienzo: HTMLCanvasElement; alPerder: () => void }): Promise<PaseVivo> {
  const context = pideTarjeta(lienzo)
  if (!context) throw new Error('Sin tarjeta de video para el pase')
  await letrasListas()
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, context, ...PIDE_3D })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  dibujo.shadowMap.autoUpdate = false
  dibujo.debug.checkShaderErrors = false
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const ojo = new T.PerspectiveCamera(17, 1, 1, 160)

  let hay: Pase | null = null
  let armado = ''
  let vez = 0
  let cuadro = 0
  let antes = 0
  let sinResorte = false
  let que: Vestido | null = null
  let enMano: { c: Categoria; en: T.Vector3 } | null = null
  const carriles = new Map<string, CarrilVivo>()
  const hojas = new Map<string, HojaViva>()
  const platos = new Map<Categoria, PlatoVivo>()
  const humos = new Map<string, Muelle>()
  const bocina = suave()
  /** A dónde mira: centro en x, centro en y, cuánto abarca y qué tan de lado. */
  const mira = { x: suave(), y: suave(), w: suave(), h: suave(), lado: suave() }
  const todos = () => [
    ...Object.values(mira),
    bocina,
    ...humos.values(),
    ...[...carriles.values()].flatMap((c) => [c.x, c.esta, c.sale, c.estira]),
    ...[...hojas.values()].flatMap((h) => [h.x, h.esta, h.k, h.sale, h.edad]),
    ...[...platos.values()].flatMap((p) => [p.t, p.k]),
  ]

  const sobre = (p: PlatoVivo, sale: T.Vector3) => {
    const t = Math.min(1.04, Math.max(0, p.t.valor))
    sale.lerpVectors(p.de, p.a, t)
    // Brinca de un carril al otro; mientras más lejos, más alto.
    sale.y = Math.max(0, Math.sin(Math.min(1, t) * Math.PI) * p.brinca)
    return sale
  }
  const v = new T.Vector3()
  const coloca = () => {
    if (!hay || !que) return
    for (const [id, c] of carriles) {
      const { g, tira } = hay.carril(id)
      g.visible = c.esta.valor > 0.01
      g.position.x = c.x.valor
      g.position.y = c.sale.valor * 0.13
      g.position.z = c.sale.valor * 0.3
      tira.scale.set(Math.max(0.001, c.esta.valor * c.estira.valor), 1, 1)
    }
    for (const [id, h] of hojas) {
      const { g, tela, dobla } = hay.hoja(id)
      const sale = h.sale.valor
      g.visible = h.esta.valor > 0.01
      g.position.set(h.x.valor, PASE.riel - 0.06, HOJA.z + 0.3 + sale * 0.34)
      const k = h.k.valor * (1 + sale * 0.05)
      // Sale de arriba, como de la impresora.
      g.scale.set(k, k * Math.max(0.001, h.esta.valor), k)
      g.rotation.x = -0.02 - sale * 0.05 + (1 - h.esta.valor) * 0.5
      const suya = `${JSON.stringify(h.escrita)} ${h.edad.valor.toFixed(2)}`
      if (suya !== h.pintada) {
        h.pintada = suya
        pintaComanda((tela.image as HTMLCanvasElement).getContext('2d')!, h.escrita, Math.min(3, Math.max(0, h.edad.valor)))
        dobla(h.edad.valor)
        tela.needsUpdate = true
      }
    }
    for (const [c, p] of platos) {
      const { g, sombra } = hay.platillos.get(c)!
      const mano = enMano?.c === c
      const suyo = carriles.get(que.cocina.de[c])
      const sale = suyo ? suyo.sale.valor * suyo.esta.valor : 0
      if (mano) v.copy(enMano!.en)
      else sobre(p, v)
      g.visible = sombra.visible = p.k.valor > 0.02
      if (!mano) v.z += sale * 0.3
      g.position.set(v.x, 0.07 + v.y + sale * 0.13, v.z)
      g.scale.setScalar(Math.max(0.001, p.k.valor * (mano ? 1.12 : 1)))
      sombra.position.set(v.x, 0.078 + sale * 0.13, v.z + 0.06)
      sombra.scale.setScalar(p.k.valor)
      ;(sombra.material as T.MeshBasicMaterial).opacity = 0.5 * Math.max(0.15, 1 - v.y * 0.5)
    }
    for (const r of EN_LA_REGLA) {
      const o = hay.humos.get(r.id)!
      const fuerza = humos.get(r.id)?.valor ?? 0
      const p = platos.get(r.de)
      o.visible = fuerza > 0.02 && !!p
      if (!p) continue
      o.position.set(p.a.x, 1.02, p.a.z + 0.12)
      ;(o.material as T.MeshBasicMaterial).opacity = fuerza
    }
    const b = Math.max(0, bocina.valor)
    hay.bocina.g.visible = b > 0.02
    hay.bocina.g.position.x = deCerca ? mira.x.valor : 0 // en el teléfono suena sobre el carril elegido
    hay.bocina.g.scale.setScalar(Math.max(0.001, b))
    for (const [i, o] of hay.bocina.ondas.entries()) o.visible = que.cocina.lee && b > 0.7 + i * 0.09
  }
  let deCerca = false
  const enfoca = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    ojo.aspect = w / h
    const alto = Math.max(mira.h.valor, mira.w.valor / ojo.aspect)
    const lejos = alto / 2 / Math.tan(T.MathUtils.degToRad(ojo.fov / 2))
    const centro = new T.Vector3(mira.x.valor, mira.y.valor, 0)
    ojo.position.set(mira.lado.valor, 0.155, 1).normalize().multiplyScalar(lejos).add(centro)
    ojo.lookAt(centro)
    ojo.updateProjectionMatrix()
    ojo.updateMatrixWorld()
  }
  const pinta = () => {
    if (!hay) return
    coloca()
    enfoca()
    dibujo.shadowMap.needsUpdate = true
    dibujo.render(hay.taller.escena, ojo)
  }
  const paso = (ahora: number) => {
    cuadro = 0
    const dt = Math.min(0.05, antes ? (ahora - antes) / 1000 : 0.016)
    antes = ahora
    let sigue = false
    if (sinResorte) for (const m of todos()) m.salta(m.meta)
    else {
      const espera = new Set<Muelle>()
      for (const p of [...hojas.values(), ...platos.values()]) {
        if (p.espera <= 0) continue
        p.espera -= dt
        sigue = true
        for (const m of 'esta' in p ? [p.esta] : [p.t]) espera.add(m)
      }
      for (const m of todos()) if (!espera.has(m)) (m.paso(dt), (sigue ||= !m.quieto))
    }
    for (const [id, c] of carriles) if (!c.esta.meta && c.esta.quieto) (carriles.delete(id), (hay!.carril(id).g.visible = false))
    for (const [id, h] of hojas) if (!h.esta.meta && h.esta.quieto) (hojas.delete(id), (hay!.hoja(id).g.visible = false))
    pinta()
    if (sigue) pide()
    else antes = 0
  }
  const pide = () => {
    if (!cuadro) cuadro = requestAnimationFrame(paso)
  }
  /** En el teléfono la vista se queda en un carril; en lo demás se ve completo. */
  const encuadra = (primera: boolean) => {
    if (!que) return
    const estilo = getComputedStyle(lienzo)
    const cerca = !!parseFloat(estilo.getPropertyValue('--de-cerca'))
    deCerca = cerca
    const n = que.cocina.estaciones.length
    const i = Math.max(0, que.cocina.estaciones.findIndex((e) => e.id === que!.elegida))
    const suyo = lugarDe(i, n)
    const { x, y, w, h, lado } = mira
    lado.meta = que.parte === 'tiempos' ? 0 : -0.055
    x.meta = 0
    y.meta = 1.53
    w.meta = PASE.ancho + (que.parte === 'tiempos' ? 1 : 1.5)
    h.meta = 5.95
    if (que.parte === 'voz') {
      y.meta = 2.68
      h.meta = 8.5
      if (cerca) (x.meta = suyo), (w.meta = 5.2), (h.meta = 8.2)
    } else if (cerca && que.parte === 'estaciones') {
      const abarca = Math.max(4.9, anchoDe(n) + 0.9)
      const borde = Math.max(0, (PASE.ancho - abarca) / 2 + 0.35)
      x.meta = Math.max(-borde, Math.min(borde, suyo))
      w.meta = abarca
      h.meta = 5.9
    } else if (cerca) {
      w.meta = PASE.ancho * (22.6 / REGLA)
      x.meta = -PASE.ancho / 2 + w.meta / 2 - 0.1
      h.meta = 5.9
    }
    if (primera) for (const m of Object.values(mira)) m.salta(m.meta)
  }
  /** Dónde caen en la pantalla el minuto cero y el último: la regla de abajo queda pareja con el riel. */
  const avisaRegla = () => {
    const caja = lienzo.closest<HTMLElement>('.es')
    if (!caja || que?.parte !== 'tiempos') return
    const guarda = Object.values(mira).map((m) => m.valor)
    for (const m of Object.values(mira)) m.valor = m.meta
    enfoca()
    const lado = lienzo.getBoundingClientRect()
    const base = caja.getBoundingClientRect()
    const cae = (minuto: number) => ((v.set(enElRiel(minuto, REGLA), 0, PASE.fondo / 2).project(ojo).x + 1) / 2) * lado.width + lado.left - base.left
    caja.style.setProperty('--cero', `${cae(0).toFixed(1)}px`)
    caja.style.setProperty('--fin', `${cae(REGLA).toFixed(1)}px`)
    Object.values(mira).forEach((m, i) => (m.valor = guarda[i]!))
    enfoca()
  }
  const mide = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    dibujo.setPixelRatio(Math.min(devicePixelRatio, 2))
    dibujo.setSize(w, h, false)
    encuadra(true)
    avisaRegla()
    pinta()
  }
  const orilla = new ResizeObserver(mide)
  orilla.observe(lienzo)
  const perdido = (e: Event) => {
    e.preventDefault()
    alPerder()
  }
  lienzo.addEventListener('webglcontextlost', perdido)

  const ponHoja = (id: string, x: number, k: number, escrita: Escrita, sale: number, edad: number, primera: boolean, espera: number) => {
    let h = hojas.get(id)
    if (!h) {
      h = { x: suave(), esta: new Muelle(RESORTES.suave), k: suave(), sale: suave(), edad: suave(), escrita, pintada: '', espera: primera ? 0 : espera }
      h.x.salta(x)
      h.k.salta(k)
      h.edad.salta(edad)
      if (primera) h.esta.salta(1)
      hojas.set(id, h)
    }
    h.escrita = escrita
    h.x.meta = x
    h.k.meta = k
    h.esta.meta = 1
    h.sale.meta = sale
    h.edad.meta = edad
  }

  /** Pone cada cosa donde toca y quita lo que ya no va. */
  const mueve = (primera: boolean) => {
    if (!hay || !que) return
    const { cocina, parte, elegida } = que
    const enRegla = parte === 'tiempos'
    const n = cocina.estaciones.length
    const ancho = anchoDe(n)
    const vanHojas = new Set<string>()
    const nuevas = new Set<string>()
    cocina.estaciones.forEach((e, i) => {
      const x = lugarDe(i, n)
      let c = carriles.get(e.id)
      if (!c && !enRegla) {
        c = { x: suave(), esta: suave(), sale: suave(), ancho, antes: ancho, estira: suave() }
        c.x.salta(x)
        c.estira.salta(1)
        if (primera) c.esta.salta(1)
        else nuevas.add(e.id)
        carriles.set(e.id, c)
      }
      if (c) {
        // El carril cambia de ancho sin deformar su orilla: se rehace y se estira desde el que tenía.
        if (c.ancho !== ancho) (c.estira.salta((c.ancho / ancho) * c.estira.valor), (c.ancho = ancho))
        c.estira.meta = 1
        c.x.meta = x
        c.esta.meta = enRegla ? 0 : 1
        // El elegido se adelanta, con todo y lo suyo.
        c.sale.meta = e.id === elegida && n > 1 ? 1 : 0
        if (primera) c.sale.salta(c.sale.meta)
        hay!.carril(e.id).viste(e.nombre, e.color, ancho)
      }
      const suyo = loDe(cocina, e.id)
      if (enRegla || !suyo.length) return
      vanHojas.add(e.id)
      const suena = parte === 'voz' && e.id === elegida && cocina.lee
      ponHoja(e.id, x, escalaDeHoja(n, suyo.length), { mesa: 7, reloj: '4:10', como: 'bien', lineas: suyo.map((k) => ({ texto: `${PEDIDO[k].cuantos} ${PEDIDO[k].corto}`, marca: suena })) }, e.id === elegida ? 1 : 0, 0, primera, 0.3)
    })
    for (const [id, c] of carriles) if (!cocina.estaciones.some((e) => e.id === id)) c.esta.meta = 0
    if (enRegla) {
      EN_LA_REGLA.forEach((r, i) => {
        vanHojas.add(r.id)
        const como = comoVa(r.minuto, cocina)
        ponHoja(r.id, enElRiel(r.minuto, REGLA), 1, { mesa: r.mesa, reloj: r.dice, como, lineas: [{ texto: `${PEDIDO[r.de].cuantos} ${PEDIDO[r.de].corto}` }] }, 0, edadDe(r.minuto, cocina), primera, 0.1 + i * 0.08)
        let h = humos.get(r.id)
        if (!h) humos.set(r.id, (h = suave()))
        h.meta = !r.caliente || como === 'tarde' ? 0 : como === 'bien' ? 0.95 : 0.4
        if (primera) h.salta(h.meta)
      })
    } else for (const h of humos.values()) h.meta = 0
    for (const [id, h] of hojas) if (!vanHojas.has(id)) h.esta.meta = 0

    for (const c of LAS_CATEGORIAS) {
      const i = cocina.estaciones.findIndex((e) => e.id === cocina.de[c])
      const suyos = loDe(cocina, cocina.de[c])
      const l = lugarDelPlatillo(suyos.indexOf(c), suyos.length, ancho)
      const r = EN_LA_REGLA.find((x) => x.de === c)
      const a = enRegla ? new T.Vector3(r ? enElRiel(r.minuto, REGLA) : lugarDe(i, n), 0, 0.72) : new T.Vector3(lugarDe(i, n) + l.x, 0, l.z)
      const k = enRegla ? (r ? 1 : 0) : l.k
      let p = platos.get(c)
      if (!p) {
        p = { de: a.clone(), a: a.clone(), t: suave(), k: suave(), espera: 0, brinca: 0 }
        p.t.salta(1)
        p.k.salta(k)
        platos.set(c, p)
      }
      p.k.meta = k
      if (p.a.distanceTo(a) > 0.01) {
        const de = enMano?.c === c ? enMano.en.clone() : sobre(p, new T.Vector3())
        p.de.copy(de)
        p.de.y = 0
        p.a.copy(a)
        const cruza = Math.abs(a.x - de.x) > ancho * 0.55 && !enRegla
        p.brinca = cruza ? Math.min(2.1, 0.7 + Math.abs(a.x - de.x) * 0.26) : 0
        p.espera = nuevas.has(cocina.de[c]) ? 0.26 : 0
        p.t.salta(0)
      }
      p.t.meta = 1
    }
    bocina.meta = parte === 'voz' ? 1 : 0
    if (primera) bocina.salta(bocina.meta)
    encuadra(primera)
    avisaRegla()
    pide()
  }

  const rayo = new T.Raycaster()
  const lado = new T.Plane(new T.Vector3(0, 0, 1), -0.8)
  const mundo = (x: number, y: number) => {
    const r = lienzo.getBoundingClientRect()
    rayo.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), ojo)
    return rayo.ray.intersectPlane(lado, new T.Vector3())
  }

  return {
    async vestir(nuevo, noche) {
      const mia = ++vez
      que = nuevo
      const suyo = String(noche)
      if (suyo !== armado) {
        const otro = armarPase(noche)
        otro.taller.escena.environment = estudio.texture
        otro.taller.escena.environmentIntensity = noche ? 0.24 : 0.8
        const primera = hay === null
        const viejo = hay
        hay = otro
        armado = suyo
        for (const h of hojas.values()) h.pintada = ''
        mueve(primera)
        coloca()
        await dibujo.compileAsync(otro.taller.escena, ojo)
        viejo?.taller.desmontar()
        if (mia !== vez && hay !== otro) return
        mide()
      } else mueve(false)
    },
    en(x, y) {
      const p = mundo(x, y)
      if (!p || !que) return { platillo: null, estacion: null }
      const ancho = anchoDe(que.cocina.estaciones.length)
      const i = que.cocina.estaciones.findIndex((_, k) => Math.abs(p.x - lugarDe(k, que!.cocina.estaciones.length)) <= ancho / 2)
      let cual: Categoria | null = null
      let cerca = 0.72
      for (const [c, q] of platos) {
        const d = Math.hypot(p.x - q.a.x, (p.y - 0.4) * 0.9)
        if (q.k.meta > 0 && d < cerca * Math.max(0.8, q.k.meta)) [cual, cerca] = [c, d]
      }
      return { platillo: cual, estacion: que.cocina.estaciones[i]?.id ?? null }
    },
    llevar(c, x, y) {
      const p = mundo(x, y)
      if (!p) return
      enMano = { c, en: new T.Vector3(p.x, Math.max(0.25, p.y - 0.2), 1.3) }
      pide()
    },
    soltar() {
      if (!enMano) return
      const p = platos.get(enMano.c)
      if (p) {
        p.de.copy(enMano.en).setY(0)
        p.brinca = 0.5
        p.t.salta(0)
        p.t.meta = 1
      }
      enMano = null
      pide()
    },
    quieto(si) {
      sinResorte = si
      pide()
    },
    desmontar() {
      vez++
      cancelAnimationFrame(cuadro)
      orilla.disconnect()
      lienzo.removeEventListener('webglcontextlost', perdido)
      hay?.taller.desmontar()
      hay = null
      estudio.dispose()
      dibujo.dispose()
      if (!context.isContextLost()) dibujo.forceContextLoss()
    },
  }
}
