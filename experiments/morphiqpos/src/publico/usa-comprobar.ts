import { useEffect, useRef, useState } from 'react'

import { INICIO, puedePedir, siguiente, TOPES_CODIGO, type Cambio, type No, type Paso, type PuertaTelefono, type R } from './pasos'
import { sirveTelefono } from './telefono'

export type AjustesDeComprobar = {
  puerta: PuertaTelefono
  /** La comprobación contra robots. Se pide al tocar «Continuar», no al abrir. */
  pideReto?: () => Promise<string>
  telefono?: string
  alComprobar: (telefono: string) => void
}
const clave = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
const sinCaer = async <T,>(f: () => Promise<R<T>>): Promise<R<T>> => {
  try {
    return await f()
  } catch {
    return { ok: false, porque: typeof navigator !== 'undefined' && !navigator.onLine ? 'sin-red' : 'fallo' }
  }
}

/** Lleva el paso a paso. Quien arma su propia página usa esto con `CampoTelefono` y `CampoCodigo`; si no, está `Comprobar`. */
export function useComprobar({ puerta, pideReto, telefono = '', alComprobar }: AjustesDeComprobar) {
  const [s, pon] = useState<Paso>({ ...INICIO, telefono })
  const vivo = useRef(s)
  const cambia = (c: Cambio) => pon((vivo.current = siguiente(vivo.current, c)))
  /** El intento sólo se renueva cuando ya contestaron: si se cayó la red, volver a tocar no manda dos mensajes. */
  const intento = useRef('')
  const quieto = useRef(false)
  useEffect(() => {
    quieto.current = false
    return () => void (quieto.current = true)
  }, [])

  const falla = (no: No) => cambia({ que: 'fallo', no })
  async function pide() {
    const antes = vivo.current
    if (antes.ocupado) return
    if (!sirveTelefono(antes.telefono)) return falla({ ok: false, porque: 'telefono' })
    cambia({ que: 'pidiendo' })
    intento.current ||= clave()
    const r = await sinCaer(async () => puerta.codigo({ telefono: antes.telefono, reto: pideReto ? await pideReto() : 'sin-reto', intento: intento.current }))
    if (quieto.current) return
    if (r.ok || (r.porque !== 'sin-red' && r.porque !== 'fallo')) intento.current = ''
    if (r.ok) cambia({ que: 'enviado', envio: r })
    else falla(r)
  }
  async function comprueba() {
    const { envio, codigo, ocupado, telefono } = vivo.current
    if (ocupado || !envio || codigo.length !== TOPES_CODIGO.cifras) return
    cambia({ que: 'comprobando' })
    const r = await sinCaer(() => puerta.comprobar(envio.envio, codigo))
    if (quieto.current) return
    if (!r.ok) return falla(r)
    cambia({ que: 'listo' })
    alComprobar(telefono)
  }
  return {
    ...s,
    puedePedir: puedePedir(s),
    escribeTelefono: (texto: string) => ((intento.current = ''), cambia({ que: 'telefono', texto })),
    /** Al sexto número se comprueba solo. */
    escribeCodigo: (texto: string) => {
      const antes = vivo.current.codigo
      cambia({ que: 'codigo', texto })
      if (vivo.current.codigo.length === TOPES_CODIGO.cifras && vivo.current.codigo !== antes) void comprueba()
    },
    pide,
    comprueba,
    cambiarTelefono: () => cambia({ que: 'cambiar' }),
  }
}

/** Segundos que faltan para una hora, contando. */
export function useFaltan(hasta: number | null) {
  const [ahora, pon] = useState(Date.now)
  const faltan = hasta ? Math.max(0, Math.ceil((hasta - ahora) / 1000)) : 0
  useEffect(() => {
    pon(Date.now())
    if (!hasta) return
    const t = setInterval(() => {
      const n = Date.now()
      pon(n)
      if (n >= hasta) clearInterval(t)
    }, 1000)
    return () => clearInterval(t)
  }, [hasta])
  return faltan
}
