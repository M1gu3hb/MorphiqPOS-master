import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// EL TALLER: con qué se arma la maqueta. Cajas redondeadas, torno, tubos y telas pintadas; siempre el mismo material
// (mate con un barniz suave) para que todo parezca de la misma casa. Lleva la cuenta de lo que pide a la tarjeta de
// video, para devolverlo todo al desmontar.

type Pinta = (c: CanvasRenderingContext2D, ancho: number, alto: number) => void
type Punto = readonly [number, number]
type Traje = T.Material | string
type Barniz = Omit<T.MeshPhysicalMaterialParameters, 'color'>

const VERTICAL = Math.PI / 2

export class Taller {
  readonly escena = new T.Scene()
  readonly grupos = new Map<string, T.Group>()
  private donde: T.Object3D = this.escena
  private readonly telas: T.Texture[] = []
  /** Las que llevan letras del negocio, por su nombre: se repintan sin volver a armar nada. */
  private readonly letras = new Map<string, T.CanvasTexture>()
  private mancha: T.Texture | null = null

  constructor(readonly noche: boolean) {}

  material(color: string, barniz: Barniz = {}) {
    return new T.MeshPhysicalMaterial({ color, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.6, ...barniz })
  }

  /** Algo que da luz propia: no le afecta la de la escena. */
  luz(color: string, fuerza = 1.6) {
    return new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(fuerza), toneMapped: false })
  }

  tela(ancho: number, alto: number, pinta: Pinta, nombre?: string) {
    const lienzo = document.createElement('canvas')
    lienzo.width = ancho
    lienzo.height = alto
    const c = lienzo.getContext('2d')
    if (c) pinta(c, ancho, alto)
    const tela = new T.CanvasTexture(lienzo)
    tela.colorSpace = T.SRGBColorSpace
    tela.anisotropy = 8
    this.telas.push(tela)
    if (nombre) this.letras.set(nombre, tela)
    return tela
  }

  telaDe(nombre: string) {
    return this.letras.get(nombre) ?? null
  }

  /** Vuelve a pintar una tela con nombre. */
  repinta(nombre: string, pinta: Pinta) {
    const tela = this.letras.get(nombre)
    const lienzo = tela?.image as HTMLCanvasElement | undefined
    const c = lienzo?.getContext('2d')
    if (!tela || !lienzo || !c) return
    c.clearRect(0, 0, lienzo.width, lienzo.height)
    pinta(c, lienzo.width, lienzo.height)
    tela.needsUpdate = true
  }

  pon(forma: T.BufferGeometry, traje: Traje | T.Material[], x = 0, y = 0, z = 0) {
    const o = new T.Mesh(forma, typeof traje === 'string' ? this.material(traje) : traje)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    this.donde.add(o)
    return o
  }

  /** Una lámina con dibujo (pantalla, letrero, papel): no tira sombra. */
  lamina(ancho: number, alto: number, traje: T.Material, x: number, y: number, z: number) {
    const o = this.pon(new T.PlaneGeometry(ancho, alto), traje, x, y, z)
    o.castShadow = false
    return o
  }

  caja(ancho: number, alto: number, fondo: number, radio: number, traje: Traje, x: number, y: number, z: number) {
    const r = Math.min(radio, ancho / 2 - 0.001, alto / 2 - 0.001, fondo / 2 - 0.001)
    return this.pon(new RoundedBoxGeometry(ancho, alto, fondo, 4, r), traje, x, y, z)
  }

  tubo(arriba: number, abajo: number, alto: number, traje: Traje, x: number, y: number, z: number, lados = 40) {
    return this.pon(new T.CylinderGeometry(arriba, abajo, alto, lados), traje, x, y, z)
  }

  bola(radio: number, traje: Traje, x: number, y: number, z: number) {
    return this.pon(new T.SphereGeometry(radio, 24, 16), traje, x, y, z)
  }

  torno(perfil: readonly Punto[], traje: Traje, x: number, y: number, z: number) {
    return this.pon(new T.LatheGeometry(perfil.map(([a, b]) => new T.Vector2(a, b)), 48), traje, x, y, z)
  }

  placa(contorno: T.Shape, grueso: number, bisel: number, traje: Traje, x: number, y: number, z: number) {
    const forma = new T.ExtrudeGeometry(contorno, { depth: grueso, bevelEnabled: true, bevelSize: bisel, bevelThickness: bisel, bevelSegments: 3, curveSegments: 24 })
    return this.pon(forma, traje, x, y, z)
  }

  /** Lo que se arma dentro va junto y se mueve junto. */
  dentro(x: number, y: number, z: number, arma: (g: T.Group) => void) {
    const g = new T.Group()
    g.position.set(x, y, z)
    const antes = this.donde
    antes.add(g)
    this.donde = g
    arma(g)
    this.donde = antes
    return g
  }

  /** El objeto de una sección: se puede señalar, levantar y tocar. */
  objeto(id: string, x: number, y: number, z: number, arma: (g: T.Group) => void) {
    const g = this.dentro(x, y, z, arma)
    g.userData = { id, y, z }
    this.grupos.set(id, g)
  }

  /** La sombra de contacto: lo que asienta cada cosa en el piso o en el mostrador. */
  sombra(x: number, y: number, z: number, ancho: number, fondo: number, fuerza: number) {
    this.mancha ??= this.tela(128, 128, (c, w) => {
      const d = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
      d.addColorStop(0, 'rgba(70,38,24,1)')
      d.addColorStop(0.55, 'rgba(70,38,24,.55)')
      d.addColorStop(1, 'rgba(70,38,24,0)')
      c.fillStyle = d
      c.fillRect(0, 0, w, w)
    })
    const traje = new T.MeshBasicMaterial({ map: this.mancha, transparent: true, opacity: this.noche ? fuerza * 0.7 : fuerza, depthWrite: false, toneMapped: false })
    const o = new T.Mesh(new T.PlaneGeometry(ancho, fondo), traje)
    o.rotation.x = -VERTICAL
    o.position.set(x, y, z)
    o.renderOrder = 2
    this.escena.add(o)
    return o
  }

  desmontar() {
    this.escena.traverse((o) => {
      // El sol trae sus mapas de sombra: es lo que más pesa.
      if (o instanceof T.Light) o.dispose()
      if (!(o instanceof T.Mesh)) return
      o.geometry.dispose()
      for (const m of [o.material].flat() as T.Material[]) m.dispose()
    })
    for (const t of this.telas) t.dispose()
  }
}

export const GIRO = VERTICAL
