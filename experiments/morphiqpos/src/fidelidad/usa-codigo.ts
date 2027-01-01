import { useEffect, useState } from 'react'

import type { DeCodigo } from './cara/dorso'
import { faltaPara, textoDe } from './datos/codigo'

/** El código de esa tarjeta, siempre el de ahora. Al volver a la pestaña se pone al día sin esperar. */
export function useCodigo(t: Readonly<{ llave: string; secreto: string; fijo?: string }> | null): DeCodigo | null {
  const [codigo, setCodigo] = useState<DeCodigo | null>(null)
  const [llave, secreto, fijo] = [t?.llave, t?.secreto, t?.fijo]
  useEffect(() => {
    if (fijo) return setCodigo({ texto: fijo })
    if (!llave || !secreto) return setCodigo(null)
    let vivo = true
    let reloj = 0
    const hace = async () => {
      clearTimeout(reloj)
      const ahora = Date.now()
      const texto = await textoDe({ llave, secreto }, ahora)
      if (!vivo) return
      setCodigo((c) => (c?.texto === texto ? c : { texto, quedan: faltaPara(ahora) }))
      reloj = window.setTimeout(hace, faltaPara(Date.now()) + 40)
    }
    const vuelve = () => document.visibilityState === 'visible' && void hace()
    void hace()
    document.addEventListener('visibilitychange', vuelve)
    return () => {
      vivo = false
      clearTimeout(reloj)
      document.removeEventListener('visibilitychange', vuelve)
    }
  }, [llave, secreto, fijo])
  return codigo
}
