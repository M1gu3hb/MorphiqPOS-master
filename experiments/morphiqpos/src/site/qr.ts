import { useSyncExternalStore } from 'react'

import { llaveDeRuta, mesaDeLlave } from '~/data/llaves'

import { mesaDeLlaveEnElMotor } from './datos/codigos-del-motor'
import { MOTOR } from './datos/encendido'
import { sesion } from './sesion'

// El QR de una mesa y la mesa que se pidió abrir desde fuera de Mesas.
//
// El QR de cada mesa lleva la dirección del portal con la mesa: https://…/morphiqpos/portal?mesa=7. Así sirve dos veces:
// con la cámara del teléfono, el cliente abre la carta de su mesa; con el lector del POS (ui/lector-qr.tsx), el mesero abre
// la mesa sin salir. Los que se imprimen en «Códigos de las mesas» llevan una llave (…/m/…, data/llaves.ts). Los de antes (…/mesas?mesa=7) siguen abriendo el POS, y también se aceptan «mesa:7», «Mesa 7» o el
// número solo, por si las etiquetas ya impresas dicen otra cosa.
// Un aviso del sistema que se toca (el service worker) y la dirección con ?mesa= al abrir el POS llegan aquí también.

const RUTAS_CON_MESA = /\/(morphiqpos|aura)\/(mesas|orden|cobrar|portal)\/?$/

/** La mesa que dice un código, o `null` si no es de una mesa que esté ahora en el mapa. */
export function mesaDelCodigo(texto: string): number | null {
  const t = texto.trim()
  let n: number | null = null
  const suelto = /^(?:mesa[\s:#-]*)?(\d{1,3})$/i.exec(t)
  if (suelto) n = Number(suelto[1])
  else {
    try {
      const url = new URL(t, typeof location === 'undefined' ? 'https://morphiqpos-master.vercel.app' : location.origin)
      const m = url.searchParams.get('mesa')
      const llave = llaveDeRuta(url.pathname)
      if (llave) n = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? mesaDeLlaveEnElMotor(llave) : mesaDeLlave(llave)
      else if (m && RUTAS_CON_MESA.test(url.pathname) && /^\d{1,3}$/.test(m)) n = Number(m)
    } catch {}
  }
  // Con el motor, qué mesas hay lo dice el servidor: aquí sólo se pide que sea un número de mesa.
  return n !== null && n >= 1 && (MOTOR || sesion().mesas.some((m) => m.n === n)) ? n : null
}

/** La dirección que lleva el QR de la mesa `n`. */
export const direccionDeMesa = (n: number, origen = typeof location === 'undefined' ? 'https://morphiqpos-master.vercel.app' : location.origin) => `${origen}/morphiqpos/portal?mesa=${n}`

// ─── La mesa pedida ─────────────────────────────────────────────────────────

let pedida: number | null = null
const oyentes = new Set<() => void>()

/** Pide que Mesas abra la mesa `n` (al montarse o, si ya está, en cuanto se entere). */
export function pedirMesa(n: number) {
  pedida = n
  oyentes.forEach((o) => o())
}

/** Mesas la toma una vez y la borra. */
export function tomarMesaPedida(): number | null {
  const n = pedida
  pedida = null
  return n
}

export function useMesaPedida(): number | null {
  return useSyncExternalStore(
    (f) => (oyentes.add(f), () => void oyentes.delete(f)),
    () => pedida,
    () => null,
  )
}

// Al abrir el POS con ?mesa= (el QR leído con la cámara del teléfono, o un aviso tocado), esa mesa queda pedida y la
// dirección se limpia: recargar no la vuelve a abrir.
if (typeof location !== 'undefined') {
  const n = new URLSearchParams(location.search).has('mesa') ? mesaDelCodigo(location.href) : null
  if (n !== null && /\/mesas\/?$/.test(location.pathname)) {
    pedida = n
    history.replaceState(history.state, '', location.pathname)
  }
}
