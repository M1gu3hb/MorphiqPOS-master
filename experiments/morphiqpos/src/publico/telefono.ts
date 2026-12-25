// EL TELÉFONO DE LA GENTE en las páginas públicas: diez cifras de México, sin país. Se escribe como sea y se guarda así.

const CIFRAS = 10
/** Las ciudades con clave de dos cifras: se dicen «55 2718 4406». Las demás, «222 718 4406». */
const DE_DOS = ['55', '56', '33', '81']

/** Lo que alguien pegó o el teléfono puso solo: con espacios, con +52, con el 1 de antes o con 044. */
export function limpiaTelefono(texto: string) {
  const n = texto.replace(/\D/g, '')
  const sinPais = n.length >= 13 && n.startsWith('521') ? n.slice(3) : n.length >= 12 && n.startsWith('52') ? n.slice(2) : n.length >= 13 && /^04[45]/.test(n) ? n.slice(3) : n
  return sinPais.slice(0, CIFRAS)
}
/** Diez cifras, de una clave que existe (ninguna empieza con 0 ni con 1) y no la misma diez veces. */
export const sirveTelefono = (n: string) => /^[2-9]\d{9}$/.test(n) && !/^(\d)\1{9}$/.test(n)

/** «55 2718 4406». También a medias, mientras se escribe. */
export function comoSeDice(n: string) {
  const c = DE_DOS.some((d) => n.startsWith(d)) ? 2 : 3
  const mitad = c + (CIFRAS - c) / 2
  return (c === 2 ? [n.slice(0, 2), n.slice(2, mitad), n.slice(mitad)] : [n.slice(0, 3), n.slice(3, 6), n.slice(6)]).filter(Boolean).join(' ')
}
/** Para enseñarlo sin decirlo: «•• •••• ••06». */
export const tapado = (n: string) => {
  const dicho = comoSeDice(n)
  return dicho.slice(0, -2).replace(/\d/g, '•') + dicho.slice(-2)
}
