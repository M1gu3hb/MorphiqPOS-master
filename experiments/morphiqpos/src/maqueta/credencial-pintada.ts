import { ChartHistogramIcon, ChefHatIcon, CreditCardIcon, Invoice01Icon, NoteEditIcon, Settings01Icon, Store01Icon, Table01Icon } from '@hugeicons/core-free-icons'

import type { Rol as Puesto } from '@morphiqpos/contracts'

import { DADOS, PANTALLAS, type PantallaDada } from '~/data/puestos-del-equipo'
import { RESORTES } from '~/tokens'

import { Muelle } from './muelle'

// LA CREDENCIAL, PINTADA (P10): su frente y su vuelta. La usan igual la de 3D, que la lleva de tela, y la de la versión ligera,
// que la enseña tal cual. Al cambiar de puesto, el color nuevo baja desde el broche y se encienden las pantallas que abre.

export type EnLaCredencial = Readonly<{
  id: string
  /** Como se escribe: el primero va grande. */
  nombre: string
  puesto: Puesto
  abre: readonly PantallaDada[]
  /** Se está enseñando. Nulo: la vuelta lleva puntos. */
  pin: string | null
}>
export const CREDENCIAL = { ancho: 880, alto: 1320 } as const
const { ancho: W, alto: H } = CREDENCIAL
const ORILLA = 64
const FRANJA = 610
const PLASTICO = '#fdfbf7'
const TINTA = '#17131f'
const LETRA = 'Geist, sans-serif'

const DIBUJO: Readonly<Record<PantallaDada, unknown>> = {
  mesas: Table01Icon,
  orden: NoteEditIcon,
  cobrar: CreditCardIcon,
  cocina: ChefHatIcon,
  corte: Invoice01Icon,
  dia: ChartHistogramIcon,
  negocio: Store01Icon,
  configuracion: Settings01Icon,
}
const TRAZOS = new Map<PantallaDada, readonly Path2D[]>()
/** Los íconos de la casa son trazos: se guardan listos para pintarse. */
function trazosDe(p: PantallaDada): readonly Path2D[] {
  let t = TRAZOS.get(p)
  if (!t) TRAZOS.set(p, (t = (DIBUJO[p] as readonly (readonly [string, { d?: string }])[]).flatMap(([, { d }]) => (d ? [new Path2D(d)] : []))))
  return t
}

/** La letra más grande que cabe en ese ancho. */
function cabe(c: CanvasRenderingContext2D, texto: string, peso: number, talla: number, ancho: number) {
  c.font = `${peso} ${talla}px ${LETRA}`
  const mide = c.measureText(texto).width
  if (mide > ancho) c.font = `${peso} ${Math.floor((talla * ancho) / mide)}px ${LETRA}`
}
const LADO = 168
const HUECO = (W - ORILLA * 2 - LADO * 4) / 3
const PRIMERA_FILA = 892
/** La luz de arriba y la sombra de abajo: la misma en la franja y en los botones. */
function relieve(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, luz: number, sombra: number) {
  const g = c.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, `rgb(255 255 255 / ${luz})`)
  g.addColorStop(0.5, 'rgb(255 255 255 / 0)')
  g.addColorStop(0.5, 'rgb(23 19 31 / 0)')
  g.addColorStop(1, `rgb(23 19 31 / ${sombra})`)
  c.fillStyle = g
  c.fillRect(x, y, w, h)
}
/** Un ícono tras otro, en segundos. */
const ENTRE_LUCES = 0.045

export class CredencialPintada {
  private es: EnLaCredencial | null = null
  private antes: Puesto | null = null
  /** De 0 a 1: hasta dónde bajó el color nuevo. */
  private readonly color = new Muelle(RESORTES.suave)
  private readonly luces = new Map(PANTALLAS.map((p) => [p, { m: new Muelle(RESORTES.vivo), espera: 0 }]))
  constructor(private readonly negocio: string) {}

  /** `deUna`: es otra persona, o todo está quieto. */
  viste(que: EnLaCredencial, deUna: boolean) {
    const otro = this.es && this.es.puesto !== que.puesto ? this.es.puesto : null
    this.es = que
    if (otro && !deUna) {
      this.antes = otro
      this.color.salta(0)
      this.color.meta = 1
    }
    let turno = 0
    for (const [p, luz] of this.luces) {
      const meta = que.abre.includes(p) ? 1 : 0
      if (luz.m.meta !== meta) luz.espera = turno++ * ENTRE_LUCES
      luz.m.meta = meta
    }
    if (deUna) this.asienta()
  }
  asienta() {
    this.antes = null
    this.color.salta(1)
    for (const l of this.luces.values()) {
      l.espera = 0
      l.m.salta(l.m.meta)
    }
  }
  /** Contesta si algo sigue moviéndose. */
  paso(dt: number): boolean {
    this.color.paso(dt)
    if (this.color.quieto) this.antes = null
    let sigue = !this.color.quieto
    for (const l of this.luces.values()) {
      l.espera = Math.max(0, l.espera - dt)
      if (l.espera === 0) l.m.paso(dt)
      sigue ||= l.espera > 0 || !l.m.quieto
    }
    return sigue
  }

  frente(c: CanvasRenderingContext2D) {
    if (!this.es) return
    const { nombre, puesto } = this.es
    const { color, tinta, lugar } = DADOS[puesto]
    c.fillStyle = PLASTICO
    c.fillRect(0, 0, W, H)
    this.franja(c, FRANJA)
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    c.letterSpacing = '0px'
    c.fillStyle = tinta
    cabe(c, this.negocio, 500, 38, W - ORILLA * 2)
    c.fillText(this.negocio, ORILLA, 190)
    const [primero, ...resto] = nombre.split(' ')
    c.letterSpacing = '-7px'
    cabe(c, primero || '¿Quién?', 300, 236, W - ORILLA * 2 - 10)
    c.globalAlpha = primero ? 1 : 0.4
    c.fillText(primero || '¿Quién?', ORILLA - 10, FRANJA - 74)
    c.globalAlpha = 1
    c.letterSpacing = '-1px'
    c.fillStyle = TINTA
    cabe(c, resto.join(' ') || ' ', 400, 62, W - ORILLA * 2)
    c.fillText(resto.join(' '), ORILLA, FRANJA + 106)
    c.fillStyle = '#6f6a78'
    c.font = `400 50px ${LETRA}`
    c.fillText(lugar, ORILLA, FRANJA + (resto.length ? 184 : 112))
    PANTALLAS.forEach((p, i) => this.icono(c, p, ORILLA + (i % 4) * (LADO + HUECO), PRIMERA_FILA + Math.floor(i / 4) * (LADO + HUECO), color, tinta))
  }

  vuelta(c: CanvasRenderingContext2D) {
    if (!this.es) return
    const { pin, nombre } = this.es
    c.fillStyle = PLASTICO
    c.fillRect(0, 0, W, H)
    this.franja(c, 150)
    c.fillStyle = TINTA
    c.fillRect(0, 230, W, 170)
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    c.letterSpacing = '-1px'
    c.font = `400 62px ${LETRA}`
    c.fillText('PIN', ORILLA, 580)
    c.fillStyle = '#efeae0'
    c.beginPath()
    c.roundRect(ORILLA, 630, W - ORILLA * 2, 330, 48)
    c.fill()
    c.fillStyle = TINTA
    const paso = (W - ORILLA * 2) / 4
    for (let i = 0; i < 4; i++) {
      const x = ORILLA + paso * (i + 0.5)
      if (pin) {
        c.textAlign = 'center'
        c.font = `300 236px ${LETRA}`
        c.fillText(pin[i] ?? '', x, 878)
      } else {
        c.beginPath()
        c.arc(x, 795, 24, 0, 7)
        c.fill()
      }
    }
    c.textAlign = 'left'
    c.fillStyle = '#6f6a78'
    const suyo = `Sólo de ${nombre.split(' ')[0]}`
    cabe(c, suyo, 400, 50, W - ORILLA * 2)
    c.fillText(suyo, ORILLA, 1060)
  }

  /** El color del puesto, arriba. El nuevo baja desde el broche. */
  private franja(c: CanvasRenderingContext2D, alto: number) {
    if (!this.es) return
    c.save()
    c.beginPath()
    c.rect(0, 0, W, alto)
    c.clip()
    c.fillStyle = DADOS[this.antes ?? this.es.puesto].color
    c.fillRect(0, 0, W, alto)
    if (this.antes) {
      c.fillStyle = DADOS[this.es.puesto].color
      c.beginPath()
      c.arc(W / 2, 0, Math.max(0, this.color.valor) * Math.hypot(W / 2, alto) * 1.02, 0, 7)
      c.fill()
    }
    relieve(c, 0, 0, W, alto, 0.34, 0.1)
    c.restore()
    // El canto: el color va encima del plástico.
    c.fillStyle = 'rgb(23 19 31 / 0.05)'
    c.fillRect(0, alto, W, 12)
    c.fillStyle = 'rgb(23 19 31 / 0.1)'
    c.fillRect(0, alto, W, 4)
  }

  private icono(c: CanvasRenderingContext2D, p: PantallaDada, x: number, y: number, color: string, tinta: string) {
    const t = this.luces.get(p)?.m.valor ?? 0
    const cuanto = Math.min(1, Math.max(0, t))
    c.save()
    c.translate(x + LADO / 2, y + LADO / 2)
    c.fillStyle = '#efeae0'
    c.beginPath()
    c.roundRect(-LADO / 2, -LADO / 2, LADO, LADO, 44)
    c.fill()
    // Apagado está hundido; encendido sale, con su luz y su sombra.
    c.save()
    c.clip()
    const hundido = c.createLinearGradient(0, -LADO / 2, 0, LADO / 2)
    hundido.addColorStop(0, 'rgb(23 19 31 / 0.13)')
    hundido.addColorStop(0.22, 'rgb(23 19 31 / 0)')
    hundido.addColorStop(0.9, 'rgb(255 255 255 / 0)')
    hundido.addColorStop(1, 'rgb(255 255 255 / 0.8)')
    c.fillStyle = hundido
    c.fillRect(-LADO / 2, -LADO / 2, LADO, LADO)
    c.restore()
    if (t > 0.01) {
      const l = LADO * t
      c.save()
      c.fillStyle = color
      c.shadowColor = 'rgb(23 19 31 / 0.3)'
      c.shadowBlur = 20
      c.shadowOffsetY = 9
      c.beginPath()
      c.roundRect(-l / 2, -l / 2, l, l, 44 * t)
      c.fill()
      c.shadowColor = 'transparent'
      c.clip()
      relieve(c, -l / 2, -l / 2, l, l, 0.42, 0.14)
      c.strokeStyle = 'rgb(255 255 255 / 0.5)'
      c.lineWidth = 5
      c.beginPath()
      c.roundRect(-l / 2, -l / 2 + 1, l, l + 8, 44 * t)
      c.stroke()
      c.restore()
    }
    c.scale(3.7, 3.7)
    c.translate(-12, -12)
    c.lineWidth = 1.5
    c.lineCap = c.lineJoin = 'round'
    for (const [alfa, trazo] of [[(1 - cuanto) * 0.26, TINTA], [cuanto, tinta]] as const) {
      if (alfa < 0.01) continue
      c.globalAlpha = alfa
      c.strokeStyle = trazo
      for (const d of trazosDe(p)) c.stroke(d)
    }
    c.restore()
  }
}
