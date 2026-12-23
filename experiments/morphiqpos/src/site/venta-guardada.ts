import { useSyncExternalStore } from 'react'

import { CLAVE_DE_VENTAS, leerVentas, mismaVenta, VENTA_DE_FABRICA, type AjustesDeVenta } from '~/data/ventas'

import { MOTOR } from './datos/encendido'

// Ventas y cobro, como está guardado en este equipo. Aquí sólo se lee y se guarda: lo que se le puede hacer está en
// site/ventas.ts, que ya sabe de cuentas abiertas. Este archivo no: de aquí lo toman la sesión, los permisos y los papeles.

const guardado = (clave: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? 'null')
  } catch {
    return null
  }
}
function leer(): AjustesDeVenta {
  // Con el motor, las guarda el servidor.
  if (MOTOR) return VENTA_DE_FABRICA
  // El tope y cómo se divide vivían en el panel de este aparato: con lo que ahí se puso empieza la demostración.
  const { topeDescuento, dividir } = (guardado('morphiqpos-personal') ?? {}) as { topeDescuento?: number; dividir?: unknown }
  const suyo = { puntosBase: Number(topeDescuento) * 100 }
  return leerVentas(guardado(CLAVE_DE_VENTAS), leerVentas({ alDividir: dividir, descuentos: { topes: { mesero: suyo, cajero: suyo } } }))
}
let puestas = leer()
/** Las que este aparato no pudo guardar. */
let sinGuardar: AjustesDeVenta | null = null
const oyentes = new Set<() => void>()

export const ventaGuardada = () => puestas
export const useVentaGuardada = () => useSyncExternalStore(alCambiarVenta, ventaGuardada)
/** El IVA del negocio: con él se abren las cuentas. */
export const ivaDelNegocio = () => puestas.iva
export const seGuardo = () => puestas !== sinGuardar
export function alCambiarVenta(o: () => void) {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
const avisar = () => oyentes.forEach((o) => o())

/** La pone y la guarda. `false`: se ve, pero este aparato no la pudo guardar. */
export function guardarVenta(v: AjustesDeVenta): boolean {
  puestas = v
  sinGuardar = null
  try {
    localStorage.setItem(CLAVE_DE_VENTAS, JSON.stringify(v))
  } catch {
    sinGuardar = v
  }
  avisar()
  return seGuardo()
}

/** La que guardó otra ventana de este aparato. */
function tomarLaDeLaOtra() {
  const nuevas = leer()
  if (mismaVenta(nuevas, puestas)) return
  puestas = nuevas
  sinGuardar = null
  avisar()
}
/** Vuelve a leer lo guardado, por si no llegó el aviso. Lo que este aparato no pudo guardar no se pierde: eso no se relee. */
export const tomarVentaGuardada = () => void (seGuardo() && tomarLaDeLaOtra())
// `null`: se borró todo lo de este sitio.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => (e.key === CLAVE_DE_VENTAS || e.key === null) && tomarLaDeLaOtra())
