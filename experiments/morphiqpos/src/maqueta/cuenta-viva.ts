import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import type { Renglon } from '~/data/cuenta-de-cien'
import { RESORTES } from '~/tokens'

import { armarMesa, type Mesa } from './cuenta'
import { FORMAS_DE_VER, LUGARES, lugarDeMoneda, monedasDe, type Escena, type FormaDeVer, type Lugar, type Vista } from './cuenta-lugares'
import { cabezaLista, Papel } from './cuenta-papel'
import { Muelle } from './muelle'
import { PIDE_3D, pideTarjeta } from './tarjeta'

// LA MESA VIVA (P03). Sólo dibuja cuando algo se mueve: el papel que se acomoda, las monedas que caen, lo que se quita de la
// mesa. Quieta no gasta nada. De qué forma se ve lo dice la hoja de estilos, en el lienzo:
//   --ver     `larga`, `pie` o `cerca` (maqueta/cuenta-lugares.ts)
//   --sangra  lo que el lienzo se sale por la izquierda de su lugar, en px
//   --corre, --baja  cuánto se mueve lo dibujado, en px

export type Vestida = Readonly<{ renglones: readonly Renglon[]; escena: Escena }>
export type MesaViva = {
  vestir: (que: Vestida, noche: boolean) => Promise<void>
  quieto: (si: boolean) => void
  desmontar: () => void
}
/** De dónde entra lo que se pone, y a dónde se va lo que se quita. */
const DE_ARRIBA = 3.4
const HACIA_AFUERA = 5.2
/** Una cosa tras otra, en segundos. */
const PRIMERA = 0.12
const ENTRE_UNA_Y_OTRA = 0.09

type Pie = { esta: Muelle; x: Muelle; z: Muelle; espera: number }
const esMoneda = (id: string) => id.startsWith('moneda')
const muelles = (p: Pie) => [p.esta, p.x, p.z]

/** Qué va al pie y en dónde. En el teléfono caben más juntas. */
function loQueVa({ precio, gafete, formas = [], propina = 0 }: Escena, junta: number): Map<string, Lugar> {
  const van = new Map<string, Lugar>()
  if (precio) van.set('precio', LUGARES.precio)
  if (gafete) van.set('gafete', LUGARES.gafete)
  for (const f of formas) van.set(f, { ...LUGARES[f], x: LUGARES[f].x - junta })
  const salen = monedasDe(propina)
  salen.forEach((valor, i) => {
    const n = salen.slice(0, i).filter((v) => v === valor).length
    const l = lugarDeMoneda(i, salen.length)
    van.set(`moneda-${valor}-${n}`, { ...l, x: l.x - junta * 0.5 - (junta && i ? 0.14 : 0) })
  })
  return van
}

export async function montarMesa({ lienzo, logo, nombre, alPerder }: { lienzo: HTMLCanvasElement; logo: string | null; nombre: string; alPerder: () => void }): Promise<MesaViva> {
  const context = pideTarjeta(lienzo)
  if (!context) throw new Error('Sin tarjeta de video para la mesa')
  const papel = new Papel(await cabezaLista(logo, nombre))
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, context, ...PIDE_3D })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  dibujo.shadowMap.autoUpdate = false
  dibujo.debug.checkShaderErrors = false
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const ojo = new T.PerspectiveCamera(17, 1, 1, 120)

  let hay: Mesa | null = null
  let puesta: { que: Vestida; noche: boolean } | null = null
  let armada = ''
  let vez = 0
  let cuadro = 0
  let antes = 0
  let calma = false
  const pies = new Map<string, Pie>()

  const deEstilo = (cual: string) => getComputedStyle(lienzo).getPropertyValue(cual).trim()
  const px = (cual: string) => parseFloat(deEstilo(cual)) || 0
  const formaDeVer = (): FormaDeVer => {
    const f = deEstilo('--ver')
    return f in FORMAS_DE_VER ? (f as FormaDeVer) : 'larga'
  }

  const coloca = (mesa: Mesa) => {
    for (const [id, { g, sombra }] of mesa.piezas) {
      const p = pies.get(id)
      const t = p?.esta.valor ?? 0
      g.visible = sombra.visible = t > 0.002
      if (!p) continue
      const cae = Math.max(0, 1 - t)
      // Las monedas caen; lo demás entra desde la orilla de la mesa.
      if (esMoneda(id)) g.position.set(p.x.valor, cae * DE_ARRIBA, p.z.valor)
      else g.position.set(p.x.valor + cae * HACIA_AFUERA, Math.max(0, t - 1) * 0.6, p.z.valor + cae * 1.4)
      g.rotation.z = esMoneda(id) ? cae * 1.6 : 0
      sombra.position.x = g.position.x
      sombra.position.z = g.position.z + 0.05
      const suya = sombra.material as T.MeshBasicMaterial
      suya.opacity = 0.5 * (esMoneda(id) ? Math.min(1, Math.max(0, 1 - cae * 1.6)) : 1)
    }
  }
  const pinta = () => {
    if (!hay) return
    const c = (hay.papel.image as HTMLCanvasElement).getContext('2d')
    if (c) papel.pinta(c)
    hay.papel.needsUpdate = true
    coloca(hay)
    dibujo.shadowMap.needsUpdate = true
    dibujo.render(hay.taller.escena, ojo)
  }
  const paso = (ahora: number) => {
    cuadro = 0
    const dt = Math.min(0.05, antes ? (ahora - antes) / 1000 : 0.016)
    antes = ahora
    if (calma) papel.asienta()
    let sigue = papel.paso(dt)
    for (const p of pies.values()) {
      if (calma) {
        p.espera = 0
        for (const m of muelles(p)) m.salta(m.meta)
      }
      p.espera = Math.max(0, p.espera - dt)
      if (p.espera > 0) sigue = true
      else
        for (const m of muelles(p)) {
          m.paso(dt)
          sigue ||= !m.quieto
        }
    }
    for (const [id, p] of pies) if (!p.esta.meta && p.esta.quieto) pies.delete(id)
    pinta()
    if (sigue) pide()
    else antes = 0
  }
  const pide = () => {
    cuadro ||= requestAnimationFrame(paso)
  }
  const mide = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    const sangra = px('--sangra')
    const { vista }: { vista: Vista } = FORMAS_DE_VER[formaDeVer()]
    dibujo.setPixelRatio(Math.min(devicePixelRatio, 2))
    dibujo.setSize(w, h, false)
    const suyo = Math.min(w, lienzo.parentElement?.clientWidth ?? w) - sangra
    ojo.aspect = suyo / h
    const centro = new T.Vector3(...vista.centro)
    ojo.position.set(...vista.desde).multiplyScalar(Math.max(1, vista.cabe / ojo.aspect)).add(centro)
    ojo.lookAt(centro)
    ojo.setViewOffset(suyo, h, -sangra - px('--corre'), -px('--baja'), w, h)
    ojo.updateProjectionMatrix()
    ojo.updateMatrixWorld()
    pinta()
  }

  /** Pone lo que toca y quita lo que no. */
  const mueve = (e: Escena, forma: FormaDeVer, primera: boolean) => {
    const van = loQueVa(e, FORMAS_DE_VER[forma].junta)
    for (const [id, p] of pies) if (!van.has(id)) p.esta.meta = 0
    let turno = 0
    for (const [id, a] of van) {
      let p = pies.get(id)
      if (!p) {
        p = { esta: new Muelle(esMoneda(id) ? RESORTES.vivo : RESORTES.suave), x: new Muelle(RESORTES.suave), z: new Muelle(RESORTES.suave), espera: primera ? 0 : PRIMERA + turno++ * ENTRE_UNA_Y_OTRA }
        p.x.salta(a.x)
        p.z.salta(a.z)
        if (primera) p.esta.salta(1)
        pies.set(id, p)
      }
      p.esta.meta = 1
      p.x.meta = a.x
      p.z.meta = a.z
    }
    if (e.gafete) hay?.gafete(e.gafete)
    pide()
  }

  async function vestir(que: Vestida, noche: boolean) {
    const mia = ++vez
    puesta = { que, noche }
    const forma = formaDeVer()
    const primera = hay === null
    papel.corto = forma === 'cerca'
    papel.viste(que.renglones, primera || calma)
    if (`${noche} ${forma}` === armada) return mueve(que.escena, forma, false)
    const nueva = armarMesa(noche, FORMAS_DE_VER[forma].mesa)
    nueva.taller.escena.environment = estudio.texture
    nueva.taller.escena.environmentIntensity = noche ? 0.22 : 0.78
    await dibujo.compileAsync(nueva.taller.escena, ojo)
    // Entretanto cambió otra vez: ésta ya no.
    if (mia !== vez) return nueva.taller.desmontar()
    hay?.taller.desmontar()
    hay = nueva
    armada = `${noche} ${forma}`
    mueve(que.escena, forma, primera)
    mide()
  }

  const orilla = new ResizeObserver(() => {
    mide()
    // Se volteó la tableta: la mesa es otra.
    if (puesta && armada && `${puesta.noche} ${formaDeVer()}` !== armada) vestir(puesta.que, puesta.noche).catch(alPerder)
  })
  orilla.observe(lienzo)
  const perdido = (e: Event) => {
    e.preventDefault()
    alPerder()
  }
  lienzo.addEventListener('webglcontextlost', perdido)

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
      hay?.taller.desmontar()
      hay = null
      estudio.dispose()
      dibujo.dispose()
      if (!context.isContextLost()) dibujo.forceContextLoss()
    },
  }
}
