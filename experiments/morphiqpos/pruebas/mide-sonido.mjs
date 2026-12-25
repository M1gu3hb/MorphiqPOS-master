// MEDIR UN SONIDO: lo que oye una bocina y lo que alcanza a dar una chica. Sin navegador. Lo usan `sonidos.test.mjs` y quien haga uno nuevo.

const db = (x) => 20 * Math.log10(Math.max(x, 1e-9))
const TAU = Math.PI * 2

/** Un filtro de dos polos, con los coeficientes de la norma (Q de verdad, no en dB). */
function filtra(x, rate, tipo, f, q = Math.SQRT1_2, ganancia = 0) {
  const w = (TAU * f) / rate, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q)
  const A = 10 ** (ganancia / 40), r = 2 * Math.sqrt(A) * a
  const [b0, b1, b2, a0, a1, a2] =
    tipo === 'alto' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + a, -2 * c, 1 - a]
    : [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r), A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r]
  const y = new Float32Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v
  }
  return y
}
/** El oído: lo grave cuenta menos y lo agudo un poco más (filtro K, el de la sonoridad en LUFS). */
const oido = (x, rate) => filtra(filtra(x, rate, 'repisa', 1681, 0.7072, 4), rate, 'alto', 38, 0.5)
/** Una bocina de teléfono: por debajo de 300 Hz casi no da. */
const bocinaChica = (x, rate) => filtra(filtra(x, rate, 'alto', 300, 0.54), rate, 'alto', 300, 1.31)

/** Lo más fuerte en una ventana, en dB. */
function fuerte(canales, rate, ventana) {
  const n = canales[0].length, w = Math.min(n, Math.max(1, Math.round(rate * ventana)))
  const suma = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) suma[i + 1] = suma[i] + canales.reduce((t, c) => t + c[i] * c[i], 0) / canales.length
  let mayor = 0
  for (let i = 0; i + w <= n; i += Math.max(1, w >> 3)) mayor = Math.max(mayor, suma[i + w] - suma[i])
  // Lo corto se oye menos que lo largo: la ventana no se encoge.
  return 10 * Math.log10(Math.max(mayor / (rate * ventana), 1e-12))
}

/** dura y sube en ms; pico, sonoridad y chica en dB; brillo en Hz. */
export function medir({ canales, rate }) {
  const n = canales[0].length
  const mono = Float32Array.from({ length: n }, (_, i) => canales.reduce((t, c) => t + c[i], 0) / canales.length)
  const paso = Math.round(rate / 1000)
  // La forma, de milisegundo en milisegundo, con ventana de 5.
  const forma = Array.from({ length: Math.ceil(n / paso) }, (_, k) => {
    let s = 0, m = 0
    for (let i = Math.max(0, (k - 2) * paso); i < Math.min(n, (k + 3) * paso); i++, m++) s += mono[i] * mono[i]
    return db(Math.sqrt(s / Math.max(1, m)))
  })
  const tope = Math.max(...forma)
  const suena = (de) => forma.findIndex((v) => v > tope - de)
  let pico = 0, arriba = 0, total = 0
  for (const c of canales) for (const v of c) pico = Math.max(pico, Math.abs(v))
  // El brillo: el centro de la energía, con la pendiente entre muestra y muestra (sin transformada).
  for (let i = 1; i < n; i++) { arriba += (mono[i] - mono[i - 1]) ** 2; total += mono[i] ** 2 }
  return {
    dura: forma.findLastIndex((v) => v > tope - 40) + 1,
    sube: suena(1) - suena(20),
    pico: db(pico),
    /** Sonoridad para el oído, en 100 ms. */
    sonoridad: fuerte(canales.map((c) => oido(c, rate)), rate, 0.1),
    /** Lo mismo, en una bocina de teléfono. */
    chica: fuerte(canales.map((c) => oido(bocinaChica(c, rate), rate)), rate, 0.1),
    brillo: Math.round((Math.asin(Math.min(1, Math.sqrt(arriba / Math.max(total, 1e-12)) / 2)) * rate) / Math.PI),
  }
}
