import { useEffect } from 'react'

import { rutaAnterior } from './router'
import type { RutaId } from './routes'

// A QUÉ PARTE DE UNA PANTALLA IR. El buscador de la configuración deja pedido el lugar y la pantalla lo toma al abrirse, una
// sola vez. Cada pantalla dice en su tabla qué lugares tiene; el que no es suyo o ya no está abre su entrada de siempre.

export type LugarDeCajas = 'monto' | 'cajas' | 'colores' | 'retiros' | 'pagan' | 'cancela' | 'cocina' | 'comision' | 'sale' | 'aCiegas'
export type LugarDelMapa = 'mesas' | 'pisos' | 'secciones'
export type LugarDeVentas = 'propina' | 'ofrecidas' | 'elige' | 'descuento' | 'cobran' | 'formas' | 'billetes' | 'terminal' | 'dividir' | 'iva'
export type LugarDeCocina = 'estaciones' | 'tiempos' | 'voz' | 'vista'
export type LugarDeCatalogo = 'compra' | 'merma' | 'cancelar' | 'rebaja' | 'aviso' | 'agotado'
export type LugarDeApariencia = 'paleta' | 'tarjetas' | 'fondo' | 'numeros' | 'movimiento'
export type LugarDeAvisos = 'mesa-llama' | 'platillo-listo' | 'insumo-acaba' | 'corte-falta' | 'como-suena' | 'sonido-del-cliente' | 'cada-sonido' | 'mis-sonidos'
export type LugarDeDatos = 'exportar' | 'respaldo' | 'importar' | 'ceros'
export type LugarDeFrecuentes = 'frecuente-cara' | 'frecuente-reglas' | 'frecuente-cobrar' | 'frecuente-va'
export type LugarDePersonas = 'persona-nueva' | 'puesto' | 'pin'
export type Lugar = LugarDeCajas | LugarDelMapa | LugarDeVentas | LugarDeCocina | LugarDePersonas | LugarDeDatos | LugarDeAvisos | LugarDeCatalogo | LugarDeApariencia | LugarDeFrecuentes

/** Quien pide un lugar: el buscador, y Personas, que lleva a la regla de cada puesto. */
const DESDE: readonly (RutaId | null | undefined)[] = ['configuracion', 'personas']
let pedido: Lugar | null = null
export const pedirLugar = (l: Lugar | null) => {
  pedido = l
}
/** El lugar pedido, si es de esta pantalla. Si a medio camino se fueron a otra, ya no cuenta. */
export function tomarLugar<L extends Lugar>(suyos: Readonly<Record<L, unknown>>): L | null {
  const l = DESDE.includes(rutaAnterior()) ? pedido : null
  pedido = null
  return l !== null && l in suyos ? (l as L) : null
}

/** Al llegar, pone el foco en `cual` y lo trae a la vista. Sin él, el foco se queda en la pantalla. */
export function useLlegar(cual: string | undefined) {
  useEffect(() => {
    if (!cual) return
    // Un cuadro después: al asentarse, la pantalla sube hasta arriba y toma el foco.
    const cuadro = requestAnimationFrame(() => {
      const a = document.querySelector<HTMLElement>(cual)
      a?.focus({ preventScroll: true })
      a?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(cuadro)
  }, [cual])
}
