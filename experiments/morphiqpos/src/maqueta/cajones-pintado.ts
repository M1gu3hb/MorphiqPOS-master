// Lo que comparten el mostrador vivo y el de la versión ligera: qué se ve en él y cómo se pintan sus letras. Sin three.js.

export type Cajon = {
  id: string
  nombre: string
  color: string
  /** Las iniciales de quien la tiene. Sin ellas está libre y no lleva llave. */
  llave?: string
  /** Se quedó abierta de otro día: lo que se lee en la tira de papel que le cuelga. */
  ayer?: readonly [dia: string, mes: string]
}
export type Escena = {
  /** La de este aparato, debajo de su pantalla. */
  aqui: Cajon | null
  /** Con cuánto abre: el cajón sale y se llena. Sin él, está cerrado. */
  fondo?: number
  /** Las demás, apiladas; la primera, arriba. */
  pila: readonly Cajon[]
  /** De las apiladas, la que se tocó: se levanta. */
  asoma?: string
  /** En «Retiros»: desde cuánto pide PIN, en pesos. Es un fajo con su candado; con cero (siempre), el candado va en el cajón. */
  retiro?: number
  /** En «Corte»: qué parte de la propina va a cocina, en porcentaje. Son dos tarros con las mismas monedas repartidas. */
  cocina?: number
}

export const TINTA = '#17131f'
export const CREMA = '#fbf3e6'
export const LETRA = 'Geist, sans-serif'
type Lienzo = CanvasRenderingContext2D
type Recuadro = readonly [x: number, y: number, ancho: number, alto: number]

/** Parte un nombre largo en dos renglones parejos. */
export function enDos(nombre: string): readonly string[] {
  const p = nombre.split(' ')
  let mejor: readonly string[] = [nombre]
  for (let i = 1; i < p.length; i++) {
    const r = [p.slice(0, i).join(' '), p.slice(i).join(' ')]
    if (Math.max(...r.map((s) => s.length)) < Math.max(...mejor.map((s) => s.length))) mejor = r
  }
  return mejor
}

/** Recorta con puntos lo que no cabe ni en letra chica. */
function recorta(c: Lienzo, texto: string, ancho: number) {
  if (c.measureText(texto).width <= ancho) return texto
  let t = texto
  while (t.length > 1 && c.measureText(`${t}…`).width > ancho) t = t.slice(0, -1)
  return `${t.trimEnd()}…`
}

/** El nombre de la caja en su rótulo: en un renglón, o en dos si es largo. */
export function pintaRotulo(c: Lienzo, nombre: string, [x, y, w, h]: Recuadro) {
  c.fillStyle = TINTA
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  const ancho = w * 0.915
  const letra = (talla: number) => (c.font = `500 ${talla}px ${LETRA}`)
  const cabe = (s: string, tope: number) => {
    letra(tope)
    return Math.min(tope, (tope * ancho) / Math.max(1, c.measureText(s).width))
  }
  let renglones: readonly string[] = [nombre]
  let talla = cabe(nombre, h * 0.59)
  if (talla < h * 0.37) {
    renglones = enDos(nombre)
    talla = Math.max(h * 0.26, Math.min(...renglones.map((r) => cabe(r, h * 0.38))))
  }
  letra(talla)
  renglones.forEach((r, i) => c.fillText(recorta(c, r, ancho), x + w / 2, y + h * 0.53 + (i - (renglones.length - 1) / 2) * talla * 1.1))
}

/** Las iniciales en la ficha de la llave. */
export function pintaIniciales(c: Lienzo, iniciales: string, [x, y, w, h]: Recuadro) {
  c.fillStyle = TINTA
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = `600 ${h * 0.44}px ${LETRA}`
  c.fillText(iniciales, x + w / 2, y + h * 0.53)
}

/** La fecha en la tira de papel: el día grande y su mes. */
export function pintaFecha(c: Lienzo, [dia, mes]: readonly [string, string], [x, y, w, h]: Recuadro) {
  c.fillStyle = TINTA
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  c.font = `600 ${h * 0.58}px ${LETRA}`
  c.fillText(dia, x + w / 2, y + h * 0.6)
  c.font = `500 ${h * 0.26}px ${LETRA}`
  c.fillText(mes, x + w / 2, y + h * 0.89)
}

// ─── Cuánto dinero se ve ────────────────────────────────────────────────────

/** Los cinco lugares de billetes: su color y cuántos lleva un fondo de $2,000. */
export const BILLETES = [
  { valor: '500', color: '#6d92dd', tantos: 0 },
  { valor: '200', color: '#69b07c', tantos: 3 },
  { valor: '100', color: '#e07a5c', tantos: 6 },
  { valor: '50', color: '#dc7fb0', tantos: 10 },
  { valor: '20', color: '#5fb9c4', tantos: 10 },
] as const
export const MAX_BILLETES = 15
export const MAX_MONEDAS = 7
/** Cuántos billetes y monedas se ven de cada uno con ese fondo: los fajos crecen con lo que se elige. */
export const cuantosDe = (fondo: number, i: number) => ({
  billetes: Math.max(0, Math.min(MAX_BILLETES, Math.round(i === 0 ? (fondo > 6000 ? 10 : 0) : (BILLETES[i]!.tantos * fondo) / 2000))),
  monedas: Math.max(0, Math.min(MAX_MONEDAS, Math.round(((5 - i * 0.7) * fondo) / 2000))),
})

/** Los billetes de cien del fajo: con poco se ve al menos uno, y de ahí para arriba ya no crece más. */
export const MAX_FAJO = 30
export const billetesDe = (retiro: number) => (retiro > 0 ? Math.max(1, Math.min(MAX_FAJO, Math.round(retiro / 100))) : 0)
/** Las monedas de los dos tarros. */
export const MONEDAS = 120
/** En la versión ligera van por puños: uno por cada cinco por ciento. */
export const PUNOS = 20
export const monedasDe = (parte: number) => Math.max(0, Math.min(MONEDAS, Math.round((MONEDAS * parte) / 100)))
