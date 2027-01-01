import * as T from 'three'

import { RESORTES } from '~/tokens'

import { armar, type Vestido } from './escena'
import { Muelle } from './muelle'
import { pintaLetrero } from './pintado'
import { ponSinLuz } from './sin-luz'
import { Tablero } from './tablero'
import type { Taller } from './taller'

// LA MAQUETA VIVA. Se carga aparte (es lo único de la app que trae three.js) y sólo dibuja cuando algo cambia: al
// vestirla, al levantar un objeto y al acercarse. Quieta no gasta nada, ni en una terminal lenta.

/** Dónde queda en el lienzo el objeto levantado (de 0 a 1): su orilla derecha, para ponerle el nombre al lado. */
export type Lugar = { x: number; y: number }
/** Dónde se ve un objeto en la imagen (de 0 a 1), para la versión que no se mueve. */
export type Sitio = { caja: readonly [izquierda: number, arriba: number, derecha: number, abajo: number]; rotulo: Lugar }

/** Las esquinas de una tela en la imagen, de 0 a 1: arriba izquierda, arriba derecha, abajo derecha y abajo izquierda. */
export type Esquinas = readonly (readonly [x: number, y: number])[]

export type Viva = {
  /** La arma con lo del negocio. La anterior sigue a la vista hasta que la nueva está lista. */
  vestir: (v: Vestido) => Promise<void>
  /** Levanta un objeto (y baja el que estaba). Regresa dónde va su nombre. */
  levantar: (id: string | null) => Lugar | null
  /** Se acerca al objeto; con `null`, se aleja a ver todo el local. */
  acercar: (id: string | null) => void
  /** Empieza de cerca: para cuando se vuelve de una sección. */
  desdeCerca: (id: string) => void
  /** Ya, de cerca y quieta en ese objeto: así se guarda para cuando se regrese de ahí. */
  asienta: (id: string) => void
  /** Qué objeto hay en ese punto de la ventana. */
  senalado: (x: number, y: number) => string | null
  /** Dónde queda cada objeto en su lugar. Con esto se hace `sitios.ts` (scripts/imagenes-maqueta.mjs). */
  medir: () => Record<string, Sitio>
  /** Las cuatro esquinas de lo que lleva letras, para pintarlas encima de la imagen en la versión ligera. */
  esquinas: () => Record<string, Esquinas>
  /** Lo que todavía no está (P30): no se ve. Al salir de la lista, cae en su lugar. */
  faltan: (ids: readonly string[]) => void
  /** Lo que falta configurar: se queda sin luz, en un solo tono. Al salir de la lista recupera su color. */
  apaga: (ids: readonly string[]) => void
  /** Cambia lo que dice el letrero sin armar nada otra vez. */
  rotula: (v: Vestido) => void
  /** Sin resortes: cada cambio se ve de golpe (Calma). */
  quieta: (si: boolean) => void
  desmontar: () => void
}

type Opciones = { lienzo: HTMLCanvasElement; alPerder: () => void }

/** Deja que la pantalla atienda lo suyo antes de seguir. */
const respira = () => new Promise<void>((sigue) => setTimeout(sigue))

export const LENTE = 17
export const CENTRO = new T.Vector3(0, 1.35, 0)
export const DESDE = new T.Vector3(13, 14.6, 30)
const CERCA = 0.3
/** Cuánto sube y cuánto crece lo que se levanta. */
const SUBE = 0.75
const CRECE = 0.42
/** De qué tan arriba cae lo que llega. */
const CAE = 1.5

/** Las esquinas de lo que lleva letras (las telas con nombre), como las ve esa cámara. */
export function esquinasDe(taller: Taller | null, camara: T.Camera) {
  const e: Record<string, Esquinas> = {}
  taller?.escena.traverse((o) => {
    if (!o.name || !(o instanceof T.Mesh)) return
    const { width: w, height: h, depth = 0 } = (o.geometry as T.BoxGeometry).parameters
    e[o.name] = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([x, y]) => {
      const p = new T.Vector3((x * w) / 2, (y * h) / 2, depth / 2).applyMatrix4(o.matrixWorld).project(camara)
      return [(p.x + 1) / 2, (1 - p.y) / 2] as const
    })
  })
  return e
}

/** Lanza un error si el equipo no tiene con qué dibujarla (sin tarjeta de video iría a tirones): ahí se queda la imagen. */
export function montar({ lienzo, alPerder }: Opciones): Viva {
  const tablero = new Tablero(lienzo, alPerder, () => mide())
  const camara = new T.PerspectiveCamera(LENTE, 1, 1, 120)
  const rayo = new T.Raycaster()
  const alturas = new Map<string, Muelle>()
  const llegan = new Map<string, Muelle>()
  const zoom = new Muelle(RESORTES.firme)
  const foco = new T.Vector3().copy(CENTRO)
  let taller: Taller | null = null
  let sinLuz: readonly string[] = []
  let vez = 0
  let sinResorte = false
  let cuadro = 0
  let antes = 0

  const acomoda = () => {
    for (const [id, g] of taller?.grupos ?? []) {
      const k = alturas.get(id)?.valor ?? 0
      const l = llegan.get(id)?.valor ?? 1
      g.visible = l > 0.01
      g.position.y = g.userData.y + SUBE * k + CAE * (1 - l)
      g.position.z = g.userData.z + (g.userData.y > 1 ? 0.35 * k : 0)
      g.scale.setScalar((1 + CRECE * k) * Math.max(l, 0.001))
    }
    if (llegan.size) for (const o of taller?.escena.children ?? []) if (o.userData.de) o.visible = (llegan.get(o.userData.de as string)?.valor ?? 1) > 0.6
    const lejos = 1 + (CERCA - 1) * zoom.valor
    const mira = CENTRO.clone().lerp(foco, zoom.valor)
    camara.position.copy(DESDE).multiplyScalar(lejos).add(mira)
    camara.lookAt(mira)
    camara.updateMatrixWorld()
  }

  const pinta = (ahora: number) => {
    cuadro = 0
    if (!taller) return
    const dt = antes ? Math.min(0.033, (ahora - antes) / 1000) : 0.016
    antes = ahora
    const muelles = [zoom, ...alturas.values(), ...llegan.values()]
    const movidos = [...alturas.values(), ...llegan.values()].some((m) => !m.quieto)
    for (const m of muelles) {
      if (sinResorte) m.salta(m.meta)
      else m.paso(dt)
    }
    acomoda()
    if (movidos) tablero.sombras = true
    tablero.dibuja(taller.escena, camara)
    if (muelles.some((m) => !m.quieto)) pide()
    else antes = 0
  }
  /** Con lo suyo puesto, para que devuelva todo lo que pidió. */
  const suelta = () => {
    if (!taller) return
    ponSinLuz(taller, [])
    taller.desmontar()
  }
  const pide = () => {
    if (!cuadro) cuadro = requestAnimationFrame(pinta)
  }

  const mide = () => {
    const talla = tablero.mide()
    if (!talla) return
    camara.aspect = talla.w / talla.h
    camara.updateProjectionMatrix()
    // Cambiar de tamaño borra el lienzo: se repinta en el mismo turno para que no parpadee.
    cancelAnimationFrame(cuadro)
    pinta(performance.now())
  }

  /** El recuadro que ocupa un objeto visto desde lejos. */
  const recuadro = (g: T.Object3D) => {
    camara.position.copy(DESDE).add(CENTRO)
    camara.lookAt(CENTRO)
    camara.updateMatrixWorld()
    const b = new T.Box3().setFromObject(g)
    const puntos = [b.min.x, b.max.x].flatMap((x) => [b.min.y, b.max.y].flatMap((y) => [b.min.z, b.max.z].map((z) => new T.Vector3(x, y, z).project(camara))))
    const xs = puntos.map((p) => (p.x + 1) / 2)
    const ys = puntos.map((p) => (1 - p.y) / 2)
    const caja = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const
    // A su derecha y un poco abajo de la mitad: no lo tapa ni se despega de él.
    return { caja, rotulo: { x: caja[2] + 0.004, y: caja[1] + (caja[3] - caja[1]) * 0.64 } }
  }

  const muelleDe = (id: string) => {
    let m = alturas.get(id)
    if (!m) alturas.set(id, (m = new Muelle(RESORTES.suave)))
    return m
  }
  const enfoca = (id: string) => {
    const g = taller?.grupos.get(id)
    if (g) foco.set(g.position.x, g.userData.y + SUBE + 0.6, g.userData.z)
  }
  const ponDeCerca = (id: string) => {
    enfoca(id)
    for (const m of alturas.values()) m.salta(0)
    zoom.salta(1)
    muelleDe(id).salta(1)
    tablero.sombras = true
  }

  return {
    async vestir(v) {
      const mia = ++vez
      // La primera vez, por partes y soltando la pantalla entre una y otra, para que nada se sienta trabado mientras se
      // arma. Con la tarjeta ya lista no hace falta: se arma y se ve en el mismo cuadro.
      const estreno = !tablero.conLuz
      if (estreno) {
        await respira()
        if (mia !== vez) return
        void tablero.luz
        await respira()
        if (mia !== vez) return
      }
      const nuevo = armar(v)
      nuevo.escena.environment = tablero.luz
      nuevo.escena.environmentIntensity = v.noche ? 0.16 : 0.75
      ponSinLuz(nuevo, sinLuz)
      // Los programas de la tarjeta se preparan aparte, sin congelar la pantalla.
      await tablero.prepara(nuevo.escena, camara)
      if (estreno) await respira()
      // Mientras, pudo cambiar otra vez de color o cerrarse la pantalla.
      if (mia !== vez) return nuevo.desmontar()
      suelta()
      taller = nuevo
      tablero.sombras = true
      mide()
    },
    levantar(id) {
      for (const [otro, m] of alturas) if (otro !== id) m.meta = 0
      const g = id ? taller?.grupos.get(id) : undefined
      pide()
      if (!id || !g) return null
      muelleDe(id).meta = 1
      // Dónde va a quedar ya arriba, visto desde lejos: el nombre no persigue al objeto.
      g.position.y = g.userData.y + SUBE
      g.position.z = g.userData.z + (g.userData.y > 1 ? 0.35 : 0)
      g.scale.setScalar(1 + CRECE)
      const { rotulo } = recuadro(g)
      acomoda()
      return rotulo
    },
    medir: () => Object.fromEntries([...(taller?.grupos ?? [])].map(([id, g]) => [id, recuadro(g)])),
    esquinas: () => esquinasDe(taller, camara),
    acercar(id) {
      if (id) enfoca(id)
      zoom.meta = id ? 1 : 0
      pide()
    },
    desdeCerca(id) {
      ponDeCerca(id)
      zoom.meta = 0
      muelleDe(id).meta = 0
      pide()
    },
    asienta(id) {
      ponDeCerca(id)
      cancelAnimationFrame(cuadro)
      pinta(performance.now())
    },
    senalado(x, y) {
      if (!taller) return null
      const r = lienzo.getBoundingClientRect()
      rayo.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camara)
      let o: T.Object3D | null = rayo.intersectObjects(taller.escena.children, true).find((i) => i.object.renderOrder === 0)?.object ?? null
      while (o && !o.userData.id) o = o.parent
      return o ? String(o.userData.id) : null
    },
    faltan(ids) {
      for (const id of new Set([...llegan.keys(), ...ids])) {
        const nuevo = !llegan.has(id)
        const m = llegan.get(id) ?? new Muelle(RESORTES.vivo)
        llegan.set(id, m)
        if (nuevo) m.salta(1)
        // Lo que se quita se va de golpe; lo que llega, cae.
        if (ids.includes(id)) m.salta(0)
        else m.meta = 1
      }
      tablero.sombras = true
      pide()
    },
    apaga(ids) {
      sinLuz = ids
      if (taller) ponSinLuz(taller, ids)
      pide()
    },
    rotula(v) {
      taller?.repinta('letrero', (c, w, h) => {
        c.fillStyle = v.tono.letrero
        c.fillRect(0, 0, w, h)
        pintaLetrero(c, w, h, v)
      })
      pide()
    },
    quieta(si) {
      sinResorte = si
    },
    desmontar() {
      vez++
      cancelAnimationFrame(cuadro)
      suelta()
      taller = null
      tablero.suelta()
    },
  }
}
