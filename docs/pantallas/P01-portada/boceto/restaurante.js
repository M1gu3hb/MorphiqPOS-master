import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// El restaurante en miniatura (P01). Cada sección de la configuración es un grupo con su nombre: se levanta al tocarla y
// se queda sin luz mientras le falte algo por configurar.
const cuadro = (w, h, pinta) => { const c = document.createElement('canvas'); c.width = w; c.height = h; pinta(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
const APAGADO = new T.Color('#8d89a0')

export function restaurante({ noche = false, apagados = [], arriba = {}, solo = null, giro = 0, marca = {}, tono = {} } = {}) {
  // Lo que pone el negocio: su logo, su nombre, su dirección, y los colores de su paleta.
  const { logo, tinta, nombre = '', direccion = '', letrero = '#17131f', letras = '#fff6e6' } = marca
  const { zoclo: cZoclo = '#2f6f6a', silla: cSilla = '#f2743a', pintura = '#7a3cf0', mandiles = ['#17131f', '#f2743a', '#2f5bff'], cocina = '#c9643a' } = tono
  const pintaLogo = (c, img, x, y, w, h) => { const k = Math.min(w / img.width, h / img.height); c.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k) }
  const s = new T.Scene(); const g = {}; let G = s
  const M = (color, o = {}) => new T.MeshPhysicalMaterial({ color, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.6, ...o })
  const pon = (geo, mat, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, typeof mat === 'string' ? M(mat) : mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; G.add(o); return o }
  const caja = (w, h, d, r, mat, x, y, z) => pon(new RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), mat, x, y, z)
  const cil = (a, b, h, mat, x, y, z, n = 48) => pon(new T.CylinderGeometry(a, b, h, n), mat, x, y, z)
  const torno = (pts, mat, x, y, z) => pon(new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), 56), mat, x, y, z)
  const grupo = (id, x, y, z, f) => { const h = new T.Group(); h.position.set(x, y, z); h.userData.y = y; s.add(h); g[id] = h; G = h; f(h); G = s; return h }
  const mancha = cuadro(128, 128, (c, w) => { const d = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); d.addColorStop(0, 'rgba(70,38,24,1)'); d.addColorStop(0.55, 'rgba(70,38,24,.55)'); d.addColorStop(1, 'rgba(70,38,24,0)'); c.fillStyle = d; c.fillRect(0, 0, w, w) })
  const sombra = (x, y, z, w, d, a = 0.34) => { const o = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: mancha, transparent: true, opacity: noche ? a * 0.7 : a, depthWrite: false, toneMapped: false })); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.renderOrder = 2; s.add(o); return o }
  const luz = (color, i = 1.6) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(i), toneMapped: false })

  // ── La casa: piso, dos muros y su zoclo ──
  const muro = '#f7efe3', piso = cuadro(1024, 720, (c, w, h) => { const n = 14, m = 10, a = w / n, b = h / m; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { c.fillStyle = (i + j) % 2 ? '#efe2cf' : '#dcc7ab'; c.fillRect(i * a, j * b, a, b) } })
  caja(11.2, 0.5, 8, 0.24, '#fffaf2', 0, -0.27, 0)
  const suelo = pon(new T.PlaneGeometry(10.5, 7.3), M('#ffffff', { map: piso, roughness: 0.5, clearcoat: 0.25 }), 0, -0.012, 0.02); suelo.rotation.x = -Math.PI / 2; suelo.castShadow = false
  // La dirección, en la placa del frente de la base.
  if (direccion) { const ph = cuadro(1400, 110, (c, w, h) => { c.fillStyle = noche ? '#ffe8cf' : '#5a4a3c'; c.font = '500 74px Geist, sans-serif'; c.textBaseline = 'middle'; c.letterSpacing = '-1px'; c.fillText(direccion, 0, h / 2 + 4) }); const o = pon(new T.PlaneGeometry(4.6, 0.361), new T.MeshBasicMaterial({ map: ph, transparent: true, toneMapped: false }), -2.75, -0.265, 4.012); o.castShadow = o.receiveShadow = false }
  // El muro del fondo, con el hueco del pase.
  const f = new T.Shape(); f.moveTo(-5.4, 0); f.lineTo(5.4, 0); f.lineTo(5.4, 3.3); f.quadraticCurveTo(5.4, 3.5, 5.2, 3.5); f.lineTo(-5.4, 3.5); f.lineTo(-5.4, 0)
  const v = new T.Path(); v.moveTo(-3.9, 1.35); v.lineTo(-0.7, 1.35); v.lineTo(-0.7, 2.45); v.quadraticCurveTo(-0.7, 2.7, -0.95, 2.7); v.lineTo(-3.65, 2.7); v.quadraticCurveTo(-3.9, 2.7, -3.9, 2.45); v.lineTo(-3.9, 1.35); f.holes.push(v)
  pon(new T.ExtrudeGeometry(f, { depth: 0.22, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 4, curveSegments: 20 }), muro, 0, 0, -3.86)
  const l = new T.Shape(); l.moveTo(-3.6, 0); l.lineTo(3.3, 0); l.lineTo(3.3, 1.4); l.quadraticCurveTo(3.3, 1.6, 3.05, 1.65); l.bezierCurveTo(1.4, 1.95, 0.6, 3.5, -0.9, 3.5); l.lineTo(-3.6, 3.5); l.lineTo(-3.6, 0)
  const izq = pon(new T.ExtrudeGeometry(l, { depth: 0.22, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 4, curveSegments: 32 }), muro, -5.62, 0, 0); izq.rotation.y = -Math.PI / 2; izq.position.x = -5.4
  const zoclo = M(cZoclo, { roughness: 0.4, clearcoat: 0.4 })
  caja(10.6, 1.0, 0.07, 0.03, zoclo, 0.02, 0.5, -3.58); const z2 = caja(6.7, 1.0, 0.07, 0.03, zoclo, -5.33, 0.5, -0.2); z2.rotation.y = Math.PI / 2
  // Lo de adentro de la cocina.
  pon(new T.PlaneGeometry(3.6, 1.8), noche ? luz('#ffb469', 1.05) : M(cocina, { roughness: 0.9 }), -2.3, 2, -4.5).scale.x = 1.5; caja(3.9, 0.1, 0.6, 0.03, '#a94e2b', -2.3, 1.2, -4.2); caja(1.5, 0.75, 0.5, 0.08, '#d9d6de', -2.9, 1.6, -4.25); caja(1.1, 0.4, 0.04, 0.05, '#2a2932', -2.9, 1.55, -3.99); cil(0.24, 0.22, 0.34, '#d9d6de', -1.55, 1.42, -4.15); cil(0.25, 0.25, 0.04, '#b9b5c4', -1.55, 1.6, -4.15)

  // ── P02 El negocio: el letrero ──
  grupo('negocio', 1.9, 3.62, -3.72, () => {
    const cara = cuadro(1400, 300, (c, w, h) => { c.fillStyle = letrero; c.fillRect(0, 0, w, h); if (!nombre) return pintaLogo(c, logo, 60, 14, w - 120, h - 28); c.fillStyle = letras; c.font = '500 158px Geist, sans-serif'; c.textBaseline = 'middle'; c.letterSpacing = '-6px'; const a = c.measureText(nombre).width, l = 200, x = (w - a - l - 34) / 2; pintaLogo(c, logo, x, 50, l, l); c.fillText(nombre, x + l + 34, h / 2 + 8) })
    for (const x of [-2, 2]) cil(0.05, 0.05, 0.5, '#17131f', x, 0.1, 0)
    caja(5.4, 1.2, 0.26, 0.12, letrero, 0, 0.86, 0); const p = pon(new T.PlaneGeometry(5.05, 1.08), noche ? new T.MeshBasicMaterial({ map: cara, toneMapped: false }) : M('#fff', { map: cara, roughness: 0.4 }), 0, 0.86, 0.14); p.castShadow = false
    for (let i = 0; i < 12; i++) pon(new T.SphereGeometry(0.075, 20, 14), noche ? luz('#ffe0a8', 1) : M('#ffcf7d', { roughness: 0.2, clearcoat: 0.8, emissive: '#ff9d2e', emissiveIntensity: 0.35 }), -2.5 + (i * 5) / 11, 1.52, 0)
  })

  // ── P07 Cocina: el pase, sus lámparas y las comandas ──
  grupo('cocina', -2.3, 1.36, -3.55, () => {
    caja(3.7, 0.12, 0.9, 0.05, '#e9e6ea', 0, 0, 0.1)
    for (const x of [-1.05, 0, 1.05]) { torno([[0.18, 0], [0.2, 0.02], [0.34, 0.06], [0.36, 0.09]], '#fffdf8', x, 0.07, 0.18); pon(new T.SphereGeometry(0.17, 24, 12, 0, 7, 0, 1.6), ['#e8553a', '#7fa650', '#f0b23e'][x + 1.05 < 0.1 ? 0 : x > 0.5 ? 2 : 1], x, 0.13, 0.18).scale.y = 0.7 }
    for (const x of [-0.95, 0.95]) { cil(0.018, 0.018, 0.4, '#17131f', x, 1.36, 0.2); caja(0.04, 0.04, 0.36, 0.015, '#17131f', x, 1.56, 0.04); torno([[0.05, 0.3], [0.1, 0.28], [0.3, 0.02], [0.31, 0], [0.27, 0]], M(cSilla, { roughness: 0.35, clearcoat: 0.6, side: T.DoubleSide }), x, 0.88, 0.2); pon(new T.SphereGeometry(0.12, 20, 14), luz('#ffd9a0', noche ? 1.8 : 1.1), x, 0.92, 0.2) }
    caja(1.5, 0.05, 0.05, 0.02, '#8f8c99', 0, 1.05, 0.34); for (const [x, h] of [[-0.45, 0.42], [0, 0.55], [0.42, 0.36]]) caja(0.27, h, 0.015, 0.005, '#fffefa', x, 1.03 - h / 2, 0.37)
  })

  // ── P09 Catálogo e insumos: la repisa con frascos y la báscula ──
  grupo('insumos', 2.75, 1.95, -3.35, () => {
    caja(3.9, 0.1, 0.62, 0.04, '#a8754c', 0, 0, 0); for (const x of [-1.6, 1.6]) caja(0.08, 0.3, 0.4, 0.03, '#17131f', x, -0.18, -0.05)
    ;[['#e3a13a', -1.6], ['#7a4a2c', -1.12], ['#d9d2c0', -0.64]].forEach(([c, x]) => { cil(0.19, 0.19, 0.46, M(c, { roughness: 0.25, clearcoat: 0.9 }), x, 0.29, 0); cil(0.2, 0.2, 0.09, '#fffdf8', x, 0.57, 0) })
    caja(0.8, 0.34, 0.46, 0.1, '#5f8fd6', 0.35, 0.24, 0); cil(0.16, 0.16, 0.03, '#fffdf8', 0.35, 0.25, 0.23).rotation.x = Math.PI / 2; caja(0.016, 0.13, 0.01, 0.002, '#e8553a', 0.35, 0.29, 0.25); cil(0.06, 0.06, 0.1, '#8f8c99', 0.35, 0.45, 0); torno([[0, 0], [0.3, 0.02], [0.42, 0.1], [0.43, 0.12]], M('#d7d5dc', { metalness: 0.5, roughness: 0.3, side: T.DoubleSide }), 0.35, 0.49, 0)
    for (const [x, z, c] of [[0.24, 0.04, '#e8553a'], [0.46, -0.03, '#e8553a'], [0.36, 0.14, '#7fa650']]) pon(new T.SphereGeometry(0.12, 24, 18), M(c, { roughness: 0.3, clearcoat: 0.7 }), x, 0.65, z)
    caja(0.5, 0.42, 0.4, 0.05, '#cfa877', 1.3, 0.26, 0)
  })

  // ── El mostrador ──
  caja(4.7, 1.02, 1.1, 0.08, '#b67a4d', 2.6, 0.52, -0.5); for (let i = 0; i < 17; i++) caja(0.17, 0.86, 0.05, 0.02, '#c98d5e', 0.49 + i * 0.264, 0.5, 0.06); caja(4.95, 0.13, 1.3, 0.05, '#fffaf2', 2.6, 1.1, -0.5)

  // ── P11 Avisos y sonido: la campana ──
  grupo('avisos', 0.62, 1.17, -0.3, () => { const m = M('#e9b14a', { metalness: 0.65, roughness: 0.24, clearcoat: 0.6 }); cil(0.3, 0.33, 0.08, '#17131f', 0, 0.04, 0); torno([[0.3, 0], [0.29, 0.1], [0.22, 0.22], [0.1, 0.29], [0, 0.3]], m, 0, 0.09, 0); cil(0.03, 0.03, 0.1, m, 0, 0.42, 0); pon(new T.SphereGeometry(0.055, 20, 14), m, 0, 0.48, 0) })
  // ── P03 Ventas y cobro: la terminal con su cuenta ──
  grupo('ventas', 1.42, 1.17, -0.28, (h) => { h.rotation.y = 0.18; const b = caja(0.46, 0.13, 0.8, 0.06, '#f5f2f7', 0, 0.16, 0); b.rotation.x = 0.28; const p = caja(0.36, 0.02, 0.26, 0.01, luz('#2f5bff', 1), 0, 0.285, -0.18); p.rotation.x = 0.28; for (let i = 0; i < 9; i++) { const t = caja(0.09, 0.03, 0.07, 0.012, i === 8 ? '#2fae6b' : '#b9b5c4', -0.12 + (i % 3) * 0.12, 0.205 - Math.floor(i / 3) * 0.033, 0.06 + Math.floor(i / 3) * 0.11); t.rotation.x = 0.28 } const t = caja(0.3, 0.02, 0.5, 0.008, '#fffefa', 0, 0.4, -0.52); t.rotation.x = 1.15 })
  // ── P13 Aparatos: la tablet ──
  grupo('aparatos', 2.36, 1.17, -0.42, (h) => {
    h.rotation.y = 0.12; const cara = cuadro(640, 440, (c, w, k) => { const d = c.createLinearGradient(0, 0, w, k); d.addColorStop(0, '#f4f6ff'); d.addColorStop(0.55, '#8fb0ff'); d.addColorStop(1, '#2f5bff'); c.fillStyle = d; c.fillRect(0, 0, w, k); c.fillStyle = '#ffffffdd'; for (let i = 0; i < 6; i++) { c.beginPath(); c.roundRect(210 + (i % 3) * 138, 90 + Math.floor(i / 3) * 158, 118, 134, 24); c.fill() } c.fillStyle = '#17131f'; c.font = '300 74px Geist'; c.fillText('22', 44, 120); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(36, 330, 130, 58, 29); c.fill() })
    const t = new T.Group(); t.position.set(0, 0.5, 0); t.rotation.x = -0.3; G.add(t); const a = G; G = t; caja(1.02, 0.74, 0.07, 0.05, '#17131f', 0, 0, 0); pon(new T.PlaneGeometry(0.93, 0.65), new T.MeshBasicMaterial({ map: cara, toneMapped: false }), 0, 0, 0.04).castShadow = false; G = a; const p = caja(0.5, 0.5, 0.05, 0.02, '#cfccd8', 0, 0.24, -0.16); p.rotation.x = 0.35; caja(0.6, 0.05, 0.5, 0.02, '#cfccd8', 0, 0.025, -0.05)
  })
  // ── P04 Ticket y folios: la impresora ──
  grupo('ticket', 3.72, 1.17, -0.42, (h) => {
    h.rotation.y = 0.1; caja(0.95, 0.56, 0.8, 0.13, '#34333b', 0, 0.31, 0); caja(0.8, 0.08, 0.44, 0.035, '#46454f', 0, 0.61, 0.02); caja(0.62, 0.22, 0.05, 0.02, '#141318', 0, 0.26, 0.39); const r = cil(0.085, 0.085, 0.52, '#fdfcf8', 0, 0.26, 0.385); r.rotation.z = Math.PI / 2; for (const x of [-0.27, 0.27]) cil(0.08, 0.08, 0.03, '#f2743a', x, 0.26, 0.39).rotation.z = Math.PI / 2
    const cara = cuadro(300, 460, (c, w, k) => { c.fillStyle = '#fffefa'; c.fillRect(0, 0, w, k); c.fillStyle = '#17131f'; if (tinta) pintaLogo(c, tinta, 60, 10, w - 120, 112); for (const [y, a] of [[130, 150], [156, 110]]) c.fillRect(w / 2 - a / 2, y, a, 9); for (let i = 0; i < 5; i++) { c.fillRect(36, 206 + i * 32, 120, 9); c.fillRect(216, 206 + i * 32, 48, 9) } c.fillRect(36, 386, 100, 18); c.fillRect(186, 386, 78, 18) })
    const p = pon(new T.BoxGeometry(0.54, 0.82, 0.012), [M('#fffefa'), M('#fffefa'), M('#fffefa'), M('#fffefa'), M('#fff', { map: cara, roughness: 0.9 }), M('#fffefa')], 0, 1.03, 0.05); p.rotation.x = -0.1; pon(new T.SphereGeometry(0.022, 12, 8), luz('#8df0a8', 1.2), -0.38, 0.47, 0.4)
  })
  // ── P05 Caja: el cajón abierto ──
  grupo('caja', 2.95, 0.6, 0.3, () => {
    caja(1.62, 0.44, 0.1, 0.03, '#2a2932', 0, 0.02, 0.72); caja(1.5, 0.05, 0.9, 0.02, '#3a3944', 0, -0.13, 0.25); for (const x of [-0.75, 0.75]) caja(0.05, 0.28, 0.9, 0.02, '#3a3944', x, -0.02, 0.25)
    ;['#6fb58a', '#e58a7a', '#8aa9e6', '#e3b85c'].forEach((c, i) => { for (let j = 0; j < 3; j++) caja(0.29, 0.035, 0.6, 0.008, c, -0.54 + i * 0.36, -0.06 + j * 0.045, 0.3 + (j % 2) * 0.015) }); cil(0.05, 0.05, 0.03, '#e9b14a', 0, 0.04, 0.785).rotation.x = Math.PI / 2
  })

  // ── P10 Personas: los mandiles con su gafete ──
  grupo('personas', -5.2, 2.35, -1.4, () => {
    const barra = caja(0.06, 0.09, 2.7, 0.03, '#a8754c', 0.02, 0.34, 0); void barra
    ;[[mandiles[0], -0.9], [mandiles[1], 0], [mandiles[2], 0.9]].forEach(([c, z]) => { const m = new T.Shape(); m.moveTo(-0.14, 0.2); m.lineTo(0.14, 0.2); m.quadraticCurveTo(0.17, -0.12, 0.35, -0.2); m.lineTo(0.36, -0.95); m.quadraticCurveTo(0.36, -1.05, 0.26, -1.05); m.lineTo(-0.26, -1.05); m.quadraticCurveTo(-0.36, -1.05, -0.36, -0.95); m.lineTo(-0.35, -0.2); m.quadraticCurveTo(-0.17, -0.12, -0.14, 0.2)
      const o = pon(new T.ExtrudeGeometry(m, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3 }), M(c, { roughness: 0.9, clearcoat: 0 }), 0.06, 0, z); o.rotation.y = Math.PI / 2; const b = pon(new T.CylinderGeometry(0.045, 0.045, 0.12, 20), '#17131f', 0.08, 0.34, z); b.rotation.z = Math.PI / 2; caja(0.03, 0.16, 0.24, 0.02, '#fffefa', 0.15, -0.06, z); const q = pon(new T.TorusGeometry(0.13, 0.016, 10, 32, Math.PI), M(c), 0.09, 0.2, z); q.rotation.y = Math.PI / 2 })
  })

  // ── P06 Salón: mesas y sillas ──
  const silla = (x, z, giro) => { const h = new T.Group(); h.position.set(x, 0, z); h.rotation.y = giro; G.add(h); const a = G; G = h; caja(0.56, 0.09, 0.54, 0.05, cSilla, 0, 0.52, 0); const r = caja(0.56, 0.56, 0.08, 0.05, cSilla, 0, 0.92, -0.25); r.rotation.x = -0.1; for (const i of [-0.22, 0.22]) for (const j of [-0.2, 0.2]) cil(0.028, 0.02, 0.5, '#17131f', i, 0.25, j, 16); G = a }
  grupo('salon', -2.35, 0, 0.55, () => {
    cil(0.98, 0.98, 0.1, M('#a9683d', { roughness: 0.42, clearcoat: 0.4 }), 0, 0.86, 0, 72); cil(0.09, 0.09, 0.8, '#17131f', 0, 0.43, 0); cil(0.46, 0.5, 0.06, '#17131f', 0, 0.03, 0)
    silla(-1.25, -0.25, Math.PI / 2 - 0.1); silla(0.1, -1.3, 0); silla(1.28, 0.1, -Math.PI / 2 - 0.05); silla(-0.35, 1.32, Math.PI)
    for (const [x, z] of [[-0.5, -0.1], [0.12, -0.52], [0.52, 0.12], [-0.15, 0.54]]) torno([[0, 0.012], [0.15, 0.014], [0.24, 0.05], [0.25, 0.05], [0.16, 0]], M('#fffdf8', { side: T.DoubleSide, clearcoat: 0.6 }), x, 0.915, z); cil(0.07, 0.055, 0.2, M('#f0b23e', { roughness: 0.15, clearcoat: 1 }), 0.02, 1.01, 0)
  })

  // ── P08 Portal: la mesa con su código ──
  grupo('portal', 0.7, 0, 2.3, (h) => {
    h.rotation.y = 0.12; caja(1.3, 0.1, 1.1, 0.05, M('#a9683d', { roughness: 0.42, clearcoat: 0.4 }), 0, 0.86, 0); cil(0.08, 0.08, 0.8, '#17131f', 0, 0.43, 0); caja(0.75, 0.06, 0.65, 0.03, '#17131f', 0, 0.03, 0)
    const cara = cuadro(520, 720, (c, w, k) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, k); let r = 7; const az = () => (r = (r * 16807) % 2147483647) / 2147483647; const n = 21, u = 18, x0 = (w - n * u) / 2, y0 = 74; c.fillStyle = '#17131f'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const ojo = (i < 8 && j < 8) || (i > 12 && j < 8) || (i < 8 && j > 12); if (!ojo && az() > 0.5) c.fillRect(x0 + i * u, y0 + j * u, u, u) } for (const [i, j] of [[0, 0], [14, 0], [0, 14]]) { c.fillRect(x0 + i * u, y0 + j * u, 7 * u, 7 * u); c.fillStyle = '#fff'; c.fillRect(x0 + (i + 1) * u, y0 + (j + 1) * u, 5 * u, 5 * u); c.fillStyle = '#17131f'; c.fillRect(x0 + (i + 2) * u, y0 + (j + 2) * u, 3 * u, 3 * u) } c.font = '500 74px Geist'; c.textAlign = 'center'; c.fillText('Mesa 5', w / 2, 590) })
    const a = new T.Group(); a.position.set(0, 1.4, 0); a.rotation.x = -0.12; G.add(a); const b = G; G = a; caja(0.74, 1.0, 0.05, 0.03, M('#ffffff', { roughness: 0.15, clearcoat: 1 }), 0, 0, 0); pon(new T.PlaneGeometry(0.68, 0.94), M('#fff', { map: cara, roughness: 0.5 }), 0, 0, 0.03).castShadow = false; G = b; caja(0.8, 0.07, 0.34, 0.03, '#17131f', 0, 0.94, 0.02)
  })

  // ── P12 Datos: la caja de archivo ──
  grupo('datos', 3.85, 0, 2.15, (h) => { h.rotation.y = -0.2; caja(1.25, 0.72, 0.95, 0.05, '#cfa877', 0, 0.37, 0); caja(1.34, 0.2, 1.04, 0.05, '#dcb98c', 0, 0.78, 0); caja(0.42, 0.13, 0.03, 0.02, '#8a653f', 0, 0.5, 0.475); caja(0.56, 0.2, 0.02, 0.01, '#fffefa', 0, 0.26, 0.485) })
  // ── P14 Apariencia: el bote de pintura y su rodillo ──
  grupo('apariencia', -4.35, 0, 2.55, () => {
    cil(0.46, 0.44, 0.78, M('#e4e2ea', { metalness: 0.35, roughness: 0.35 }), 0, 0.39, 0); cil(0.4, 0.4, 0.04, M(pintura, { roughness: 0.18, clearcoat: 1 }), 0, 0.77, 0); pon(new T.TorusGeometry(0.44, 0.035, 14, 56), '#cfccd8', 0, 0.78, 0).rotation.x = Math.PI / 2; cil(0.468, 0.452, 0.36, pintura, 0, 0.36, 0); for (const [a, k] of [[0.5, 0.3], [0.95, 0.44], [1.4, 0.22]]) caja(0.12, k, 0.05, 0.05, M(pintura, { roughness: 0.18, clearcoat: 1 }), Math.sin(a) * 0.46, 0.78 - k / 2, Math.cos(a) * 0.46)
    const r = new T.Group(); r.position.set(1.0, 0.13, 0.25); r.rotation.y = 0.5; G.add(r); const a = G; G = r; cil(0.12, 0.12, 0.6, M('#' + new T.Color(pintura).lerp(new T.Color('#ffffff'), 0.3).getHexString(), { roughness: 0.95, clearcoat: 0 }), 0, 0, 0).rotation.z = Math.PI / 2; caja(0.04, 0.04, 0.4, 0.015, '#8f8c99', 0.36, 0, 0.18); caja(0.34, 0.04, 0.04, 0.015, '#8f8c99', 0.2, 0, 0.38); cil(0.045, 0.055, 0.5, '#f2743a', 0.02, 0, 0.62).rotation.x = Math.PI / 2; G = a
  })

  for (const q of [[-2.35, 0.004, 0.6, 3.6, 3.5, 0.3], [-2.35, 0.006, 0.55, 1.5, 1.4, 0.4], [0.7, 0.004, 2.3, 2.1, 1.8, 0.36], [3.85, 0.004, 2.15, 2, 1.7, 0.5], [-4.35, 0.004, 2.55, 1.5, 1.45, 0.5], [-3.35, 0.004, 2.8, 1.1, 0.7, 0.34], [2.6, 0.004, 0.3, 5.9, 1.5, 0.42], [2.6, 0.003, -0.4, 5.8, 3, 0.4], [0, 0.003, -3.4, 10.4, 1.1, 0.4], [-5.0, 0.003, -0.2, 1.1, 7, 0.36]]) sombra(...q)
  for (const [x, z, w, d] of [[0.62, -0.3, 0.95, 0.9], [1.42, -0.28, 0.75, 1.05], [2.36, -0.45, 1.05, 0.8], [3.72, -0.42, 1.35, 1.15]]) sombra(x, 1.17, z, w, d, 0.42)

  // ── Lo que falta configurar se queda sin luz ──
  for (const id of apagados) g[id]?.traverse((o) => { if (!o.isMesh) return; const ms = [].concat(o.material).map((m) => { const n = M('#fff', { roughness: 0.95, clearcoat: 0, map: m.map ?? null }); n.color.copy(m.map ? new T.Color('#ffffff') : m.color).lerp(APAGADO, 0.82); if (m.map) n.color.copy(APAGADO); return n }); o.material = Array.isArray(o.material) ? ms : ms[0] })
  for (const [id, k] of Object.entries(arriba)) if (g[id]) { g[id].position.y += 0.75 * k; g[id].scale.setScalar(1 + 0.42 * k); if (g[id].userData.y > 1) g[id].position.z += 0.35 * k }

  if (giro) g.ticket.rotation.y += giro
  if (solo) for (const o of s.children) o.visible = o === g[solo]

  // ── La luz de estudio de siempre; de noche, la de las lámparas ──
  const k = new T.DirectionalLight(noche ? '#8ea2ff' : '#fff4e6', noche ? 0.55 : 2.1); k.position.set(-5, 11, 8); k.castShadow = true; k.shadow.mapSize.set(4096, 4096); k.shadow.radius = 7; k.shadow.blurSamples = 16; k.shadow.bias = -0.0005; Object.assign(k.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 }); s.add(k)
  if (noche) for (const [x, y, z, i, c] of [[-2.3, 2.3, -2.6, 16, '#ffb469'], [-2.3, 3.4, 0.8, 26, '#ffcf96'], [2.8, 3.2, 0.3, 26, '#ffcf96'], [0.8, 3, 3, 12, '#ffcf96']]) { const p = new T.PointLight(c, i, 9, 1.8); p.position.set(x, y, z); s.add(p) }
  return { escena: s, grupos: g }
}

export function camara(aspecto, { x = 0, y = 1.35, z = 0, lejos = 1 } = {}) { const c = new T.PerspectiveCamera(17, aspecto, 1, 120); c.position.set(x + 13 * lejos, y + 14.6 * lejos, z + 30 * lejos); c.lookAt(x, y, z); return c }

window.foto = async ({ w, h, escala = 1, cam, ...o }) => {
  await document.fonts.load('500 40px Geist'); await document.fonts.load('300 40px Geist')
  const trae = async (u) => { if (!u) return; const i = new Image(); i.src = u; await i.decode(); return i }; o.marca = { ...o.marca, logo: await trae(o.marca?.logo), tinta: await trae(o.marca?.tinta) }
  const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.toneMapping = T.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.VSMShadowMap; R.setPixelRatio(escala); R.setSize(w, h)
  const { escena, grupos } = restaurante(o); escena.environment = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.06).texture; escena.environmentIntensity = o.noche ? 0.16 : 0.75
  const c = camara(w / h, cam); R.render(escena, c); const anclas = {}
  for (const [id, g] of Object.entries(grupos)) { const b = new T.Box3().setFromObject(g); const p = new T.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2).project(c); const q = b.getCenter(new T.Vector3()).project(c); anclas[id] = [(p.x + 1) / 2, (1 - p.y) / 2, (q.x + 1) / 2, (1 - q.y) / 2].map((n) => +n.toFixed(4)) }
  const img = R.domElement.toDataURL('image/png'); R.dispose(); return { img, anclas }
}
