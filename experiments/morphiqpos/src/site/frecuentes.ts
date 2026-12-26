import { MOTOR } from './datos/encendido'

// LO ÚNICO que el resto del punto de venta sabe de la tarjeta de cliente frecuente: si está encendida y si se ofrece al cobrar (y, al cobrar,
// frecuentes-cobro.ts). Lo demás (reglas, tarjetas, movimientos) está en src/fidelidad y sólo se baja si hace falta.

export const CLAVE_FRECUENTES = 'morphiqpos-frecuentes-si'
export function hayFrecuentes(): { si: boolean; enCobrar: boolean } {
  try {
    // Con el motor, lo dirá la sesión.
    const x = MOTOR ? null : (JSON.parse(localStorage.getItem(CLAVE_FRECUENTES) ?? 'null') as { si?: unknown; enCobrar?: unknown } | null)
    return { si: x?.si === true, enCobrar: x?.enCobrar === true }
  } catch {
    return { si: false, enCobrar: false }
  }
}
