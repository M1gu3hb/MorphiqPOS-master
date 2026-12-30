import type { CuentaEnPantalla } from '@morphiqpos/contracts'
import { useEffect, useRef, useState } from 'react'

import type { Mesa } from '~/data/salon'

import { cuentaDe } from './comandos/mesas'
import { comando } from './comandos/comando'
import { nombreDeMesa } from './estado'
import { FalloMotor, pedir } from './motor'

// A NOMBRE DE QUIÉN ESTÁ LA CUENTA DE UNA MESA. Quien viene de la lista de espera ya lo trae. Sólo con el motor: se lee al abrir la hoja de
// la mesa y se olvida al cerrarla. Es el nombre de un cliente: no va en `sobre`, `si` ni `no`, ni se guarda en el aparato.

/** Lo más que guarda el servidor. */
export const LARGO_DEL_NOMBRE = 60

/** En blanco se lo quita. */
export const nombrarCuenta = /* @__PURE__ */ comando('nombrarCuenta', {
  ruta: 'nombrar-cuenta',
  nombre: 'cuenta.nombrar',
  arma: (n: number, nombre: string) => {
    const no = `El nombre de la cuenta de ${nombreDeMesa(n)} no se guardó`
    return { sobre: String(n), cuerpo: { cuentaId: cuentaDe(n, no), nombre: nombre.trim().slice(0, LARGO_DEL_NOMBRE).trim() || null }, si: `Se guardó el nombre de la cuenta de ${nombreDeMesa(n)}`, no }
  },
  luego: () => undefined, // Quien lo escribió ya lo ve.
})

/** `null`: no tiene. `undefined`: no se pudo saber, y entonces no se dice ni se ofrece ponerlo. */
export async function nombreDeCuenta(cuentaId: string): Promise<string | null | undefined> {
  try {
    return (await pedir<CuentaEnPantalla>('cuenta', { cuentaId })).datos.nombre
  } catch (e) {
    if (e instanceof FalloMotor) return undefined
    throw e
  }
}

export type NombreEnLaHoja = Readonly<{
  nombre: string
  /** Tiene nombre, o se lo están poniendo. */
  seVe: boolean
  /** Recién pedido desde el menú: el cursor ya está ahí. */
  nuevo: boolean
  /** Cambia si no se guardó: el campo vuelve a lo que hay. */
  vez: number
  /** Sólo si no tiene. */
  ponerle?: () => void
  guardar: (nombre: string) => void
}>

function useDelMotor({ n, cuenta }: Pick<Mesa, 'n' | 'cuenta'>): NombreEnLaHoja | null {
  const [nombre, setNombre] = useState<string | null | undefined>()
  const [nuevo, setNuevo] = useState(false)
  const [vez, setVez] = useState(0)
  /** Lo que se leyó antes de guardar ya no cuenta. */
  const lectura = useRef(0)
  useEffect(() => {
    setNombre(undefined)
    setNuevo(false)
    if (!cuenta) return
    const esta = ++lectura.current
    void nombreDeCuenta(cuenta).then((x) => {
      if (esta === lectura.current) setNombre(x)
    })
    return () => void lectura.current++
  }, [cuenta])
  if (!cuenta || nombre === undefined) return null
  return {
    nombre: nombre ?? '',
    seVe: nombre !== null || nuevo,
    nuevo,
    vez,
    ...(nombre === null && !nuevo && { ponerle: () => setNuevo(true) }),
    guardar(texto) {
      const esta = ++lectura.current
      void nombrarCuenta(n, texto).then(
        () => {
          if (esta !== lectura.current) return
          setNombre(texto.trim() || null)
          setNuevo(false)
        },
        (e: unknown) => {
          setVez((v) => v + 1)
          throw e // Lo dice datos/vigia.ts con un aviso.
        },
      )
    },
  }
}
export const useNombreDeCuenta: (m: Pick<Mesa, 'n' | 'cuenta'>) => NombreEnLaHoja | null = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useDelMotor : () => null
