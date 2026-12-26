import type { Avance } from '../datos/vista'
import { LETRAS, type LetraDeCara } from './letras'

// Lo que dice la tarjeta, y de qué tamaño para que quepa.

/** «Café de olla» a media frase: «café de olla». Si empieza con siglas se queda igual. */
export const enFrase = (s: string) => (s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s)
export const miles = (v: number) => String(Math.abs(v)).replace(/\B(?=(\d{3})+$)/g, ',').replace(/^/, v < 0 ? '−' : '')

export function loQueSigue(a: Avance): string {
  if (a.ganados.length) return a.ganados.length === 1 ? `${a.ganados[0].premio.nombre}, ya es tuyo` : `Tienes ${a.ganados.length} premios por canjear`
  if (!a.sigue) return a.como === 'puntos' && a.premios.length ? 'Ya te alcanza para todo' : ''
  const { falta, premio } = a.sigue
  const que = a.como === 'puntos' ? (falta === 1 ? 'punto' : 'puntos') : ''
  return `${falta === 1 ? 'Falta' : 'Faltan'} ${miles(falta)}${que ? ` ${que}` : ''} para tu ${enFrase(premio.nombre)}`
}
/** Lo mismo, tan completo como quepa en `letras`. Lo que se recorta al final es el nombre del premio. */
export function loQueSigueEn(a: Avance, letras: number): string {
  const todo = loQueSigue(a)
  if (todo.length <= letras) return todo
  const corta = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, Math.max(1, n - 1)).trimEnd()}…`)
  if (a.ganados.length === 1) return corta(a.ganados[0].premio.nombre, letras)
  if (!a.sigue) return corta(todo, letras)
  const [falta, que] = [miles(a.sigue.falta), enFrase(a.sigue.premio.nombre)]
  const sinPuntos = `${a.sigue.falta === 1 ? 'Falta' : 'Faltan'} ${falta} para tu ${que}`
  if (sinPuntos.length <= letras) return sinPuntos
  const antes = `A ${falta} de tu `
  return antes + corta(que, letras - antes.length)
}
/** En cuántos renglones de `por` letras queda, sin partir palabras. */
export function enCuantos(texto: string, por: number): number {
  const r = texto.split(' ').reduce((a, x) => (a.va && a.va + 1 + x.length <= por ? { ...a, va: a.va + 1 + x.length } : { va: x.length, son: a.son + 1 + (x.length > por ? 1 : 0) }), { va: 0, son: 0 })
  return r.son
}
/** Lo que sigue, tan completo como quepa en `renglones` de `por` letras. */
export function loQueSigueEnRenglones(a: Avance, letras: number, por: number, renglones: number): string {
  for (let n = letras; n > 14; n--) {
    const t = loQueSigueEn(a, n)
    if (enCuantos(t, por) <= renglones) return t
  }
  return loQueSigueEn(a, 14)
}
export function comoVaEnPalabras(a: Avance): string {
  const va = a.como === 'puntos' ? `${miles(a.saldo)} ${a.saldo === 1 ? 'punto' : 'puntos'}` : `${Math.max(0, a.saldo)} de ${a.cuantas} ${a.cuantas === 1 ? 'visita' : 'visitas'}`
  const sigue = loQueSigue(a)
  return sigue ? `${va}. ${sigue}.` : `${va}.`
}

/**
 * El nombre del negocio en uno, dos o tres renglones, tan grande como quepa. Se parte donde queda más parejo; nunca a media palabra.
 * `ancho` y `alto`: el espacio, en centésimos de la tarjeta.
 */
export function tallaDe(texto: string, letra: LetraDeCara, ancho: number, alto: number, max: number): Readonly<{ renglones: readonly string[]; talla: number }> {
  const { titulo: t, ancho: cadaLetra } = LETRAS[letra]
  const cabe = (xs: readonly string[]) => Math.min(max, ancho / (Math.max(...xs.map((x) => x.length), 1) * cadaLetra), alto / (xs.length * t.renglon))
  const palabras = texto.trim().split(/\s+/)
  const junta = (a: number, b?: number) => palabras.slice(a, b).join(' ')
  const cortes = palabras.slice(1).map((_, i) => i + 1)
  const deTantos = (partidas: readonly (readonly string[])[]) => partidas.map((renglones) => ({ renglones, talla: cabe(renglones) })).sort((a, b) => b.talla - a.talla)[0]
  const una = { renglones: [junta(0)], talla: cabe([junta(0)]) }
  const dos = deTantos(cortes.map((a) => [junta(0, a), junta(a)]))
  const tres = deTantos(cortes.flatMap((a) => cortes.filter((b) => b > a).map((b) => [junta(0, a), junta(a, b), junta(b)])))
  // Otro renglón sólo si de verdad gana: un nombre corto se ve mejor en uno.
  const enDos = dos && dos.talla > una.talla * 1.35 ? dos : una
  const mejor = tres && tres.talla > enDos.talla * 1.2 ? tres : enDos
  return { ...mejor, talla: Math.round(mejor.talla * 100) / 100 }
}
