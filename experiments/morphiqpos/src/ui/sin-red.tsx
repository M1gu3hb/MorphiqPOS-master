import { WifiConnected01Icon, WifiOff01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { momento } from '~/momentos'
import { useEnLinea } from '~/site/idavuelta'
import { useSesion } from '~/site/sesion'

import { Ico } from './base'

// SIN CONEXIÓN: lo dice el marco, en todas las pantallas, mientras dura. Una cuenta de vidrio arriba al centro, con
// lo que se quedó esperando (las comandas que no salieron). Al volver la red lo dice una vez («De vuelta en línea»),
// lo pendiente sale solo (site/cocina-simulada.ts) y la cuenta se va por donde llegó.

/** Cuánto se queda diciendo que volvió la red (ms). */
const DICE_VOLVIO = 2600
/** Lo que tarda en irse (partes/idavuelta.css → .a-sin-red[data-sale]). */
const SALIDA = 320

export function SinRed() {
  const linea = useEnLinea()
  const { cocina } = useSesion()
  const enCola = cocina.filter((c) => c.envio?.fase === 'fallo' && c.envio.fallo === 'sinConexion').length
  // 'fuera': sin red · 'volvio': acaba de volver · 'sale': se está yendo · null: no hay nada que decir.
  const [paso, setPaso] = useState<'fuera' | 'volvio' | 'sale' | null>(linea ? null : 'fuera')
  // Lo que había en cola al volver: «De vuelta en línea · mandando 2».
  const [mandando, setMandando] = useState(0)
  const cola = useRef(enCola)
  if (!linea) cola.current = enCola
  // Sólo «vuelve» si antes se había ido.
  const estuvoFuera = useRef(!linea)

  useEffect(() => {
    if (!linea) {
      estuvoFuera.current = true
      setPaso('fuera')
      momento('atencion')
      return
    }
    if (!estuvoFuera.current) return
    setMandando(cola.current)
    setPaso('volvio')
    const t1 = window.setTimeout(() => setPaso('sale'), DICE_VOLVIO)
    const t2 = window.setTimeout(() => {
      estuvoFuera.current = false
      setPaso(null)
    }, DICE_VOLVIO + SALIDA)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [linea])

  const fuera = paso === 'fuera'
  const comandas = (n: number) => (n === 1 ? '1 comanda' : `${n} comandas`)
  return (
    <div role="status" aria-live="polite">
      {paso && (
        <p className="a-sin-red" data-paso={fuera ? 'fuera' : 'volvio'} data-sale={paso === 'sale' ? '' : undefined}>
          <Ico icon={fuera ? WifiOff01Icon : WifiConnected01Icon} size={16} />
          <span key={fuera ? 'fuera' : 'volvio'} className="a-cambia">
            <span className="font-medium">{fuera ? 'Sin conexión' : 'De vuelta en línea'}</span>
            {fuera && enCola > 0 && <span className="text-suave"> · {comandas(enCola)} en cola</span>}
            {!fuera && mandando > 0 && <span className="text-suave"> · mandando {comandas(mandando)}</span>}
          </span>
        </p>
      )}
    </div>
  )
}
