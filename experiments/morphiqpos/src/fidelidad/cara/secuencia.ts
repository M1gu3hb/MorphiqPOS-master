import { useEffect, useRef, useState } from 'react'

import type { Avance } from '../datos/vista'

// QUÉ SE VE Y EN QUÉ ORDEN. Los datos cambian de golpe; la tarjeta no. Los sellos nuevos caen uno por uno; si con ellos se llenó, primero
// se ve llena, luego se celebra y hasta entonces se vacía y entrega el premio.

export const CAE = 620
export const ENTRE = 170
/** Cuándo toca la tarjeta, dentro de la caída: ahí suena y vibra. */
export const TOCA = 300
const LLENA = 1500

export type Momento = 'quieta' | 'cae' | 'llena' | 'gana'
export type EnEscena = Readonly<{ avance: Avance; /** Los sellos que van cayendo, con su turno. */ nuevos: readonly number[]; momento: Momento }>

/** Los pasos para ir de lo que se veía a lo de ahora. Puro, para poder probarlo. */
export function pasosDe(antes: Avance, ahora: Avance): readonly Readonly<{ espera: number; escena: EnEscena }>[] {
  const fin: EnEscena = { avance: ahora, nuevos: [], momento: 'quieta' }
  const trae = ahora.ganados.filter((g) => !antes.ganados.some((x) => x.id === g.id))
  const ganoAlgo = trae.length > 0
  if (antes.como !== ahora.como || antes.cuantas !== ahora.cuantas) return [{ espera: 0, escena: fin }]
  const gana = { ...fin, momento: 'gana' as const }
  if (ahora.como === 'puntos') {
    if (ahora.saldo <= antes.saldo) return [{ espera: 0, escena: fin }]
    const alcanza = ahora.premios.some((p) => p.en > antes.saldo && p.en <= ahora.saldo)
    return [{ espera: 0, escena: { ...fin, momento: 'cae' } }, { espera: CAE + 300, escena: alcanza ? gana : fin }, ...(alcanza ? [{ espera: LLENA, escena: fin }] : [])]
  }
  // Con lo mismo que llevaba y uno de medio camino no se llenó: se lo regresaron.
  const dioLaVuelta = ahora.saldo < antes.saldo || (ahora.saldo === antes.saldo && trae.some((g) => g.premio.en >= ahora.cuantas))
  const seLleno = ganoAlgo && dioLaVuelta && ahora.saldo < ahora.cuantas
  const llega = seLleno ? ahora.cuantas : ahora.saldo
  if (llega <= antes.saldo) return [{ espera: 0, escena: ganoAlgo ? gana : fin }, ...(ganoAlgo ? [{ espera: LLENA, escena: fin }] : [])]
  const nuevos = Array.from({ length: llega - Math.max(0, antes.saldo) }, (_, i) => Math.max(0, antes.saldo) + i)
  const cayendo: EnEscena = { avance: { ...ahora, saldo: llega, ganados: antes.ganados, sigue: seLleno ? null : ahora.sigue }, nuevos, momento: 'cae' }
  const cayeron = CAE + (nuevos.length - 1) * ENTRE + 80
  if (!seLleno) return [{ espera: 0, escena: ganoAlgo ? cayendo : { ...cayendo, avance: ahora } }, { espera: cayeron, escena: ganoAlgo ? gana : fin }, ...(ganoAlgo ? [{ espera: LLENA, escena: fin }] : [])]
  return [
    { espera: 0, escena: cayendo },
    { espera: cayeron, escena: { ...cayendo, nuevos: [], momento: 'llena' } },
    { espera: LLENA, escena: gana },
    { espera: LLENA, escena: fin },
  ]
}

export function useSecuencia(avance: Avance, { alCaer, alGanar }: { alCaer?: (cual: number) => void; alGanar?: () => void }): EnEscena {
  const [escena, setEscena] = useState<EnEscena>({ avance, nuevos: [], momento: 'quieta' })
  const antes = useRef(avance)
  const avisos = useRef({ alCaer, alGanar })
  useEffect(() => {
    avisos.current = { alCaer, alGanar }
  })
  const firma = JSON.stringify(avance)
  useEffect(() => {
    const era = antes.current
    antes.current = avance
    if (JSON.stringify(era) === firma) return
    const relojes: number[] = []
    let t = 0
    for (const { espera, escena: sigue } of pasosDe(era, avance)) {
      t += espera
      const pon = () => {
        setEscena(sigue)
        if (sigue.momento === 'gana') avisos.current.alGanar?.()
        if (sigue.momento !== 'cae') return
        const cuales = sigue.nuevos.length ? sigue.nuevos : [-1]
        cuales.forEach((i, orden) => relojes.push(window.setTimeout(() => avisos.current.alCaer?.(i), TOCA + orden * ENTRE)))
      }
      if (t) relojes.push(window.setTimeout(pon, t))
      else pon()
    }
    return () => relojes.forEach(clearTimeout)
    // La firma dice si de verdad cambió algo, aunque llegue otro objeto igual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma])
  return escena
}
