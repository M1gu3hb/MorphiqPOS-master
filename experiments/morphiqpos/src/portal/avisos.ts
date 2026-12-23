import { useEffect, useRef, useState } from 'react'

import type { Foto } from './datos/tipos'

// Lo que se dice de paso: un renglón que se quita solo. Uno a la vez; el nuevo reemplaza al de antes.

const DURA = 4200
/** Lo del pedido de otra persona se lee de reojo. */
const DURA_AJENO = 3000

export function useDicho() {
  const [dicho, setDicho] = useState<string | null>(null)
  const reloj = useRef(0)
  const di = (texto: string | null, dura = DURA) => {
    clearTimeout(reloj.current)
    setDicho(texto)
    if (texto) reloj.current = window.setTimeout(() => setDicho(null), dura)
  }
  useEffect(() => () => clearTimeout(reloj.current), [])
  return [dicho, di] as const
}

/** «Santi sumó Rib eye a la leña»: lo que otro acaba de sumar, comparando con lo que había. */
export function loQueSumaron(antes: Foto, f: Foto): string | null {
  if (antes.trayendo || !f.yo || antes.yo !== f.yo) return null
  const habia = new Map(antes.lineas.map((l) => [l.id, l.cantidad]))
  const l = f.lineas.find((x) => x.de !== f.yo && !x.ronda && x.cantidad > (habia.get(x.id) ?? 0))
  const quien = l && f.gente.find((g) => g.id === l.de)
  return quien ? `${quien.nombre} sumó ${l.nombre}` : null
}

export function useLoAjeno(f: Foto, di: (t: string, dura?: number) => void) {
  const antes = useRef(f)
  useEffect(() => {
    const t = loQueSumaron(antes.current, f)
    antes.current = f
    if (t) di(t, DURA_AJENO)
  }, [f])
}
