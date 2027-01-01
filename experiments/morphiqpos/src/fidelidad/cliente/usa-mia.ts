import { useEffect, useRef, useState } from 'react'

import type { DelCliente, PorEnlace } from '../datos/puerta'
import type { LoMio, Renglon } from '../datos/vista'
import { tantos, unPremio } from '../textos'

// LO SUYO, AL MOMENTO. Cuando en la caja suman o entregan, aquí llega solo: la tarjeta regresa a su frente, cae el sello y se dice qué pasó.

/** Lo que tarda en voltearse: el sello cae cuando ya se ve el frente. */
const VOLTEA = 640
const SE_DICE = 5200

export function dicePaso(nuevos: readonly Renglon[]): string | null {
  const canjeo = nuevos.find((x) => x.que === 'canjeo')
  if (canjeo) return `Canjeaste ${canjeo.premio ? unPremio({ nombre: canjeo.premio }) : 'tu premio'}`
  const gano = nuevos.find((x) => x.que === 'gano')
  if (gano?.premio) return `Te ganaste ${unPremio({ nombre: gano.premio })}`
  const sumo = nuevos.find((x) => x.que === 'sumo')
  if (sumo) return `Sumaste ${tantos(sumo.cuanto, sumo.de)}`
  return nuevos.some((x) => x.que === 'regreso') ? 'Se regresó una cuenta' : null
}

export function useMia(puerta: DelCliente | PorEnlace, { ensena, regresa }: { ensena: boolean; /** Vuelve a su frente. */ regresa: () => void }) {
  const [mia, setMia] = useState<LoMio | null>(() => puerta.mia())
  const [dicho, setDicho] = useState<string | null>(null)
  const ahi = useRef({ ensena, regresa, mia })
  useEffect(() => {
    ahi.current = { ensena, regresa, mia }
  })
  useEffect(() => {
    let [cae, calla] = [0, 0]
    const pone = () => {
      const nueva = puerta.mia()
      const { ensena: atras, regresa: frente, mia: antes } = ahi.current
      if (JSON.stringify(nueva) === JSON.stringify(antes)) return
      clearTimeout(cae)
      const nuevos = antes && nueva ? nueva.historia.filter((x) => !antes.historia.some((y) => y.id === x.id)) : []
      const paso = dicePaso(nuevos)
      if (paso) {
        setDicho(paso)
        clearTimeout(calla)
        calla = window.setTimeout(() => setDicho(null), SE_DICE)
      }
      if (!atras || !nuevos.length) return setMia(nueva)
      frente()
      cae = window.setTimeout(() => setMia(nueva), VOLTEA)
    }
    const deja = puerta.oye(pone)
    // Lo que vence, vence solo: al volver a la página se revisa.
    const vuelve = () => document.visibilityState === 'visible' && pone()
    document.addEventListener('visibilitychange', vuelve)
    return () => {
      deja()
      clearTimeout(cae)
      clearTimeout(calla)
      document.removeEventListener('visibilitychange', vuelve)
    }
  }, [puerta])
  return { mia, dicho }
}

/** Mientras enseña el código, la pantalla no se apaga. */
export function useDespierta(activo: boolean) {
  useEffect(() => {
    if (!activo || !('wakeLock' in navigator)) return
    let vivo = true
    let candado: WakeLockSentinel | null = null
    navigator.wakeLock.request('screen').then(
      (c) => (vivo ? (candado = c) : void c.release()),
      () => undefined, // Sin batería o sin permiso, se apaga como siempre.
    )
    return () => {
      vivo = false
      void candado?.release()
    }
  }, [activo])
}
