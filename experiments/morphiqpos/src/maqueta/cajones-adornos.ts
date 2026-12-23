import * as T from 'three'

import { corrido, FAJO, GRUESO, TARROS } from './cajones-lugares'
import { BILLETES, CREMA, LETRA, MAX_FAJO, MONEDAS, monedasDe, pintaRotulo, TINTA } from './cajones-pintado'
import { GIRO, type Taller } from './taller'

// LO QUE SE SUMA AL MOSTRADOR en «Retiros y corte» (P05): el fajo con su candado, y los dos tarros en que se reparte la
// propina. Todo se arma una vez; con cada cantidad se enseñan los billetes y las monedas que tocan.

const ACERO = '#d5d9e0'
const LATON = '#e2ab49'
const CIEN = BILLETES[2]

/** Para la imagen ligera: a qué pertenece cada cosa. */
const llama = (g: T.Object3D, capa: string) => g.traverse((o) => (o.userData.capa ??= capa))

/** El candado del PIN: cuatro puntos en su carátula. */
function candado(t: Taller, x: number, y: number, z: number, k: number, giro: number) {
  return t.dentro(x, y, z, (g) => {
    g.scale.setScalar(k)
    g.rotation.y = giro
    t.caja(1.36, 1.06, 0.5, 0.16, t.material(LATON, { metalness: 0.45, roughness: 0.34, clearcoat: 0.3 }), 0, 0.53, 0)
    const arco = new T.CatmullRomCurve3([[-0.42, 0.9], [-0.42, 1.36], [-0.3, 1.66], [0, 1.78], [0.3, 1.66], [0.42, 1.36], [0.42, 0.9]].map(([a, b]) => new T.Vector3(a, b, 0)))
    t.pon(new T.TubeGeometry(arco, 48, 0.115, 16), t.material(ACERO, { metalness: 0.7, roughness: 0.28 }))
    t.caja(1.06, 0.4, 0.05, 0.05, TINTA, 0, 0.53, 0.245)
    const punto = new T.MeshBasicMaterial({ color: CREMA, toneMapped: false })
    for (let i = 0; i < 4; i++) t.pon(new T.SphereGeometry(0.066, 20, 14), punto, (i - 1.5) * 0.23, 0.53, 0.262).castShadow = false
    llama(g, 'candado')
  })
}

function caraDeCien(t: Taller) {
  return t.tela(460, 220, (c, w, h) => {
    c.fillStyle = CIEN.color
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#ffffff66'
    c.lineWidth = 7
    c.strokeRect(14, 14, w - 28, h - 28)
    c.fillStyle = '#ffffff40'
    c.beginPath()
    c.ellipse(w * 0.3, h / 2, 74, 62, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#ffffffee'
    c.font = `600 92px ${LETRA}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(CIEN.valor, w * 0.73, h * 0.53)
  })
}

/** Muchas iguales en una sola pieza. */
function muchas(forma: T.BufferGeometry, traje: T.Material | T.Material[], cuantas: number, acomoda: (punto: T.Object3D, i: number) => void) {
  const punto = new T.Object3D()
  const m = new T.InstancedMesh(forma, traje, cuantas)
  for (let i = 0; i < cuantas; i++) {
    acomoda(punto, i)
    punto.updateMatrix()
    m.setMatrixAt(i, punto.matrix)
  }
  m.castShadow = m.receiveShadow = true
  // Se enseñan más o menos de las que hay: que no las descarte por el tamaño con que nacieron.
  m.frustumCulled = false
  return m
}

/**
 * Desde cuánto pide PIN: ese dinero en billetes de cien, con el candado encima. Sin billetes es «siempre»: el candado
 * pasa al cajón. Devuelve cómo poner cuántos hay.
 */
export function fajo(t: Taller, gaveta?: T.Object3D): (billetes: number) => void {
  const mancha = t.sombra(FAJO.x, 0.006, FAJO.z + 0.1, 4, 2.5, 0.5)
  const canto = t.material(CIEN.color, { roughness: 0.85, clearcoat: 0 })
  const cara = t.material('#ffffff', { map: caraDeCien(t), roughness: 0.85, clearcoat: 0 })
  const billetes = muchas(new T.BoxGeometry(2.5, GRUESO * 0.9, 1.24), [canto, canto, cara, canto, canto, canto], MAX_FAJO, (p, j) => {
    const { x, z } = corrido(j)
    p.position.set(x, GRUESO * (j + 0.5), z)
    p.rotation.y = ((j * 11) % 7) * 0.007 - 0.02
  })
  billetes.userData.capa = 'fajo'
  let encima = new T.Group()
  const todo = t.dentro(FAJO.x, FAJO.y, FAJO.z, (g) => {
    g.rotation.y = -0.12
    g.add(billetes)
    encima = candado(t, -0.52, 0, -0.02, 0.96, -0.1)
  })
  const delCajon = gaveta ? candado(t, 0.98, -0.62, 0.36, 0.62, 0) : null
  if (delCajon) gaveta?.add(delCajon)
  return (n) => {
    todo.visible = mancha.visible = n > 0
    if (delCajon) delCajon.visible = n === 0
    billetes.count = n
    encima.position.y = n * GRUESO
  }
}

const RADIO = 0.98
const ALTO = 2.75
/** Monedas por capa: siete alrededor y una al centro. */
const CAPA = 8
const esDeOro = (i: number) => (i * 5) % 7 < 5

function tarro(t: Taller, nombre: keyof typeof TARROS): (monedas: number) => void {
  const { x, z } = TARROS[nombre]
  const forma = new T.CylinderGeometry(0.27, 0.27, 0.075, 36)
  const todas = Array.from({ length: MONEDAS }, (_, i) => i)
  const montones = [
    { cuales: todas.filter(esDeOro), traje: t.material('#eab94f', { metalness: 0.62, roughness: 0.32 }) },
    { cuales: todas.filter((i) => !esDeOro(i)), traje: t.material('#d3d7de', { metalness: 0.68, roughness: 0.32 }) },
  ].map(({ cuales, traje }) => {
    const monedas = muchas(forma, traje, cuales.length, (p, k) => {
      const i = cuales[k]!
      const capa = Math.floor(i / CAPA)
      const en = i % CAPA
      const a = (en / (CAPA - 1)) * Math.PI * 2 + capa * 0.55
      const r = en === CAPA - 1 ? 0 : 0.6
      p.position.set(Math.cos(a) * r, 0.13 + capa * 0.13 + (en % 3) * 0.02, Math.sin(a) * r)
      p.rotation.set((((i * 13) % 9) - 4) * 0.055, 0, (((i * 17) % 9) - 4) * 0.055)
    })
    monedas.userData.capa = 'monedas'
    return { monedas, cuales }
  })
  t.sombra(x, 0.005, z + 0.05, 3.2, 3, 0.45)
  t.dentro(x, 0, z, (g) => {
    g.name = nombre
    g.add(...montones.map((m) => m.monedas))
    const vidrio = t.material('#ffffff', { transparent: true, opacity: 0.2, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: T.DoubleSide })
    const pared = t.torno([[RADIO - 0.08, 0.02], [RADIO, 0.1], [RADIO, ALTO - 0.5], [RADIO - 0.1, ALTO - 0.24], [RADIO - 0.1, ALTO]], vidrio, 0, 0, 0)
    pared.renderOrder = 3
    const boca = t.pon(new T.TorusGeometry(RADIO - 0.09, 0.055, 12, 60), t.material('#ffffff', { transparent: true, opacity: 0.75, roughness: 0.1, clearcoat: 1 }), 0, ALTO, 0)
    boca.rotation.x = GIRO
    // La etiqueta, curva como el tarro y vuelta hacia quien la lee.
    const letrero = t.tela(760, 260, (c, w, h) => {
      c.fillStyle = CREMA
      c.fillRect(0, 0, w, h)
      pintaRotulo(c, nombre, [0, 0, w, h])
    })
    const ancho = 0.86
    const etiqueta = t.pon(new T.CylinderGeometry(RADIO + 0.015, RADIO + 0.015, 0.6, 40, 1, true, -ancho, ancho * 2), t.material('#ffffff', { map: letrero, roughness: 0.7, clearcoat: 0 }), 0, 1.72, 0)
    etiqueta.name = 'etiqueta'
    etiqueta.rotation.y = -0.32
    etiqueta.renderOrder = 4
    pared.castShadow = boca.castShadow = etiqueta.castShadow = false
    llama(g, 'tarro')
  })
  return (n) => {
    for (const { monedas, cuales } of montones) monedas.count = cuales.filter((i) => i < n).length
  }
}

/** De la propina, cuánto va a cocina y cuánto a piso: las mismas monedas, repartidas en dos tarros. */
export function tarros(t: Taller): (cocina: number) => void {
  const [cocina, piso] = [tarro(t, 'Cocina'), tarro(t, 'Piso')]
  return (parte) => {
    const suyas = monedasDe(parte)
    cocina(suyas)
    piso(MONEDAS - suyas)
  }
}
