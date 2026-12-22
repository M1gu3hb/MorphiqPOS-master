import * as T from 'three'

import { GIRO, Taller } from '~/maqueta/taller'

// LOS CAJONES: el mostrador con las cajas del negocio. La que está debajo de la terminal es la de este aparato; las demás
// esperan apiladas. Cada una trae su nombre pintado y su color; la que ya tiene dueño lleva puesta su llave con sus
// iniciales, y la que se quedó abierta de otro día no cierra: le cuelga el rollo de ayer.

export type Cajon = {
  id: string
  nombre: string
  color: string
  /** Las iniciales de quien la tiene. Sin ellas, está libre y no lleva llave. */
  llave?: string
  /** Cuánto sale el cajón: 0 cerrado, 1 abierto. */
  sale?: number
  /** Con cuánto abre, en pesos: llena el cajón. */
  fondo?: number
  /** Se quedó abierta de otro día: la fecha que se lee en el rollo que cuelga. */
  ayer?: string
}
export type Mostrador = {
  noche: boolean
  aqui: Cajon | null
  pila: readonly Cajon[]
  /** De las apiladas, la que se tocó: se levanta y se adelanta. */
  asoma?: string
  /** Sin letras: para la imagen de la versión ligera. */
  enBlanco?: boolean
}

const LETRA = 'Geist, sans-serif'
const TINTA = '#17131f'
const CREMA = '#fbf3e6'
const LATON = '#e2ab49'
export const ANCHO = 3.4
export const ALTO = 0.94
const FONDO = 2.7
const LARGO = 1.86

/** Los cinco lugares de billetes: su color y cuántos lleva un fondo de $2,000. */
const BILLETES = [
  { valor: '500', color: '#6d92dd', tantos: 0 },
  { valor: '200', color: '#69b07c', tantos: 3 },
  { valor: '100', color: '#e07a5c', tantos: 6 },
  { valor: '50', color: '#dc7fb0', tantos: 10 },
  { valor: '20', color: '#5fb9c4', tantos: 10 },
] as const

/** Parte un nombre largo en dos renglones parejos. */
export function enDos(nombre: string): string[] {
  const p = nombre.split(' ')
  if (p.length < 2) return [nombre]
  let mejor: string[] = [nombre]
  for (let i = 1; i < p.length; i++) {
    const r = [p.slice(0, i).join(' '), p.slice(i).join(' ')]
    if (Math.max(...r.map((s) => s.length)) < Math.max(...mejor.map((s) => s.length))) mejor = r
  }
  return mejor
}

function rotulo(t: Taller, nombre: string) {
  return t.tela(830, 200, (c, w, h) => {
    c.fillStyle = CREMA
    c.fillRect(0, 0, w, h)
    if (!nombre) return
    c.fillStyle = TINTA
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    const cabe = (s: string, talla: number) => {
      c.font = `500 ${talla}px ${LETRA}`
      return Math.min(talla, (talla * (w - 70)) / Math.max(1, c.measureText(s).width))
    }
    let renglones = [nombre]
    let talla = cabe(nombre, 118)
    if (talla < 74) {
      renglones = enDos(nombre)
      talla = Math.min(...renglones.map((r) => cabe(r, 76)))
    }
    c.font = `500 ${talla}px ${LETRA}`
    renglones.forEach((r, i) => c.fillText(r, w / 2, h / 2 + 6 + (i - (renglones.length - 1) / 2) * talla * 1.1))
  })
}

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

/** El dinero del fondo: los fajos crecen con lo que se elige. */
function dinero(t: Taller, fondo: number) {
  const k = fondo / 2000
  const ancho = (ANCHO - 0.5) / BILLETES.length
  BILLETES.forEach((b, i) => {
    const x = (i - 2) * ancho
    const muchos = fondo > 6000 && b.valor === '500' ? 10 : b.tantos * k
    const n = Math.min(15, Math.round(muchos))
    for (let j = 0; j < n; j++) {
      const alto = j === n - 1
      const papel = t.material(b.color, { roughness: 0.85, clearcoat: 0 })
      const cara = alto ? t.material('#ffffff', { map: billete(t, b.valor, b.color), roughness: 0.85, clearcoat: 0 }) : papel
      const o = t.pon(new T.BoxGeometry(ancho - 0.12, 0.03, 1.08), [papel, papel, cara, papel, papel, papel], x + (j % 3) * 0.006, 0.06 + j * 0.032, 0.02 + (j % 2) * 0.014)
      o.rotation.y = ((j * 7) % 5) * 0.008 - 0.016
    }
    // Las monedas, adelante.
    const monedas = Math.min(7, Math.round((5 - i * 0.7) * k))
    for (let j = 0; j < monedas; j++) t.tubo(0.15 - i * 0.012, 0.15 - i * 0.012, 0.045, i % 2 ? t.material('#cfd3da', { metalness: 0.7, roughness: 0.32 }) : t.material('#e4b552', { metalness: 0.65, roughness: 0.32 }), x + (j % 2) * 0.012, 0.07 + j * 0.048, -0.72)
  })
}

/** Una tira de papel que sale del cajón, dobla en la orilla y cuelga. */
function rollo(t: Taller, fecha: string, x: number, z: number) {
  const camino = new T.CatmullRomCurve3([
    new T.Vector3(0, 0.3, -0.7),
    new T.Vector3(0, 0.44, -0.2),
    new T.Vector3(0, 0.46, 0.1),
    new T.Vector3(0, 0.3, 0.27),
    new T.Vector3(0, -0.1, 0.24),
    new T.Vector3(0, -0.36, 0.27),
    new T.Vector3(0, -0.445, 0.44),
    new T.Vector3(0, -0.45, 0.8),
    new T.Vector3(0, -0.38, 1.08),
    new T.Vector3(0, -0.24, 1.02),
    new T.Vector3(0, -0.26, 0.88),
  ])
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
    c.fillStyle = '#17131f'
    for (let i = 0; i < 40; i++) {
      const y = 40 + i * 34
      if (y > 610 && y < 850) continue
      c.globalAlpha = 0.72
      c.fillRect(30, y, 90 + ((i * 53) % 90), 9)
      c.fillRect(w - 92, y, 62, 9)
    }
    c.globalAlpha = 1
    if (!fecha) return
    c.textAlign = 'center'
    const [dia = '', mes = ''] = fecha.split(' ')
    c.font = `600 138px ${LETRA}`
    c.fillText(dia, w / 2, 752)
    c.font = `500 62px ${LETRA}`
    c.fillText(mes, w / 2, 822)
  })
  const o = t.pon(forma, t.material('#ffffff', { map: cara, roughness: 0.92, clearcoat: 0, side: T.DoubleSide }), x, 0, z)
  o.receiveShadow = true
  // Dónde va la fecha, para la ligera.
  o.name = 'rollo'
  o.userData.fecha = [camino.getPointAt(0.445).setX(-medio), camino.getPointAt(0.6).setX(medio)]
}

/** La llave de quien la tiene, con sus iniciales colgando. */
function llave(t: Taller, iniciales: string, blanco: boolean) {
  const laton = t.material(LATON, { metalness: 0.55, roughness: 0.3 })
  t.caja(0.07, 0.2, 0.14, 0.03, laton, 0, 0, 0.1)
  const aro = t.pon(new T.TorusGeometry(0.1, 0.022, 10, 30), laton, 0, -0.1, 0.16)
  aro.rotation.y = 0.5
  const cara = t.tela(256, 256, (c, w) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, w, w)
    if (blanco) return
    c.fillStyle = TINTA
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `600 112px ${LETRA}`
    c.fillText(iniciales, w / 2, w / 2 + 8)
  })
  t.dentro(0, -0.365, 0.17, (g) => {
    g.rotation.z = -0.07
    const papel = t.material('#ffffff', { roughness: 0.5 })
    const ficha = t.tubo(0.25, 0.25, 0.05, papel, 0, 0, 0, 48)
    ficha.rotation.x = GIRO
    const letras = t.pon(new T.CircleGeometry(0.242, 48), t.material('#ffffff', { map: cara, roughness: 0.5 }), 0, 0, 0.028)
    letras.castShadow = false
    letras.name = 'ficha'
  })
}

export function cajon(t: Taller, c: Cajon, blanco = false) {
  const sale = (c.sale ?? 0) * LARGO
  const oscuro = '#' + new T.Color(c.color).multiplyScalar(0.62).getHexString()
  const traje = t.material(c.color, { roughness: 0.5, clearcoat: 0.25 })
  t.caja(ANCHO, ALTO, FONDO, 0.1, traje, 0, ALTO / 2, 0)
  // La boca: lo oscuro que se ve atrás del cajón cuando sale.
  t.lamina(ANCHO - 0.24, ALTO - 0.22, new T.MeshBasicMaterial({ color: '#0d0a12' }), 0, ALTO / 2, FONDO / 2 + 0.004)
  t.dentro(0, ALTO / 2, FONDO / 2 + 0.05 + sale, () => {
    if (sale > 0.05) {
      const adentro = t.material('#34303c', { roughness: 0.8 })
      const z = -LARGO / 2 - 0.02
      t.caja(ANCHO - 0.34, 0.05, LARGO, 0.02, adentro, 0, 0.01, z)
      for (const x of [-1, 1]) t.caja(0.06, 0.5, LARGO, 0.02, adentro, (x * (ANCHO - 0.34)) / 2, 0.07, z)
      const ancho = (ANCHO - 0.5) / 5
      for (let i = 1; i < 5; i++) t.caja(0.035, 0.24, LARGO, 0.015, adentro, (i - 2.5) * ancho, 0.12, z)
      t.caja(ANCHO - 0.4, 0.24, 0.035, 0.015, adentro, 0, 0.12, -1.5)
      if (c.fondo) t.dentro(0, 0, -0.92, () => dinero(t, c.fondo ?? 0))
    }
    t.caja(ANCHO - 0.14, ALTO - 0.14, 0.13, 0.05, traje, 0, 0, 0)
    // El rótulo con su nombre, en su marco.
    t.caja(1.86, 0.52, 0.05, 0.05, oscuro, -0.52, 0.06, 0.06)
    t.lamina(1.74, 0.42, t.material('#ffffff', { map: rotulo(t, blanco ? '' : c.nombre), roughness: 0.75, clearcoat: 0 }), -0.52, 0.06, 0.088).name = `rotulo:${c.id}`
    t.caja(0.9, 0.07, 0.12, 0.03, oscuro, -0.52, -0.31, 0.08)
    // La cerradura.
    t.tubo(0.13, 0.13, 0.07, t.material(LATON, { metalness: 0.55, roughness: 0.3 }), 1.32, 0.17, 0.08).rotation.x = GIRO
    if (c.llave) t.dentro(1.32, 0.17, 0.05, () => llave(t, c.llave ?? '', blanco))
    else t.caja(0.035, 0.12, 0.02, 0.01, TINTA, 1.32, 0.17, 0.118)
    if (c.ayer) rollo(t, blanco ? '' : c.ayer, 0.7, 0)
  })
}

/** La terminal de este aparato, sobre su caja. */
function terminal(t: Taller, dormida: boolean) {
  const cara = t.tela(760, 520, (c, w, h) => {
    const d = c.createLinearGradient(0, 0, w, h)
    if (dormida) {
      d.addColorStop(0, '#2b2735')
      d.addColorStop(1, '#17131f')
    } else {
      d.addColorStop(0, '#f7f4ff')
      d.addColorStop(0.5, '#b9a4ff')
      d.addColorStop(1, '#7c4dff')
    }
    c.fillStyle = d
    c.fillRect(0, 0, w, h)
    c.fillStyle = dormida ? '#ffffff14' : '#ffffffe0'
    const pieza = (x: number, y: number, a: number, b: number, r: number) => {
      c.beginPath()
      c.roundRect(x, y, a, b, r)
      c.fill()
    }
    pieza(34, 34, 62, h - 68, 26)
    for (let i = 0; i < 6; i++) pieza(128 + (i % 3) * 132, 34 + Math.floor(i / 3) * 228, 116, 210, 22)
    pieza(w - 214, 34, 180, h - 68, 26)
    c.fillStyle = dormida ? '#ffffff18' : TINTA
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

export const LUGAR = { aqui: [-1.55, 0, 0.35, 1.22], pila: [2.75, 0, -1.55, 0.94] } as const

export function armarMostrador(v: Mostrador) {
  const t = new Taller(v.noche)
  // La cubierta del mostrador.
  t.caja(10.2, 0.34, 7.2, 0.17, '#f6ecdd', 0.7, -0.18, 0.35)
  const [ax, ay, az, ak] = LUGAR.aqui
  t.objeto('aqui', ax, ay, az, (g) => {
    g.scale.setScalar(ak)
    if (v.aqui) cajon(t, v.aqui, v.enBlanco)
    t.dentro(0, v.aqui ? ALTO : 0, -0.35, () => terminal(t, !v.aqui || !!v.aqui.ayer))
  })
  const [px, py, pz, pk] = LUGAR.pila
  const tocada = v.pila.findIndex((c) => c.id === v.asoma)
  v.pila.forEach((c, i) => {
    const asoma = i === tocada
    // Las de arriba le hacen lugar.
    const alza = asoma ? 0.26 : i < tocada ? 0.52 : 0
    t.objeto(c.id, px, py + (v.pila.length - 1 - i) * (ALTO + 0.03) * pk + alza, pz + (asoma ? 0.42 : 0), (g) => {
      g.scale.setScalar(pk)
      g.rotation.y = v.enBlanco ? 0 : [-0.03, 0.035, -0.015][i % 3]!
      cajon(t, c, v.enBlanco)
    })
  })
  if (v.aqui) t.sombra(ax, 0.004, az + 0.1, 5.4, 4.6, 0.5)
  else t.sombra(ax, 0.004, az - 0.5, 2.1, 1.9, 0.42)
  if (v.pila.length) t.sombra(px, 0.004, pz + 0.1, 4.4, 3.7, 0.5)
  alumbra(t)
  return t
}
