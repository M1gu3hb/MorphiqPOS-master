import { useEffect, useRef, useState, type MouseEvent } from 'react'

import { FONDOS_DIBUJADOS, LETRAS, LIENZO, PIEZAS, type Recuadro } from '~/maqueta/cajas-sitios'
import { ALTO, AQUI, DE_FRENTE, PILA, poses, type Pose } from '~/maqueta/cajones-lugares'
import { tine } from '~/maqueta/tinte'
import { pintaFecha, pintaIniciales, pintaRotulo, type Cajon, type Escena } from '~/maqueta/cajones-pintado'
import { usePrefs } from '~/site/prefs'
import { imagenCajas } from '~/tokens'

// El mostrador de la versión ligera: de frente y ya dibujado, por piezas (scripts/imagenes-cajas.mjs). Cada caja se tiñe
// de su color y lleva encima sus letras, así sirve para las que tenga el negocio. Es un solo lienzo y no se anima.

/** Las letras de los rótulos se pintan en un lienzo: tienen que haber llegado antes. */
export const letrasListas = () => Promise.all([document.fonts.load('500 40px Geist'), document.fonts.load('600 40px Geist')])

type Lienzo = CanvasRenderingContext2D
type Punto = { x: number; y: number; lejos: number }
type Cambio = { de: Punto; a: Punto; k: number }
const [ANCHO, LARGO] = LIENZO
/** El ángulo de la cámara con que se fotografiaron. */
const ANGULO = (17 * Math.PI) / 360

/** Dónde cae en el lienzo un punto del mostrador, y qué tan lejos está. */
function proyecta(x: number, y: number, z: number): Punto {
  const [, dy, dz] = DE_FRENTE.desde
  const cerca = Math.max(1, (DE_FRENTE.cabe * LARGO) / ANCHO)
  const lejos = Math.hypot(dy, dz)
  const [seno, coseno] = [dy / lejos, dz / lejos]
  const [px, py, pz] = [x - DE_FRENTE.centro[0], y - DE_FRENTE.centro[1], z - DE_FRENTE.centro[2]]
  const hondo = lejos * cerca - (py * seno + pz * coseno)
  const foco = LARGO / 2 / Math.tan(ANGULO) / hondo
  return { x: ANCHO / 2 + px * foco, y: LARGO / 2 - (py * coseno - pz * seno) * foco, lejos: hondo }
}

/** Del lugar en que se fotografió una pieza al que le toca ahora. */
const cambioDe = (de: Pose, a: Pose): Cambio => {
  const [p, q] = [proyecta(de.x, de.y, de.z), proyecta(a.x, a.y, a.z)]
  return { de: p, a: q, k: ((a.k / de.k) * p.lejos) / q.lejos }
}
const lleva = ([x, y, w, h]: Recuadro, c?: Cambio): Recuadro => (c ? [c.a.x + (x - c.de.x) * c.k, c.a.y + (y - c.de.y) * c.k, w * c.k, h * c.k] : [x, y, w, h])

/** Las cuatro apiladas, como se fotografiaron: `p3` arriba. */
const FOTOGRAFIADAS = poses({ aqui: null, pila: ['p3', 'p2', 'p1', 'p0'].map((id) => ({ id, nombre: '', color: '' })) }).cajas

function pinta(c: Lienzo, hoja: HTMLImageElement, e: Escena): [string, Recuadro][] {
  const pon = (nombre: string, cambio?: Cambio) => {
    const pieza = PIEZAS[nombre]
    if (!pieza) return
    const [sx, sy, w, h, x, y] = pieza
    c.drawImage(hoja, sx, sy, w, h, ...lleva([x, y, w, h], cambio))
  }
  const tocables: [string, Recuadro][] = []
  const caja = (foto: string, cajon: Cajon, cambio?: Cambio) => {
    const [traje, detalle] = [PIEZAS[`${foto}-traje`], PIEZAS[`${foto}-detalle`]]
    if (!traje || !detalle) return
    const suya: Recuadro = [traje[4], traje[5], traje[2], traje[3]]
    c.drawImage(tine(hoja, traje, detalle, cajon.color), ...lleva(suya, cambio))
    tocables.push([cajon.id, lleva(suya, cambio)])
    const { rotulo, ficha, fecha } = LETRAS[foto] ?? {}
    if (rotulo) pintaRotulo(c, cajon.nombre, lleva(rotulo, cambio))
    if (cajon.llave && ficha) {
      pon(`${foto}-llave`, cambio)
      pintaIniciales(c, cajon.llave, lleva(ficha, cambio))
    }
    if (cajon.ayer && fecha) {
      pon('rollo', cambio)
      pintaFecha(c, cajon.ayer, lleva(fecha, cambio))
    }
  }

  c.clearRect(0, 0, ANCHO, LARGO)
  const { aqui, fondo, pila } = e
  const { cajas } = poses(e)
  const comoEsta = aqui?.ayer ? 'ayer' : fondo === undefined ? 'cerrada' : 'abierta'
  pon('mesa')
  pon(aqui ? `sombra-${comoEsta}` : 'sombra-sin')
  const enMesa = { x: PILA.x, y: 0, z: PILA.z, giro: 0, sale: 0 }
  const suK = cajas.get(pila[0]?.id ?? '')?.k ?? PILA.k
  if (pila.length) pon(`sombra-${Math.min(4, pila.length)}`, suK === PILA.k ? undefined : cambioDe({ ...enMesa, k: PILA.k }, { ...enMesa, k: suK }))
  // De abajo hacia arriba: cada una tapa la de abajo.
  for (const [nivel, cajon] of [...pila].reverse().entries()) {
    const foto = `p${Math.min(3, nivel)}`
    const [de, a] = [FOTOGRAFIADAS.get(foto), cajas.get(cajon.id)]
    if (de && a) caja(foto, cajon, cambioDe(de, a))
  }
  if (aqui) {
    caja(comoEsta, aqui)
    if (comoEsta === 'abierta' && fondo) pon(`dinero-${FONDOS_DIBUJADOS.reduce((m, f) => (Math.abs(f - fondo) < Math.abs(m - fondo) ? f : m))}`)
  }
  const pantalla = { ...AQUI, sale: 0 }
  pon(aqui && !aqui.ayer ? 'viva' : 'apagada', aqui ? undefined : cambioDe({ ...pantalla, y: ALTO * AQUI.k }, pantalla))
  return tocables
}

export function MostradorDeFrente({ escena, alTocar }: { escena: Escena; alTocar: (id: string) => void }) {
  const { tema } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const tocables = useRef<[string, Recuadro][]>([])
  const [hoja, setHoja] = useState<HTMLImageElement | null>(null)
  useEffect(() => {
    let sigue = true
    const img = new Image()
    img.src = imagenCajas(tema)
    Promise.all([img.decode(), letrasListas()])
      .then(() => sigue && setHoja(img))
      // Sin la hoja no hay dibujo; la lista y los botones hacen lo mismo.
      .catch(() => {})
    return () => {
      sigue = false
    }
  }, [tema])
  useEffect(() => {
    const c = lienzo.current?.getContext('2d')
    if (hoja && c) tocables.current = pinta(c, hoja, escena)
  }, [hoja, escena])

  const tocada = (e: MouseEvent<HTMLCanvasElement>) => {
    // El dibujo va centrado en su hueco, sin deformarse.
    const r = e.currentTarget.getBoundingClientRect()
    const k = Math.min(r.width / ANCHO, r.height / LARGO)
    const [x, y] = [(e.clientX - r.left - (r.width - ANCHO * k) / 2) / k, (e.clientY - r.top - (r.height - LARGO * k) / 2) / k]
    const id = [...tocables.current].reverse().find(([, [x0, y0, w, h]]) => x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h)?.[0]
    if (id) alTocar(id)
  }
  return <canvas ref={lienzo} width={ANCHO} height={LARGO} aria-hidden className="ac-frente" data-lista={hoja ? '' : undefined} onClick={tocada} />
}
