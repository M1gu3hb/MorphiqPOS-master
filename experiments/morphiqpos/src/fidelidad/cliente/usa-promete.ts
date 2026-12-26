import { useEffect, useState } from 'react'

import type { Avance } from '../datos/vista'

// ANTES DE DARSE DE ALTA, la tarjeta enseña lo que promete: se llena una vez, sola, y vuelve a quedar en cero. En cuanto la persona
// escribe su nombre, ya es la suya: vacía.

const ESPERA = 900
const LLENA = 3600

const quieta = () => {
  const r = document.documentElement
  return r.dataset.version === 'ligera' || r.dataset.movimiento === 'calma' || matchMedia('(prefers-reduced-motion: reduce)').matches
}
export function usePromete(vacia: Avance | null, activa: boolean): Avance | null {
  const [llena, setLlena] = useState(false)
  useEffect(() => {
    if (!activa || quieta()) return setLlena(false)
    const a = setTimeout(() => setLlena(true), ESPERA)
    const b = setTimeout(() => setLlena(false), ESPERA + LLENA)
    return () => (clearTimeout(a), clearTimeout(b))
  }, [activa])
  if (!llena || !activa || !vacia) return null
  const saldo = vacia.como === 'visitas' ? vacia.cuantas : (vacia.premios.at(-1)?.en ?? 0)
  // Sin premios «ganados»: es una muestra, no un saldo.
  return { ...vacia, saldo, sigue: null }
}
