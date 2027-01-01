import type { Avance } from '../datos/vista'
import { LETRAS, type LetraDeCara } from './letras'

// Lo que dice la tarjeta, y de qué tamaño para que quepa.

/** «Café de olla» a media frase: «café de olla». Si empieza con siglas se queda igual. */
export const enFrase = (s: string) => (s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s)
// «un café», «una orden de tacos», «churros»: lo que son varios, o medio, va sin artículo.
const DE_ELLA = /^(orden|carne|noche|leche|nieve|miel|sal|flor|coliflor|vez|botella|baguette|torre)$|a$|(ci|si)ón$|dad$/i
const NO_DE_ELLA = /^(agua|mapa|día|aguachile)$/i
const NI_UNO = /^[\d$%]|^medi[oa]$|s$/i
/** Lo que manda en el nombre: «Hot cakes», de «Hot cakes con miel». */
const hastaElCon = /,|\s(con|de|del|al|a|en|para|sin|y|e|o)\s/i
function articulo(nombre: string, el: string, ella: string): string {
  const manda = nombre.trim().split(hastaElCon)[0].split(/\s+/)
  if (manda.some((x) => NI_UNO.test(x))) return ''
  return DE_ELLA.test(manda[0]) && !NO_DE_ELLA.test(manda[0]) ? `${ella} ` : `${el} `
}
type ConNombre = Readonly<{ nombre: string }>
export const unPremio = ({ nombre }: ConNombre) => articulo(nombre, 'un', 'una') + enFrase(nombre)
export const elPremio = ({ nombre }: ConNombre) => articulo(nombre, 'el', 'la') + enFrase(nombre)
export const miles = (v: number) => String(Math.abs(v)).replace(/\B(?=(\d{3})+$)/g, ',').replace(/^/, v < 0 ? '−' : '')

export function loQueSigue(a: Avance): string {
  if (a.ganados.length) return a.ganados.length === 1 ? `Ya ganaste ${unPremio(a.ganados[0].premio)}` : `Tienes ${a.ganados.length} premios por canjear`
  if (!a.sigue) return a.como === 'puntos' && a.premios.length ? 'Ya te alcanza para todo' : ''
  const { falta, premio } = a.sigue
  const que = a.como === 'puntos' ? (falta === 1 ? 'punto' : 'puntos') : ''
  return `${falta === 1 ? 'Falta' : 'Faltan'} ${miles(falta)}${que ? ` ${que}` : ''} para ${unPremio(premio)}`
}
/** Lo mismo, tan completo como quepa en `letras`. Lo que se recorta es el nombre del premio. */
export function loQueSigueEn(a: Avance, letras: number): string {
  const todo = loQueSigue(a)
  if (todo.length <= letras) return todo
  if (a.ganados.length === 1) return corta(a.ganados[0].premio.nombre, letras)
  if (!a.sigue) return corta(todo, letras)
  const { falta, premio } = a.sigue
  const faltan = `${falta === 1 ? 'Falta' : 'Faltan'} ${miles(falta)}`
  const para = `${faltan} para `
  const suyo = enteras(unPremio(premio), letras - para.length)
  return suyo ? para + suyo : `${faltan}: ${corta(enFrase(premio.nombre), letras - `${faltan}: `.length)}`
}
const SUELTA = /^(un|una|con|de|del|al|a|en|para|sin|y|e|o|el|la|los|las)$/i
/** Las palabras enteras que quepan, sin acabar en «de»: «churros con chocolate…». Vacío: no cabe ni la primera. */
function enteras(s: string, letras: number): string {
  if (s.length <= letras) return s
  const palabras = s.split(/\s+/)
  for (let n = palabras.length - 1; n > 0; n--) {
    const t = `${palabras.slice(0, n).join(' ').replace(/,$/, '')}…`
    if (t.length <= letras && !SUELTA.test(palabras[n - 1])) return t
  }
  return ''
}
const corta = (s: string, letras: number) => enteras(s, letras) || `${s.slice(0, Math.max(1, letras - 1)).trimEnd()}…`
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
