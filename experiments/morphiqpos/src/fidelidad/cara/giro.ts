// EL PESO DE LA TARJETA. Se inclina hacia el puntero, se gira arrastrándola y sigue de largo con su inercia hasta quedar de una de sus
// dos caras. Escribe estas variables: `--rx` y `--ry` (grados), `--lx` y `--ly` (−1 a 1, por dónde le pega la luz) y `--cos` (qué tan de frente está). Cuando se queda
// quieta, deja de calcular.

const RIGIDEZ = 170
const FRENO = 17
const INCLINA = 11
/** Grados por pixel al arrastrar, contra el ancho: de orilla a orilla da media vuelta y un poco. */
const MEDIA = 210

export type Giro = Readonly<{
  /** De qué lado queda. `golpe`: con el empujón de siempre; sin él, de una vez. */
  voltea: (atras: boolean, golpe?: boolean) => void
  /** Un golpe en un punto (−1 a 1): se hunde de ahí y regresa. */
  golpe: (x: number, y: number, fuerza?: number) => void
  alAtras: () => boolean
  quita: () => void
}>

export function crearGiro(el: HTMLElement, { alVoltear, quieta }: { alVoltear?: (atras: boolean) => void; /** Sin inclinarse ni rebotar. */ quieta: () => boolean }): Giro {
  // Lo que se ve, a dónde va y a qué velocidad.
  const x = { v: 0, a: 0, vel: 0 }
  const y = { v: 0, a: 0, vel: 0 }
  let base = 0
  let cuadro = 0
  let antes = 0
  let toma: { id: number; x: number; y: number; ry: number; t: number; movio: boolean } | null = null

  const pinta = () => {
    const s = el.style
    s.setProperty('--rx', `${x.v.toFixed(2)}deg`)
    s.setProperty('--ry', `${y.v.toFixed(2)}deg`)
    s.setProperty('--ly', Math.max(-1, Math.min(1, -x.v / 14)).toFixed(3))
    // La luz da la vuelta con ella: de canto está en la orilla.
    s.setProperty('--lx', Math.max(-1, Math.min(1, Math.sin((y.v * Math.PI) / 180) * 2.2 * (Math.cos((y.v * Math.PI) / 180) < 0 ? -1 : 1))).toFixed(3))
    const cos = Math.cos((y.v * Math.PI) / 180)
    s.setProperty('--cos', Math.max(0.12, Math.abs(cos)).toFixed(3))
    const atras = cos < 0
    if ((el.dataset.lado === 'atras') !== atras) el.dataset.lado = atras ? 'atras' : 'frente'
  }
  const anda = (t: number) => {
    const dt = Math.min(0.032, (t - antes) / 1000 || 0.016)
    antes = t
    for (const e of [x, y]) {
      if (toma?.movio && e === y) continue
      e.vel += ((e.a - e.v) * RIGIDEZ - e.vel * FRENO) * dt
      e.v += e.vel * dt
    }
    pinta()
    const vive = toma?.movio || [x, y].some((e) => Math.abs(e.vel) > 0.05 || Math.abs(e.a - e.v) > 0.02)
    cuadro = vive ? requestAnimationFrame(anda) : 0
  }
  const arranca = () => {
    if (cuadro) return
    antes = performance.now()
    cuadro = requestAnimationFrame(anda)
  }
  const alLado = (grados: number, avisa = true) => {
    const era = base
    base = Math.round(grados / 180) * 180
    y.a = base
    x.a = 0
    if (avisa && (base / 180) % 2 !== (era / 180) % 2) alVoltear?.((base / 180) % 2 !== 0)
  }

  const mueve = (e: PointerEvent) => {
    const r = el.getBoundingClientRect()
    if (toma && toma.id === e.pointerId) {
      const dx = e.clientX - toma.x
      if (!toma.movio) {
        // El dedo que va de paso, bajando la página, no la gira.
        const dy = Math.abs(e.clientY - toma.y)
        if (e.pointerType === 'touch' && dy > 6 && dy >= Math.abs(dx)) return void (toma = null)
        if (Math.abs(dx) < 6) return
      }
      if (!toma.movio) {
        toma.movio = true
        el.setPointerCapture(e.pointerId)
        el.dataset.agarrada = ''
      }
      const ry = toma.ry + (dx / r.width) * MEDIA
      const dt = Math.max(0.008, (e.timeStamp - toma.t) / 1000)
      y.vel = y.vel * 0.6 + ((ry - y.v) / dt) * 0.4
      y.v = ry
      toma.t = e.timeStamp
      return arranca()
    }
    if (quieta() || e.pointerType === 'touch') return
    const [px, py] = [(e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5]
    y.a = base + px * 2 * INCLINA
    x.a = -py * 2 * INCLINA * 0.7
    arranca()
  }
  const suelta = (e: PointerEvent) => {
    if (!toma || toma.id !== e.pointerId) return
    const { movio } = toma
    toma = null
    delete el.dataset.agarrada
    if (!movio) return
    // El clic que sigue a un arrastre no la voltea otra vez.
    const calla = (c: Event) => c.stopPropagation()
    el.addEventListener('click', calla, true)
    setTimeout(() => el.removeEventListener('click', calla, true), 60)
    y.vel = Math.max(-1400, Math.min(1400, y.vel))
    alLado(y.v + y.vel * 0.16)
    arranca()
  }
  const agarra = (e: PointerEvent) => {
    if (e.button || quieta()) return
    toma = { id: e.pointerId, x: e.clientX, y: e.clientY, ry: y.v, t: e.timeStamp, movio: false }
  }
  const seVa = () => {
    if (toma) return
    y.a = base
    x.a = 0
    arranca()
  }
  const oyen = [['pointermove', mueve], ['pointerdown', agarra], ['pointerup', suelta], ['pointercancel', suelta], ['pointerleave', seVa]] as const
  for (const [k, f] of oyen) el.addEventListener(k, f as EventListener)
  pinta()
  return {
    voltea(atras, golpe = true) {
      if (((base / 180) % 2 !== 0) === atras) return
      alLado(base + (atras ? 180 : -180), false)
      if (quieta() || !golpe) {
        y.v = y.a
        y.vel = 0
        return pinta()
      }
      arranca()
    },
    golpe(px, py, fuerza = 1) {
      if (quieta()) return
      y.vel += px * 150 * fuerza
      x.vel -= (py * 110 + 26) * fuerza
      arranca()
    },
    alAtras: () => (base / 180) % 2 !== 0,
    quita() {
      cancelAnimationFrame(cuadro)
      for (const [k, f] of oyen) el.removeEventListener(k, f as EventListener)
    },
  }
}
