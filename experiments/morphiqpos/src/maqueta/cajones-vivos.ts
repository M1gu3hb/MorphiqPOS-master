import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { RESORTES } from '~/tokens'

import { armarMostrador, coloca, type Mostrador } from './cajones'
import { poses, VISTA, type Pose } from './cajones-lugares'
import { billetesDe, type Escena } from './cajones-pintado'
import { Muelle } from './muelle'
import { PIDE_3D, pideTarjeta } from './tarjeta'

// EL MOSTRADOR VIVO. Se carga aparte y sólo dibuja cuando algo se mueve: el cajón que se abre y se llena, la caja que se
// levanta, las que cambian de lugar. Quieto no gasta nada.

export type MostradorVivo = {
  vestir: (e: Escena, noche: boolean) => Promise<void>
  /** Qué caja hay en ese punto de la ventana. */
  senalada: (x: number, y: number) => string | null
  /** Sin resortes: todo aparece ya en su lugar. */
  quieto: (si: boolean) => void
  desmontar: () => void
}

/** Una caja en camino: de dónde salió, a dónde va y cuánto le falta. */
type Viaje = { de: Pose; a: Pose; va: Muelle; sale: Muelle }
/** Lo que se levanta, y lo que se hace a un lado, al cambiar de lugar con otra: así no se atraviesan. */
const ARCO = { arriba: 1.9, frente: 2.1, pantalla: 0.7 } as const

const entre = (a: number, b: number, t: number) => a + (b - a) * t
const mismaPose = (a: Pose, b: Pose) => a.x === b.x && a.y === b.y && a.z === b.z && a.k === b.k && a.giro === b.giro
const todas = ({ aqui, pila }: Escena) => [aqui, ...pila].filter((c) => c !== null)
/** Lo que obliga a armarlo otra vez; lo demás se mueve, o cambia de nombre y de color ahí mismo. */
const armadoDe = (e: Escena, noche: boolean) =>
  JSON.stringify([noche, !e.aqui || !!e.aqui.ayer, e.pila.length, e.retiro !== undefined, e.cocina !== undefined, todas(e).map(({ id, llave, ayer }) => [id, llave, ayer]).sort(([a], [b]) => String(a).localeCompare(String(b)))])
/** Una caja nueva entra por delante del mostrador y baja a su lugar. */
const ENTRA = { arriba: 1.3, frente: 4.6 } as const

function poseAhora({ de, a, va, sale }: Viaje): Pose {
  const t = va.valor
  const sube = Math.sin(Math.PI * Math.min(1, Math.max(0, t)))
  const cruza = Math.abs(a.x - de.x) > 1 ? sube : 0
  // La que llega pasa por delante; la que se va, por arriba.
  const llega = a.x < de.x
  return {
    x: entre(de.x, a.x, t),
    y: entre(de.y, a.y, t) + cruza * (llega ? 0.5 : ARCO.arriba),
    z: entre(de.z, a.z, t) + (llega ? cruza * ARCO.frente : 0),
    k: entre(de.k, a.k, t),
    giro: entre(de.giro, a.giro, t),
    sale: sale.valor,
  }
}

/** Lanza un error si el equipo no tiene con qué dibujarlo: ahí va el de la versión ligera. */
export function montarMostrador({ lienzo, alPerder }: { lienzo: HTMLCanvasElement; alPerder: () => void }): MostradorVivo {
  const context = pideTarjeta(lienzo)
  if (!context) throw new Error('Sin tarjeta de video para el mostrador')
  const dibujo = new T.WebGLRenderer({ canvas: lienzo, context, ...PIDE_3D })
  dibujo.toneMapping = T.NeutralToneMapping
  dibujo.shadowMap.enabled = true
  dibujo.shadowMap.type = T.VSMShadowMap
  dibujo.shadowMap.autoUpdate = false
  // Preguntarle a la tarjeta por cada programa detiene la pantalla hasta que contesta.
  dibujo.debug.checkShaderErrors = false
  const pmrem = new T.PMREMGenerator(dibujo)
  const estudio = pmrem.fromScene(new RoomEnvironment(), 0.06)
  pmrem.dispose()
  const ojo = new T.PerspectiveCamera(17, 1, 1, 120)
  const centro = new T.Vector3(...VISTA.centro)
  const rayo = new T.Raycaster()

  let hay: Mostrador | null = null
  let armado = ''
  let vez = 0
  let cuadro = 0
  let antes = 0
  let sinResorte = false
  const viajes = new Map<string, Viaje>()
  const alto = new Muelle(RESORTES.suave)
  const fondo = new Muelle(RESORTES.firme)
  const billetes = new Muelle(RESORTES.firme)
  const cocina = new Muelle(RESORTES.firme)
  let abierta: string | null = null
  let hayAntes: Pick<Escena, 'retiro' | 'cocina'> = {}

  const pinta = () => {
    if (!hay) return
    let salto = 0
    for (const [id, viaje] of viajes) {
      const m = hay.muebles.get(id)
      if (!m) continue
      coloca(m, poseAhora(viaje))
      m.dinero(id === abierta ? Math.max(0, fondo.valor) : 0)
      if (Math.abs(viaje.a.x - viaje.de.x) > 1) salto = Math.max(salto, Math.sin(Math.PI * Math.min(1, Math.max(0, viaje.va.valor))))
    }
    hay.pantalla.position.y = alto.valor + salto * ARCO.pantalla
    hay.billetes?.(Math.max(0, Math.round(billetes.valor)))
    hay.propina?.(cocina.valor)
    dibujo.shadowMap.needsUpdate = true
    dibujo.render(hay.taller.escena, ojo)
  }
  const muelles = () => [alto, fondo, billetes, cocina, ...[...viajes.values()].flatMap((v) => [v.va, v.sale])]
  const paso = (ahora: number) => {
    cuadro = 0
    // Al volver de otra pestaña no brinca: sigue desde donde iba.
    const dt = Math.min(0.05, antes ? (ahora - antes) / 1000 : 0.016)
    antes = ahora
    const todos = muelles()
    for (const m of todos) if (sinResorte) m.salta(m.meta); else m.paso(dt)
    pinta()
    if (todos.every((m) => m.quieto)) antes = 0
    else pide()
  }
  const pide = () => {
    if (!cuadro) cuadro = requestAnimationFrame(paso)
  }

  const mide = () => {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    // El lienzo puede salirse de su hueco, por la izquierda (`--sangra`) y por la derecha, sin que la escena se agrande.
    const estilo = getComputedStyle(lienzo)
    const de = (cual: string) => parseFloat(estilo.getPropertyValue(cual)) || 0
    const sangra = de('--sangra')
    dibujo.setPixelRatio(Math.min(devicePixelRatio, 2))
    dibujo.setSize(w, h, false)
    const suyo = Math.min(w, lienzo.parentElement?.clientWidth ?? w) - sangra
    ojo.aspect = suyo / h
    ojo.position.set(...VISTA.desde).multiplyScalar(Math.max(1, VISTA.cabe / ojo.aspect)).add(centro)
    ojo.lookAt(centro)
    ojo.setViewOffset(suyo, h, -sangra - de('--corre'), 0, w, h)
    ojo.updateProjectionMatrix()
    ojo.updateMatrixWorld()
    // Cambiar de tamaño borra el lienzo: se repinta en el mismo turno para que no parpadee.
    pinta()
  }
  const orilla = new ResizeObserver(mide)
  orilla.observe(lienzo)
  const perdido = (e: Event) => {
    e.preventDefault()
    alPerder()
  }
  lienzo.addEventListener('webglcontextlost', perdido)

  /** Manda cada cosa a su lugar desde donde esté. */
  const mueve = (e: Escena, primera: boolean) => {
    const { cajas, pantalla } = poses(e)
    for (const id of viajes.keys()) if (!cajas.has(id)) viajes.delete(id)
    for (const [id, a] of cajas) {
      const v = viajes.get(id)
      if (!v) {
        const nuevo = { de: primera ? a : { ...a, y: a.y + ENTRA.arriba, z: a.z + ENTRA.frente }, a, va: new Muelle(RESORTES.suave), sale: new Muelle(RESORTES.suave) }
        if (primera) nuevo.va.salta(1)
        nuevo.va.meta = 1
        nuevo.sale.meta = a.sale
        viajes.set(id, nuevo)
      } else {
        if (!mismaPose(v.a, a)) {
          v.de = poseAhora(v)
          v.va.salta(0)
          v.va.meta = 1
        }
        v.a = a
        v.sale.meta = a.sale
      }
    }
    alto.meta = pantalla
    if (primera) alto.salta(pantalla)
    // Al cerrarse, el dinero se queda adentro como estaba.
    if (e.aqui && e.fondo !== undefined) {
      if (abierta !== e.aqui.id) fondo.salta(e.fondo)
      fondo.meta = e.fondo
      abierta = e.aqui.id
    }
    // El fajo crece desde un billete, y la propina empieza toda en piso.
    const [suFajo, suParte] = [billetesDe(e.retiro ?? 0), e.cocina ?? 0]
    if (hayAntes.retiro === undefined) billetes.salta(Math.min(1, suFajo))
    if (hayAntes.cocina === undefined) cocina.salta(0)
    billetes.meta = suFajo
    cocina.meta = suParte
    hayAntes = e
    pide()
  }

  return {
    async vestir(e, noche) {
      const mia = ++vez
      const suyo = armadoDe(e, noche)
      if (suyo !== armado) {
        const nuevo = armarMostrador(e, noche)
        nuevo.taller.escena.environment = estudio.texture
        nuevo.taller.escena.environmentIntensity = noche ? 0.2 : 0.75
        // Los programas de la tarjeta se preparan aparte, sin congelar la pantalla.
        await dibujo.compileAsync(nuevo.taller.escena, ojo)
        // Mientras, pudo cambiar otra vez o cerrarse la pantalla.
        if (mia !== vez) return nuevo.taller.desmontar()
        const primera = hay === null
        hay?.taller.desmontar()
        hay = nuevo
        armado = suyo
        mueve(e, primera)
        mide()
      } else {
        for (const c of todas(e)) hay?.muebles.get(c.id)?.viste(c)
        mueve(e, false)
      }
    },
    senalada(x, y) {
      if (!hay) return null
      const r = lienzo.getBoundingClientRect()
      rayo.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), ojo)
      let o: T.Object3D | null = rayo.intersectObjects(hay.taller.escena.children, true).find((i) => i.object.renderOrder === 0)?.object ?? null
      while (o && !o.userData.id) o = o.parent
      return o ? String(o.userData.id) : null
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
