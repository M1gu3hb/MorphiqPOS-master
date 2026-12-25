// EL AUDIO DEL NAVEGADOR, SIN NAVEGADOR: lo justo de Web Audio para que el motor de sonido (sonido/sound-lab/react-bits-sound.ts)
// prepare un sonido entero en una prueba y se pueda medir. Sigue la norma en lo que cambia una medida: filtros, envolventes, sala y
// saturación. No trae ecos (nada los usa): el nodo que falte lanza al crearse.

const TAU = Math.PI * 2
const LARGO = Symbol('largo')

export class BufferDeAudio {
  constructor({ length, numberOfChannels = 1, sampleRate }) {
    this.length = length
    this.numberOfChannels = numberOfChannels
    this.sampleRate = sampleRate
    this.duration = length / sampleRate
    this.canales = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
  }
  getChannelData = (c) => this.canales[c]
  copyToChannel(de, c) {
    this.canales[c].set(de.subarray(0, this.length))
  }
}

/** Un control: un número, una curva o lo que le conecten. `lee()` da un número si no cambia, o un valor por muestra. */
class Control {
  constructor(ctx, value) {
    this.ctx = ctx
    this.value = value
    this.entra = []
    this.pasos = []
  }
  setValueCurveAtTime(valores, desde, dura) {
    this.curva = { valores, desde, dura }
  }
  setValueAtTime(v, t) {
    this.pasos.push({ v, t })
  }
  exponentialRampToValueAtTime(v, t) {
    this.pasos.push({ v, t, exponencial: true })
  }
  propio() {
    const { curva, pasos, ctx } = this
    if (!curva && !pasos.length) return this.value
    const out = new Float32Array(ctx[LARGO])
    const rate = ctx.sampleRate
    if (curva) {
      const n = curva.valores.length - 1
      for (let i = 0; i < out.length; i++) {
        const k = Math.min(n, Math.max(0, ((i / rate - curva.desde) / curva.dura) * n))
        const a = Math.floor(k)
        out[i] = curva.valores[a] + (curva.valores[Math.min(n, a + 1)] - curva.valores[a]) * (k - a)
      }
      return out
    }
    for (let i = 0; i < out.length; i++) {
      const t = i / rate
      let v = this.value
      for (let j = 0; j < pasos.length; j++) {
        const p = pasos[j], antes = pasos[j - 1]
        if (p.exponencial && antes && t < p.t) {
          if (t >= antes.t) v = antes.v * (p.v / antes.v) ** ((t - antes.t) / (p.t - antes.t))
          break
        }
        if (t >= p.t) v = p.v
      }
      out[i] = v
    }
    return out
  }
  lee() {
    const suyo = this.propio()
    if (!this.entra.length) return suyo
    const out = typeof suyo === 'number' ? new Float32Array(this.ctx[LARGO]).fill(suyo) : suyo
    for (const n of this.entra) {
      const [a, b] = n.sale()
      for (let i = 0; i < out.length; i++) out[i] += b ? (a[i] + b[i]) / 2 : a[i]
    }
    return out
  }
}

const en = (v, i) => (typeof v === 'number' ? v : v[i])

class Nodo {
  constructor(ctx) {
    this.ctx = ctx
    this.entra = []
  }
  connect(a) {
    a.entra.push(this)
    return a
  }
  /** Lo que le llega, sumado: un canal, o dos si alguno trae dos. */
  llega() {
    const n = this.ctx[LARGO]
    const suma = []
    for (const de of this.entra) {
      const [a, b] = de.sale()
      if (!suma.length) suma.push(new Float32Array(n))
      if (b && suma.length < 2) suma.push(Float32Array.from(suma[0]))
      for (let i = 0; i < n; i++) suma[0][i] += a[i]
      if (suma[1]) for (let i = 0; i < n; i++) suma[1][i] += (b ?? a)[i]
    }
    return suma.length ? suma : [new Float32Array(n)]
  }
  sale() {
    return (this.hecho ??= this.hace())
  }
}
class Destino extends Nodo {
  hace = () => this.llega()
}
class Ganancia extends Nodo {
  gain = new Control(this.ctx, 1)
  hace() {
    const g = this.gain.lee()
    return this.llega().map((x) => x.map((v, i) => v * en(g, i)))
  }
}
class Filtro extends Nodo {
  type = 'lowpass'
  frequency = new Control(this.ctx, 350)
  Q = new Control(this.ctx, 1)
  gain = new Control(this.ctx, 0)
  /** Los coeficientes de la norma (W3C, Web Audio API). La Q de los pasabajos y pasaaltos va en dB. */
  forma(f, q) {
    const w = (TAU * Math.min(Math.max(f, 0), this.ctx.sampleRate / 2)) / this.ctx.sampleRate
    const c = Math.cos(w), s = Math.sin(w)
    const A = 10 ** (this.gain.value / 40)
    const aq = s / (2 * q), adb = s / (2 * 10 ** (q / 20)), as = (s / 2) * Math.SQRT2
    const raiz = 2 * as * Math.sqrt(A)
    switch (this.type) {
      case 'lowpass': return [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + adb, -2 * c, 1 - adb]
      case 'highpass': return [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + adb, -2 * c, 1 - adb]
      case 'bandpass': return [aq, 0, -aq, 1 + aq, -2 * c, 1 - aq]
      case 'peaking': return [1 + aq * A, -2 * c, 1 - aq * A, 1 + aq / A, -2 * c, 1 - aq / A]
      case 'lowshelf': return [A * (A + 1 - (A - 1) * c + raiz), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - raiz), A + 1 + (A - 1) * c + raiz, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - raiz]
      case 'highshelf': return [A * (A + 1 + (A - 1) * c + raiz), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - raiz), A + 1 - (A - 1) * c + raiz, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - raiz]
      default: throw new Error(`Filtro sin hacer: ${this.type}`)
    }
  }
  hace() {
    const f = this.frequency.lee(), q = this.Q.lee()
    const cambia = typeof f !== 'number' || typeof q !== 'number'
    return this.llega().map((x) => {
      const y = new Float32Array(x.length)
      let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0
      for (let i = 0; i < x.length; i++) {
        if (i === 0 || (cambia && i % 16 === 0)) {
          const [B0, B1, B2, A0, A1, A2] = this.forma(en(f, i), en(q, i))
          b0 = B0 / A0; b1 = B1 / A0; b2 = B2 / A0; a1 = A1 / A0; a2 = A2 / A0
        }
        const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2 = x1; x1 = x[i]; y2 = y1; y1 = v
        y[i] = v
      }
      return y
    })
  }
}
/** Lo que aporta cada armónico en las ondas de fábrica. */
const ARMONICO = {
  square: (n) => (n % 2 ? 4 / (Math.PI * n) : 0),
  sawtooth: (n) => ((n % 2 ? 2 : -2) / (Math.PI * n)),
  triangle: (n) => (n % 2 ? ((n % 4 === 1 ? 8 : -8) / (Math.PI * n) ** 2) : 0),
}
class Oscilador extends Nodo {
  type = 'sine'
  frequency = new Control(this.ctx, 440)
  detune = new Control(this.ctx, 0)
  setPeriodicWave({ real, imag }) {
    this.onda = { real, imag }
  }
  start(t = 0) {
    this.desde = t
  }
  stop(t) {
    this.hasta = t
  }
  tabla(tope) {
    const M = 2048
    const t = new Float32Array(M + 1)
    const pone = (n, seno, coseno) => {
      for (let i = 0; i <= M; i++) t[i] += seno * Math.sin((TAU * n * i) / M) + coseno * Math.cos((TAU * n * i) / M)
    }
    if (this.onda) for (let n = 1; n < this.onda.imag.length && n <= tope; n++) pone(n, this.onda.imag[n], this.onda.real[n])
    else if (this.type === 'sine') pone(1, 1, 0)
    else for (let n = 1; n <= Math.min(tope, 200); n++) ARMONICO[this.type](n) && pone(n, ARMONICO[this.type](n), 0)
    const pico = this.onda ? t.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1 : 1
    return t.map((v) => v / pico)
  }
  hace() {
    const { sampleRate: rate } = this.ctx
    const out = new Float32Array(this.ctx[LARGO])
    const f = this.frequency.lee(), d = this.detune.lee()
    const a = Math.max(0, Math.ceil(this.desde * rate)), z = Math.min(out.length, Math.ceil((this.hasta ?? Infinity) * rate))
    let alta = 1
    for (let i = a; i < z; i += 64) alta = Math.max(alta, Math.abs(en(f, i)) * 2 ** (en(d, i) / 1200))
    const t = this.tabla(Math.max(1, Math.floor(rate / 2 / alta)))
    const M = t.length - 1
    let fase = 0
    for (let i = a; i < z; i++) {
      const k = fase * M, e = Math.floor(k)
      out[i] = t[e] + (t[e + 1] - t[e]) * (k - e)
      const detune = en(d, i)
      fase += (en(f, i) * (detune ? 2 ** (detune / 1200) : 1)) / rate
      fase -= Math.floor(fase)
    }
    return [out]
  }
}
class Fuente extends Nodo {
  playbackRate = new Control(this.ctx, 1)
  detune = new Control(this.ctx, 0)
  start(t = 0) {
    this.desde = t
  }
  stop(t) {
    this.hasta = t
  }
  hace() {
    const { sampleRate: rate } = this.ctx
    const paso = (this.buffer.sampleRate / rate) * this.playbackRate.value
    const a = Math.max(0, Math.round(this.desde * rate)), z = Math.min(this.ctx[LARGO], Math.ceil((this.hasta ?? Infinity) * rate))
    return this.buffer.canales.map((x) => {
      const out = new Float32Array(this.ctx[LARGO])
      for (let i = a; i < z; i++) {
        const k = (i - a) * paso, e = Math.floor(k)
        if (e >= x.length) break
        out[i] = x[e] + ((x[e + 1] ?? 0) - x[e]) * (k - e)
      }
      return out
    })
  }
}
class Paneo extends Nodo {
  pan = new Control(this.ctx, 0)
  hace() {
    const p = this.pan.lee()
    const [a, b] = this.llega()
    const L = new Float32Array(a.length), R = new Float32Array(a.length)
    for (let i = 0; i < a.length; i++) {
      const v = en(p, i)
      const x = ((b ? (v <= 0 ? v + 1 : v) : (v + 1) / 2) * Math.PI) / 2
      const c = Math.cos(x), s = Math.sin(x)
      if (!b) { L[i] = a[i] * c; R[i] = a[i] * s }
      else if (v <= 0) { L[i] = a[i] + b[i] * c; R[i] = b[i] * s }
      else { L[i] = a[i] * c; R[i] = b[i] + a[i] * s }
    }
    return [L, R]
  }
}
class Saturador extends Nodo {
  hace() {
    const n = this.curve.length - 1
    return this.llega().map((x) => x.map((v) => {
      const k = Math.min(n, Math.max(0, ((v + 1) / 2) * n)), e = Math.floor(k)
      return this.curve[e] + ((this.curve[e + 1] ?? this.curve[e]) - this.curve[e]) * (k - e)
    }))
  }
}
/** Transformada rápida, en su lugar. */
function fft(re, im, vuelta) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((vuelta ? 1 : -1) * TAU) / len, medio = len >> 1
    const cr = new Float64Array(medio), ci = new Float64Array(medio)
    for (let k = 0; k < medio; k++) { cr[k] = Math.cos(ang * k); ci[k] = Math.sin(ang * k) }
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < medio; k++) {
        const a = i + k, b = a + medio
        const xr = re[b] * cr[k] - im[b] * ci[k], xi = re[b] * ci[k] + im[b] * cr[k]
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi
      }
    }
  }
  if (vuelta) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n }
}
export { fft }
class Sala extends Nodo {
  hace() {
    if (this.normalize !== false) throw new Error('Sala con normalización: sin hacer')
    const x = this.llega(), largo = this.ctx[LARGO]
    const h = this.buffer.canales
    let n = 1
    while (n < largo + h[0].length) n <<= 1
    return h.map((ir, c) => {
      const ar = new Float64Array(n), ai = new Float64Array(n), br = new Float64Array(n), bi = new Float64Array(n)
      ar.set(x[c] ?? x[0]); br.set(ir)
      fft(ar, ai); fft(br, bi)
      for (let i = 0; i < n; i++) { const r = ar[i] * br[i] - ai[i] * bi[i]; ai[i] = ar[i] * bi[i] + ai[i] * br[i]; ar[i] = r }
      fft(ar, ai, true)
      return Float32Array.from(ar.subarray(0, largo))
    })
  }
}

export class ContextoSinNavegador {
  constructor(canales, largo, sampleRate) {
    this.canales = canales
    this[LARGO] = largo
    this.sampleRate = sampleRate
    this.destination = new Destino(this)
  }
  createBuffer = (numberOfChannels, length, sampleRate) => new BufferDeAudio({ numberOfChannels, length, sampleRate })
  createGain = () => new Ganancia(this)
  createBiquadFilter = () => new Filtro(this)
  createOscillator = () => new Oscilador(this)
  createBufferSource = () => new Fuente(this)
  createStereoPanner = () => new Paneo(this)
  createWaveShaper = () => new Saturador(this)
  createConvolver = () => new Sala(this)
  createPeriodicWave = (real, imag) => ({ real, imag })
  async startRendering() {
    const suma = this.destination.sale()
    const b = new BufferDeAudio({ length: this[LARGO], numberOfChannels: this.canales, sampleRate: this.sampleRate })
    b.canales.forEach((x, c) => x.set(suma[c] ?? suma[0]))
    return b
  }
}
/** Lo pone donde el motor lo busca. */
export function ponerAudio() {
  globalThis.OfflineAudioContext = ContextoSinNavegador
  globalThis.AudioBuffer = BufferDeAudio
}
