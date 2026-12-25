/** Una marca corta de un texto, para reconocerlo sin dejarlo escrito. No es un secreto: con ella no se protege nada. */
export function huella(texto: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (const x of texto) {
    a = Math.imul(a ^ x.codePointAt(0)!, 2654435761)
    b = Math.imul(b ^ x.codePointAt(0)!, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `h${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`
}
