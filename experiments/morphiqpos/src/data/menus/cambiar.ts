import { CLAVE_DE_MENU, MENU, MENUS, type MenuId } from '.'

// CAMBIAR DE CARTA DE MUESTRA. Lo de ejemplo se arma al abrir, así que se anota cuál y se vuelve a empezar: ninguna mesa, bolsa ni
// teléfono se queda con un platillo que ya no está.

export type CartaDeMuestra = 'fabrica' | MenuId
export const LA_PUESTA: CartaDeMuestra = MENU?.id ?? 'fabrica'
export const CARTAS_DE_MUESTRA: readonly { id: CartaDeMuestra; nombre: string; nota: string }[] = [
  { id: 'fabrica', nombre: 'Restaurante de brasa', nota: 'La de siempre: entradas, brasa, mariscos, tacos y mezcales.' },
  ...MENUS.map(({ id, nombre, nota }) => ({ id, nombre, nota })),
]

/** Lo del Portal que nombra platillos y se queda guardado entre visitas: lo juntado, lo que va en camino y los precios del turno. */
const NOMBRAN = /^morphiqpos-portal-(cuenta-|cola-|mias$|codigos$)/

/** Anota la elegida y vuelve a empezar. `false`: este aparato no la pudo guardar y todo sigue igual. */
export function ponerCartaDeMuestra(cual: CartaDeMuestra, empezar: () => void = () => location.reload()): boolean {
  try {
    if (cual === 'fabrica') localStorage.removeItem(CLAVE_DE_MENU)
    else localStorage.setItem(CLAVE_DE_MENU, cual)
    for (const k of Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))) if (k && NOMBRAN.test(k)) localStorage.removeItem(k)
  } catch {
    return false
  }
  empezar()
  return true
}

/** El lugar en la mesa del teléfono que está abierto. Lo guarda su pestaña, así que sólo él lo puede soltar. */
const LUGAR = /^morphiqpos-portal-yo-/

/** Las demás ventanas abiertas —la cocina, el teléfono de la mesa— vuelven a empezar con ella. */
export function seguirLaCartaDeMuestra(empezar: () => void = () => location.reload()) {
  addEventListener('storage', (e) => {
    if (e.key !== CLAVE_DE_MENU || (e.newValue ?? 'fabrica') === LA_PUESTA) return
    // Su cuenta se borró con el cambio: si se queda con el lugar, la mesa le dice «ya se cerró» aunque vuelva a leer el código.
    for (const k of Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i))) if (k && LUGAR.test(k)) sessionStorage.removeItem(k)
    empezar()
  })
}
