import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const M = (o) => new T.MeshPhysicalMaterial({ roughness: 0.5, ...o })
// La misma luz de estudio de los demás objetos.
function base(R) {
  const s = new T.Scene(); const pm = new T.PMREMGenerator(R); s.environment = pm.fromScene(new RoomEnvironment(), 0.06).texture; s.environmentIntensity = 0.75
  const k = new T.DirectionalLight('#fff4e6', 2.1); k.position.set(-4, 7, 5); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.radius = 9; k.shadow.blurSamples = 16; k.shadow.bias = -0.0006
  Object.assign(k.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); s.add(k); return s
}
const redondo = (w, h, r) => { const p = new T.Shape(); const x = -w / 2, y = -h / 2; p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r); p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h); p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r); p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y); return p }
window.impresora = (mm) => {
  const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.toneMapping = T.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.VSMShadowMap
  const s = base(R); const add = (g, m, p) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; if (p) o.position.set(...p); s.add(o); return o }
  const cuerpo = M({ color: '#34333b', roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.6 }); const oscuro = M({ color: '#141318', roughness: 0.8 }); const tapa = M({ color: '#3f3e47', roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 })
  const W = 3.5, H = 1.5, Z = 1.3
  // El frente, con su ventana al rollo.
  const f = redondo(W, H, 0.34); const v = redondo(2.72, 0.72, 0.26); const hueco = new T.Path(v.getPoints(24).map((q) => new T.Vector2(q.x, q.y - 0.1))); f.holes.push(hueco)
  add(new T.ExtrudeGeometry(f, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.09, bevelSegments: 8, curveSegments: 24 }), cuerpo, [0, 0, Z - 1.2])
  add(new RoundedBoxGeometry(W + 0.18, H + 0.18, 1.5, 8, 0.3), cuerpo, [0, 0, -0.68])
  add(new T.PlaneGeometry(3, 1.1), oscuro, [0, -0.1, 0.12])
  // El rollo: se ve por la ventana y mide lo que mide el papel.
  const w = mm === 80 ? 2.3 : 1.66; const papel = M({ color: '#fdfcf8', roughness: 0.85 })
  const rollo = add(new T.CylinderGeometry(0.42, 0.42, w, 96, 1), papel, [0, -0.14, 0.7]); rollo.rotation.z = Math.PI / 2
  for (const x of [-1, 1]) { const g = add(new T.CylinderGeometry(0.36, 0.36, 0.07, 64), M({ color: '#f2743a', roughness: 0.5 }), [x * (w / 2 + 0.06), -0.14, 0.7]); g.rotation.z = Math.PI / 2 }
  // El papel que sube del rollo a la ranura.
  add(new T.BoxGeometry(w, 0.8, 0.012), papel, [0, 0.3, 0.3])
  // La cabeza: una placa levantada con la ranura y su navaja.
  add(new RoundedBoxGeometry(3.0, 0.2, 1.02, 8, 0.09), tapa, [0, H / 2 + 0.15, 0.36])
  add(new RoundedBoxGeometry(2.56, 0.05, 0.17, 4, 0.02), M({ color: '#050507', roughness: 1 }), [0, H / 2 + 0.243, 0.42])
  const n = new T.Shape(); n.moveTo(-1.25, 0); for (let i = 0; i < 50; i++) { n.lineTo(-1.25 + i * 0.05 + 0.025, 0.045); n.lineTo(-1.25 + (i + 1) * 0.05, 0) } n.lineTo(1.25, -0.05); n.lineTo(-1.25, -0.05)
  add(new T.ExtrudeGeometry(n, { depth: 0.012, bevelEnabled: false }), M({ color: '#c9c7cf', roughness: 0.35, metalness: 0.7 }), [0, H / 2 + 0.265, 0.51])
  // El botón de avance y su luz.
  const b = add(new T.CylinderGeometry(0.105, 0.105, 0.06, 48), M({ color: '#4c4b55', roughness: 0.45 }), [1.5, 0.5, Z + 0.1]); b.rotation.x = Math.PI / 2
  add(new T.CapsuleGeometry(0.022, 0.12, 6, 16), new T.MeshBasicMaterial({ color: '#8df0a8', toneMapped: false }), [-1.5, 0.5, Z + 0.09]).rotation.z = Math.PI / 2
  for (const x of [-1.35, 1.35]) add(new T.CylinderGeometry(0.16, 0.18, 0.12, 32), oscuro, [x, -H / 2 - 0.12, 0.9])
  const c = new T.PerspectiveCamera(17, 1.7, 0.1, 60); c.position.set(0, 4.1, 12.6); c.lookAt(0, 0.12, 0)
  R.setPixelRatio(1); R.setSize(1700, 1000); R.render(s, c)
  const q = new T.Vector3(); const pt = (x, y, z) => { q.set(x, y, z).project(c); return [(q.x + 1) / 2, (1 - q.y) / 2].map((k) => +k.toFixed(4)) }
  return { img: R.domElement.toDataURL('image/png'), ranura: [pt(-1.15, H / 2 + 0.27, 0.42), pt(1.15, H / 2 + 0.27, 0.42), pt(-1.25, H / 2 + 0.3, 0.52)] }
}
