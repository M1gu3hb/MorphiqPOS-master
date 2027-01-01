import type { TarjetaEnServicio } from '@morphiqpos/contracts'
import { useSyncExternalStore } from 'react'

import { MOTOR } from './datos/encendido'

// LO ÚNICO que el resto del punto de venta sabe de la tarjeta de cliente frecuente: si está encendida y si se ofrece al cobrar (y, al cobrar,
// frecuentes-cobro.ts). Lo demás (reglas, tarjetas, movimientos) está en src/fidelidad y sólo se baja si hace falta.

export const CLAVE_FRECUENTES = 'morphiqpos-frecuentes-si'
export function hayFrecuentes(): { si: boolean; enCobrar: boolean } {
  if (MOTOR) return { si: enServicio?.encendido === true, enCobrar: enServicio?.encendido === true && enServicio.enCobrar }
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE_FRECUENTES) ?? 'null') as { si?: unknown; enCobrar?: unknown } | null
    return { si: x?.si === true, enCobrar: x?.enCobrar === true }
  } catch {
    return { si: false, enCobrar: false }
  }
}

// ─── Con el motor ───────────────────────────────────────────────────────────
// Lo dice el servidor (datos/frecuentes-vivos.ts). Encendida, se queda en la pestaña para que al recargar no parpadee: no lleva nada de nadie.
// Apagada no se recuerda: pudo encenderse en otro aparato, y se espera a que lo diga el servidor.

const EN_LA_PESTANA = 'morphiqpos-frecuentes-del-motor'
function recordado(): TarjetaEnServicio | null {
  if (!MOTOR) return null
  try {
    const x = JSON.parse(sessionStorage.getItem(EN_LA_PESTANA) ?? 'null') as TarjetaEnServicio | null
    return typeof x?.encendido === 'boolean' ? x : null
  } catch {
    return null
  }
}
let enServicio = /* @__PURE__ */ recordado()
const oyentes = /* @__PURE__ */ new Set<() => void>()

/** Lo último que dijo el servidor. Nulo: todavía no se sabe. */
export const frecuentesDelMotor = () => enServicio
export function ponerFrecuentesDelMotor(x: TarjetaEnServicio | null) {
  if (JSON.stringify(x) === JSON.stringify(enServicio)) return
  enServicio = x
  try {
    if (x?.encendido) sessionStorage.setItem(EN_LA_PESTANA, JSON.stringify(x))
    else sessionStorage.removeItem(EN_LA_PESTANA)
  } catch {
    // Sin almacenamiento: al recargar se espera la respuesta.
  }
  oyentes.forEach((o) => o())
}
export function alCambiarFrecuentes(o: () => void) {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
/** Para quien se dibuja según esté encendida o no: la barra de navegación y la puerta de cada pantalla. */
export const useFrecuentesDelMotor = () => useSyncExternalStore(alCambiarFrecuentes, frecuentesDelMotor)
