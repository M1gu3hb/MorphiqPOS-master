import type { MesaDelPlano, Plano, ZonaDelPlano } from './datos/tipos'
import type { Vista } from './pasos'

// DÓNDE VA CADA COSA. La hoja mide lo que mide su pregunta; lo que queda libre es la escena, y ahí se acomodan la mesa, la rueda y
// el mapa. Todo se mueve con `transform`, así que aquí salen números y no reglas de CSS.

export type Caja = Readonly<{ x: number; y: number; w: number; h: number }>
/** Desde aquí la hoja va al lado. */
export const ANCHA = 860
export const PANEL = 460
/** El aire de la hoja con las orillas, cuando va al lado. */
const ORILLA = 20
/** Lo que mide la mesa a tamaño completo. */
export const OBJETO = 300

/** En un teléfono bajito el nombre le deja su renglón a lo que ya se escogió: el mapa y la rueda lo necesitan más. */
export const esBajita = ({ w, h }: { w: number; h: number }) => w < ANCHA && h < 700
/** Lo que ocupa el encabezado en cada paso. */
const CIMA = { nombre: 148, pasos: 116, bajita: 66, mia: 76, ancha: 96 }
export const cimaDe = (mide: { w: number; h: number }, vista: Vista) =>
  mide.w >= ANCHA ? CIMA.ancha : vista === 'personas' ? CIMA.nombre : vista === 'mia' ? CIMA.mia : esBajita(mide) ? CIMA.bajita : CIMA.pasos

/** El lugar libre: arriba de la hoja en un teléfono, a su izquierda en una pantalla ancha. `cima`: lo que ocupa el encabezado. */
export const escenaDe = ({ w, h, hoja, cima }: { w: number; h: number; hoja: number; cima: number }): Caja =>
  w >= ANCHA ? { x: 0, y: cima, w: w - PANEL, h: Math.max(0, h - cima - 24) } : { x: 0, y: cima, w, h: Math.max(0, h - hoja - cima) }

/** Lo que mide la hoja: lo que lleva, sin pasarse de lo que cabe. */
export const altoDeHoja = ({ w, h, alto, cima }: { w: number; h: number; alto: number; cima: number }) => Math.max(0, Math.min(alto, h - (w >= ANCHA ? ORILLA * 2 : cima)))

/** La mesa, centrada en la escena y tan grande como quepa. */
export function enEscena(e: Caja, tope = 1.7) {
  const aire = 20
  return { x: e.x + e.w / 2, y: e.y + e.h / 2, escala: Math.max(0.2, Math.min(tope, (e.w - aire) / OBJETO, (e.h - aire) / OBJETO)) }
}

/** Pixeles por punto del plano antes de acercar. */
export const PUNTO = 10
/** Los pisos van uno debajo del otro, con su aire. */
export const ENTRE_PISOS = 16
export function alturaDelPiso(p: Plano, id: string): number {
  let y = 0
  for (const piso of p.pisos) {
    if (piso.id === id) return y
    y += piso.alto + ENTRE_PISOS
  }
  return 0
}

type Punto = Readonly<{ x: number; y: number }>
/** `corre`: lo que se puede recorrer a cada lado; cero si la zona cabe entera. `centro`: el de lo libre. */
export type Camara = Readonly<{ x: number; y: number; k: number; corre: Punto; centro: Punto }>
/** Una mesa se dibuja al menos así: más chica, su número no se lee. */
const SE_LEE = 30
/** Lo que un dedo atina sin fijarse. */
const DEDO = 44
/** Encuadra una zona y, si no cabe entera, deja recorrerla. */
export function camaraDe(p: Plano, z: Pick<ZonaDelPlano, 'piso' | 'x0' | 'y0' | 'x1' | 'y1'>, e: Caja, menor: number): Camara {
  const [aire, tope] = [{ x: 3, y: 2 }, 13]
  const [w, h] = [z.x1 - z.x0 + aire.x * 2, z.y1 - z.y0 + aire.y * 2]
  const k = Math.min(tope, Math.max(Math.min(e.w / w, e.h / h), SE_LEE / menor)) / PUNTO
  const arriba = alturaDelPiso(p, z.piso)
  const centro = { x: e.x + e.w / 2, y: e.y + e.h / 2 }
  const sobra = (mide: number, cabe: number) => Math.max(0, (mide * PUNTO * k - cabe) / 2)
  return { k, centro, corre: { x: sobra(w, e.w), y: sobra(h, e.h) }, x: centro.x - ((z.x0 + z.x1) / 2) * PUNTO * k, y: centro.y - (arriba + (z.y0 + z.y1) / 2) * PUNTO * k }
}
/** Lo que se le agrega a cada lado de una mesa, en puntos del plano, para que se toque como de 44. */
export const faltaAlDedo = ({ w, h }: Pick<MesaDelPlano, 'w' | 'h'>, { k }: Pick<Camara, 'k'>) => Math.max(0, DEDO / k - Math.min(w, h) * PUNTO) / 2
/** La misma cámara, recorrida con el dedo: hasta la última mesa y ni un paso más. */
export function recorre(c: Camara, d: Punto): Camara {
  const hasta = (n: number, tope: number) => Math.min(tope, Math.max(-tope, n))
  return { ...c, x: c.x + hasta(d.x, c.corre.x), y: c.y + hasta(d.y, c.corre.y) }
}
/** Lo que hay que recorrer para ver esa mesa al centro. */
export function hacia(p: Plano, id: string | null, c: Camara): Punto {
  const q = dondeQuedo(p, id, c)
  return q ? { x: c.centro.x - q.x, y: c.centro.y - q.y } : { x: 0, y: 0 }
}
/** El hueco del mapa: debajo de las pestañas de las zonas, si hay más de una. */
const PESTANAS = 52
export const libreDe = (e: Caja, zonas: number): Caja => (zonas > 1 ? { ...e, y: e.y + PESTANAS, h: Math.max(80, e.h - PESTANAS) } : e)
/** Lo que se recorre se pierde al llegar al encabezado y a la hoja. `null`: cabe entero y no hay nada que cortar. */
export const ventanaDe = (e: Caja, { corre }: Pick<Camara, 'corre'>) => (corre.y > 0 ? { desde: e.y, hasta: e.y + e.h } : null)
/** En ese hueco: en una pantalla ancha se ve el piso completo; en un teléfono, una zona a la vez. */
export function encuadra(p: Plano, zona: string, e: Caja, ancha: boolean): Camara {
  const z = p.zonas.find((x) => x.id === zona) ?? p.zonas[0]
  const suyas = p.mesas.filter((m) => p.zonas.find((x) => x.id === m.zona)?.piso === z.piso)
  const marco = ancha ? { piso: z.piso, x0: 1, y0: 1, x1: Math.max(...suyas.map((m) => m.x + m.w / 2)), y1: Math.max(...suyas.map((m) => m.y + m.h / 2)) } : z
  return camaraDe(p, marco, e, Math.min(...p.mesas.map((m) => Math.min(m.w, m.h))))
}
/** El centro de una mesa y su lado menor, ya en la pantalla. */
export function dondeQuedo(p: Plano, id: string | null, c: Camara) {
  const m = p.mesas.find((x) => x.id === id)
  if (!m) return null
  const arriba = alturaDelPiso(p, p.zonas.find((x) => x.id === m.zona)?.piso ?? '')
  return { ...enPantalla(c, m.x, arriba + m.y), lado: Math.min(m.w, m.h) * PUNTO * c.k }
}
/** Dónde cae un punto del plano con esa cámara. */
export const enPantalla = (c: Camara, x: number, y: number) => ({ x: c.x + x * PUNTO * c.k, y: c.y + y * PUNTO * c.k })
