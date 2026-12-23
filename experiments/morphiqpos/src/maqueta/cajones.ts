import * as T from 'three'

import { fajo, tarros } from './cajones-adornos'
import { ALTO, apiladas, AQUI, PILA, type Pose } from './cajones-lugares'
import { BILLETES, CREMA, cuantosDe, LETRA, MAX_BILLETES, MAX_MONEDAS, pintaFecha, pintaIniciales, pintaRotulo, TINTA, type Cajon, type Escena } from './cajones-pintado'
import { GIRO, Taller } from './taller'

// LOS CAJONES: el mostrador con las cajas del negocio. La que está debajo de la pantalla es la de este aparato; las demás
// esperan apiladas. Cada una trae su nombre y su color; la que ya tiene dueño lleva puesta su llave con sus iniciales, y
// la que se quedó abierta de otro día no cierra: le cuelga la tira de papel de ese día.

const LATON = '#e2ab49'
const ANCHO = 3.4
const FONDO = 2.7
const LARGO = 1.86
const ANCHO_LUGAR = (ANCHO - 0.5) / BILLETES.length

/** A qué parte de la imagen ligera pertenece cada cosa: `traje` es lo que lleva el color de la caja. */
export type Capa = 'traje' | 'detalle' | 'dinero' | 'llave' | 'rollo'
const capa = (g: T.Object3D, cual: Capa) => g.traverse((o) => (o.userData.capa ??= cual))

/** Una caja armada: su cajón se abre y se cierra, su dinero sube y baja, y cambia de nombre y de color, sin volver a armarla. */
export type Mueble = { g: T.Group; gaveta: T.Group; adentro: T.Group; dinero: (fondo: number) => void; viste: (c: Cajon) => void }

function billete(t: Taller, valor: string, color: string) {
  return t.tela(220, 460, (c, w, h) => {
    c.fillStyle = color
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#ffffff66'
    c.lineWidth = 7
    c.strokeRect(16, 16, w - 32, h - 32)
    c.fillStyle = '#ffffff40'
    c.beginPath()
    c.ellipse(w / 2, h * 0.36, 58, 78, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#ffffffee'
    c.font = `600 86px ${LETRA}`
    c.textAlign = 'center'
    c.fillText(valor, w / 2, h - 62)
  })
}

/** Los fajos y las monedas: ya están todos; con cada cantidad se enseñan los que tocan. */
function dinero(t: Taller) {
  const punto = new T.Object3D()
  const monton = (forma: T.BufferGeometry, traje: T.Material | T.Material[], cuantos: number, acomoda: (j: number) => void) => {
    const m = new T.InstancedMesh(forma, traje, cuantos)
    for (let j = 0; j < cuantos; j++) {
      punto.rotation.set(0, 0, 0)
      acomoda(j)
      punto.updateMatrix()
      m.setMatrixAt(j, punto.matrix)
    }
    m.castShadow = m.receiveShadow = true
    // Se enseñan más o menos de los que hay: que no los descarte por el tamaño con que nacieron.
    m.frustumCulled = false
    return m
  }
  const montones = BILLETES.map((b, i) => {
    const x = (i - 2) * ANCHO_LUGAR
    const papel = t.material(b.color, { roughness: 0.85, clearcoat: 0 })
    const cara = t.material('#ffffff', { map: billete(t, b.valor, b.color), roughness: 0.85, clearcoat: 0 })
    const metal = i % 2 ? t.material('#cfd3da', { metalness: 0.7, roughness: 0.32 }) : t.material('#e4b552', { metalness: 0.65, roughness: 0.32 })
    const radio = 0.15 - i * 0.012
    return {
      billetes: monton(new T.BoxGeometry(ANCHO_LUGAR - 0.12, 0.03, 1.08), [papel, papel, cara, papel, papel, papel], MAX_BILLETES, (j) => {
        punto.position.set(x + (j % 3) * 0.006, 0.06 + j * 0.032, 0.02 + (j % 2) * 0.014)
        punto.rotation.y = ((j * 7) % 5) * 0.008 - 0.016
      }),
      monedas: monton(new T.CylinderGeometry(radio, radio, 0.045, 40), metal, MAX_MONEDAS, (j) => punto.position.set(x + (j % 2) * 0.012, 0.07 + j * 0.048, -0.72)),
    }
  })
  return {
    todo: montones.flatMap((m) => [m.billetes, m.monedas]),
    pon: (fondo: number) =>
      montones.forEach((m, i) => {
        const n = cuantosDe(fondo, i)
        m.billetes.count = n.billetes
        m.monedas.count = n.monedas
      }),
  }
}

/** La tira de papel del otro día: sale del cajón, dobla en la orilla y cuelga. */
function rollo(t: Taller, fecha: readonly [string, string], x: number) {
  const camino = new T.CatmullRomCurve3(
    [
      [0.3, -0.7],
      [0.44, -0.2],
      [0.46, 0.1],
      [0.3, 0.27],
      [-0.1, 0.24],
      [-0.36, 0.27],
      [-0.445, 0.44],
      [-0.45, 0.8],
      [-0.38, 1.08],
      [-0.24, 1.02],
      [-0.26, 0.88],
    ].map(([y, z]) => new T.Vector3(0, y, z)),
  )
  const n = 90
  const medio = 0.27
  const pos: number[] = []
  const uv: number[] = []
  const cual: number[] = []
  for (let i = 0; i <= n; i++) {
    const p = camino.getPointAt(i / n)
    for (const s of [-1, 1]) {
      pos.push(p.x + s * medio, p.y, p.z)
      uv.push((s + 1) / 2, 1 - i / n)
    }
    if (i < n) cual.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  }
  const forma = new T.BufferGeometry()
  forma.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  forma.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  forma.setIndex(cual)
  forma.computeVertexNormals()
  const cara = t.tela(330, 1400, (c, w, h) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, w, h)
    c.fillStyle = TINTA
    c.globalAlpha = 0.72
    for (let i = 0; i < 40; i++) {
      const y = 40 + i * 34
      if (y > 610 && y < 850) continue
      c.fillRect(30, y, 90 + ((i * 53) % 90), 9)
      c.fillRect(w - 92, y, 62, 9)
    }
    c.globalAlpha = 1
    pintaFecha(c, fecha, [0, 610, w, 238])
  })
  const o = t.pon(forma, t.material('#ffffff', { map: cara, roughness: 0.92, clearcoat: 0, side: T.DoubleSide }), x, 0, 0)
  o.name = 'rollo'
  // Dónde va la fecha, para la ligera.
  o.userData.fecha = [camino.getPointAt(0.445).setX(-medio), camino.getPointAt(0.6).setX(medio)]
}

/** La llave de quien la tiene, con sus iniciales colgando. */
function llave(t: Taller, iniciales: string) {
  const laton = t.material(LATON, { metalness: 0.55, roughness: 0.3 })
  t.caja(0.07, 0.2, 0.14, 0.03, laton, 0, 0, 0.1)
  t.pon(new T.TorusGeometry(0.1, 0.022, 10, 30), laton, 0, -0.1, 0.16).rotation.y = 0.5
  const cara = t.tela(256, 256, (c, w, h) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, w, h)
    pintaIniciales(c, iniciales, [0, 0, w, h])
  })
  t.dentro(0, -0.365, 0.17, (g) => {
    g.rotation.z = -0.07
    t.tubo(0.25, 0.25, 0.05, t.material('#ffffff', { roughness: 0.5 }), 0, 0, 0, 48).rotation.x = GIRO
    const letras = t.pon(new T.CircleGeometry(0.242, 48), t.material('#ffffff', { map: cara, roughness: 0.5 }), 0, 0, 0.028)
    letras.castShadow = false
    letras.name = 'ficha'
  })
}

function mueble(t: Taller, c: Cajon, g: T.Group): Mueble {
  const sombrio = (color: string) => `#${new T.Color(color).multiplyScalar(0.62).getHexString()}`
  const traje = t.material(c.color, { roughness: 0.5, clearcoat: 0.25 })
  const oscuro = t.material(sombrio(c.color))
  const letrero = (nombre: string) => (lienzo: CanvasRenderingContext2D, w: number, h: number) => {
    lienzo.fillStyle = CREMA
    lienzo.fillRect(0, 0, w, h)
    pintaRotulo(lienzo, nombre, [0, 0, w, h])
  }
  const vestida = (o: T.Object3D) => capa(o, 'traje')
  vestida(t.caja(ANCHO, ALTO, FONDO, 0.1, traje, 0, ALTO / 2, 0))
  // La boca: lo oscuro que se ve atrás del cajón cuando sale.
  t.lamina(ANCHO - 0.24, ALTO - 0.22, new T.MeshBasicMaterial({ color: '#0d0a12' }), 0, ALTO / 2, FONDO / 2 + 0.004)
  const fajos = dinero(t)
  let adentro = new T.Group()
  const gaveta = t.dentro(0, ALTO / 2, FONDO / 2 + 0.05, () => {
    adentro = t.dentro(0, 0, 0, () => {
      const forro = t.material('#34303c', { roughness: 0.8 })
      const z = -LARGO / 2 - 0.02
      t.caja(ANCHO - 0.34, 0.05, LARGO, 0.02, forro, 0, 0.01, z)
      for (const x of [-1, 1]) t.caja(0.06, 0.5, LARGO, 0.02, forro, (x * (ANCHO - 0.34)) / 2, 0.07, z)
      for (let i = 1; i < BILLETES.length; i++) t.caja(0.035, 0.24, LARGO, 0.015, forro, (i - 2.5) * ANCHO_LUGAR, 0.12, z)
      t.caja(ANCHO - 0.4, 0.24, 0.035, 0.015, forro, 0, 0.12, -1.5)
      capa(t.dentro(0, 0, -0.92, (d) => void d.add(...fajos.todo)), 'dinero')
    })
    vestida(t.caja(ANCHO - 0.14, ALTO - 0.14, 0.13, 0.05, traje, 0, 0, 0))
    // El rótulo con su nombre, en su marco.
    vestida(t.caja(1.86, 0.52, 0.05, 0.05, oscuro, -0.52, 0.06, 0.06))
    const nombre = t.tela(830, 200, letrero(c.nombre), `rotulo ${c.id}`)
    t.lamina(1.74, 0.42, t.material('#ffffff', { map: nombre, roughness: 0.75, clearcoat: 0 }), -0.52, 0.06, 0.088).name = 'rotulo'
    vestida(t.caja(0.9, 0.07, 0.12, 0.03, oscuro, -0.52, -0.31, 0.08))
    // La cerradura.
    t.tubo(0.13, 0.13, 0.07, t.material(LATON, { metalness: 0.55, roughness: 0.3 }), 1.32, 0.17, 0.08).rotation.x = GIRO
    t.caja(0.035, 0.12, 0.02, 0.01, TINTA, 1.32, 0.17, 0.118)
    if (c.llave) capa(t.dentro(1.32, 0.17, 0.05, () => llave(t, c.llave ?? '')), 'llave')
    if (c.ayer) capa(t.dentro(0, 0, 0, () => rollo(t, c.ayer!, 0.7)), 'rollo')
  })
  capa(g, 'detalle')
  let puesta = c
  const viste = (nueva: Cajon) => {
    if (nueva.nombre !== puesta.nombre) t.repinta(`rotulo ${c.id}`, letrero(nueva.nombre))
    if (nueva.color !== puesta.color) {
      traje.color.set(nueva.color)
      oscuro.color.set(sombrio(nueva.color))
    }
    puesta = nueva
  }
  return { g, gaveta, adentro, dinero: fajos.pon, viste }
}

/** La pantalla de este aparato, sobre su caja. Apagada: no se puede cobrar en ella. */
function pantalla(t: Taller, apagada: boolean) {
  const cara = t.tela(760, 520, (c, w, h) => {
    const d = c.createLinearGradient(0, 0, w, h)
    if (apagada) {
      d.addColorStop(0, '#2b2735')
      d.addColorStop(1, TINTA)
    } else {
      d.addColorStop(0, '#f7f4ff')
      d.addColorStop(0.5, '#b9a4ff')
      d.addColorStop(1, '#7c4dff')
    }
    c.fillStyle = d
    c.fillRect(0, 0, w, h)
    const pieza = (x: number, y: number, a: number, b: number, r: number) => {
      c.beginPath()
      c.roundRect(x, y, a, b, r)
      c.fill()
    }
    c.fillStyle = apagada ? '#ffffff14' : '#ffffffe0'
    pieza(34, 34, 62, h - 68, 26)
    for (let i = 0; i < 6; i++) pieza(128 + (i % 3) * 132, 34 + Math.floor(i / 3) * 228, 116, 210, 22)
    pieza(w - 214, 34, 180, h - 68, 26)
    c.fillStyle = apagada ? '#ffffff18' : TINTA
    pieza(w - 194, h - 116, 140, 58, 29)
  })
  t.caja(0.95, 0.07, 0.8, 0.03, '#d7d3de', 0, 0.035, -0.1)
  t.caja(0.2, 0.62, 0.1, 0.04, '#d7d3de', 0, 0.36, -0.22).rotation.x = 0.18
  t.dentro(0, 0.98, 0, (g) => {
    g.rotation.x = -0.2
    t.caja(2.02, 1.42, 0.1, 0.08, TINTA, 0, 0, 0)
    t.lamina(1.88, 1.28, new T.MeshBasicMaterial({ map: cara, toneMapped: false }), 0, 0, 0.054)
  })
}

function alumbra(t: Taller) {
  const sol = new T.DirectionalLight(t.noche ? '#9aa4ff' : '#fff4e6', t.noche ? 0.7 : 2.2)
  sol.position.set(-5, 10, 8)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 5
  sol.shadow.blurSamples = 14
  sol.shadow.bias = -0.0005
  Object.assign(sol.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 })
  t.escena.add(sol)
  if (!t.noche) return
  // De noche alumbra una lámpara sobre el mostrador.
  for (const [x, y, z, fuerza] of [[-1.6, 4.6, 3.4, 46], [2.6, 4.4, 2, 26]] as const) {
    const l = new T.PointLight('#ffcf9a', fuerza, 14, 1.8)
    l.position.set(x, y, z)
    t.escena.add(l)
  }
}

/** Pone una caja en su lugar, con su cajón tan salido como diga. */
export function coloca({ g, gaveta, adentro }: Mueble, p: Pose) {
  g.position.set(p.x, p.y, p.z)
  g.scale.setScalar(p.k)
  g.rotation.y = p.giro
  gaveta.position.z = FONDO / 2 + 0.05 + p.sale * LARGO
  adentro.visible = p.sale > 0.02
}

export type Mostrador = {
  taller: Taller
  muebles: ReadonlyMap<string, Mueble>
  pantalla: T.Group
  /** Cuántos billetes hay en el fajo del candado. */
  billetes?: (n: number) => void
  /** Qué parte de la propina va al tarro de cocina. */
  propina?: (cocina: number) => void
}

export function armarMostrador({ aqui, pila, retiro, cocina }: Escena, noche: boolean): Mostrador {
  const t = new Taller(noche)
  // La cubierta del mostrador.
  t.caja(10.2, 0.34, 7.2, 0.17, '#f6ecdd', 0.7, -0.18, 0.35)
  const muebles = new Map<string, Mueble>()
  for (const c of [...(aqui ? [aqui] : []), ...pila]) t.objeto(c.id, 0, 0, 0, (g) => void muebles.set(c.id, mueble(t, c, g)))
  const suya = t.dentro(AQUI.x, 0, AQUI.z, (g) => {
    g.scale.setScalar(AQUI.k)
    t.dentro(0, 0, -0.35, () => pantalla(t, !aqui || !!aqui.ayer))
  })
  if (aqui) t.sombra(AQUI.x, 0.004, AQUI.z + 0.1, 5.4, 4.6, 0.5)
  else t.sombra(AQUI.x, 0.004, AQUI.z - 0.5, 2.1, 1.9, 0.42)
  const k = apiladas(pila.length)
  if (pila.length) t.sombra(PILA.x, 0.004, PILA.z + 0.1, 4.4 * k, 3.7 * k, 0.5)
  const billetes = retiro === undefined ? undefined : fajo(t, muebles.get(aqui?.id ?? '')?.gaveta)
  const propina = cocina === undefined ? undefined : tarros(t)
  alumbra(t)
  return { taller: t, muebles, pantalla: suya, billetes, propina }
}
