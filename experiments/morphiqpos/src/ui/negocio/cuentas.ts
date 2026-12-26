import { alcanzaPara, costoDe, insumoDe, margenPb, type Almacen } from '~/data/almacen'
import type { Platillo } from '~/data/menu'

/** Ya se escribió con qué se hace. */
export const conReceta = (a: Almacen, p: Platillo) => (p.cuentas ? p.cuentas.falta !== 'receta' : Boolean(a.recetas[p.id]))

/** Lo que cuesta un platillo, lo que deja y para cuántos hay. Con el motor lo dice el servidor; en la demostración, el almacén. */
export function cuentasDe(a: Almacen, p: Platillo, precio = p.precio) {
  const costo = p.cuentas ? (p.cuentas.costo === null ? null : BigInt(p.cuentas.costo)) : costoDe(a, p.id)
  const margen = margenPb(BigInt(Math.round(precio * 100)), costo)
  const hay = p.cuentas ? null : alcanzaPara(a, p.id)
  const platillos = p.cuentas ? p.cuentas.alcanza : (hay?.platillos ?? null)
  return {
    conReceta: conReceta(a, p),
    costo: costo === null ? null : Number(costo) / 100,
    margen: margen === null ? null : Math.round(margen / 100),
    alcanza: platillos === null ? null : { platillos, primero: hay ? insumoDe(a, hay.primero)?.nombre : undefined },
  }
}
