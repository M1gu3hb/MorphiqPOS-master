/** «Nueva», y si ya hay una, «Nueva 2»: dos con el mismo nombre no se distinguen, y el servidor no las guarda. */
export function nombreLibre(nombre: string, hay: readonly string[]): string {
  const son = new Set(hay.map((n) => n.toLowerCase()))
  let n = 1
  while (son.has((n === 1 ? nombre : `${nombre} ${n}`).toLowerCase())) n++
  return n === 1 ? nombre : `${nombre} ${n}`
}
