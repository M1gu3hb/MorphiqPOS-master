import type { Rol as Puesto, SesionEnPantalla } from '@morphiqpos/contracts'

import { deCorto, nombreLimpio, type Persona, type Rol } from '~/data/personal'

import { PUESTOS } from '../equipo'

// Los siete puestos del motor y a cuál de los cuatro de la pantalla llega cada uno. Quien manda ve lo de gerencia; lo que
// de verdad puede hacer cada quien lo decide el servidor en cada acción, no este cuadro.

const EN_PANTALLA: Readonly<Record<Puesto, Rol | null>> = {
  dueno: 'duena',
  administrador: 'duena',
  gerente: 'duena',
  cajero: 'caja',
  mesero: 'mesero',
  cocina: 'cocina',
  // En restaurante no hay pantalla de almacén: entrar para no ver nada sería peor que decirlo.
  almacen: null,
}

export const rolDe = (puesto: Puesto): Rol | null => EN_PANTALLA[puesto] ?? null

/** La persona que contestó el motor, como la conoce la pantalla. `null`: su puesto no tiene pantalla. El PIN no se guarda. */
export function personaDeSesion(s: SesionEnPantalla): Persona | null {
  const rol = rolDe(s.rol)
  const nombre = nombreLimpio(s.nombre) || PUESTOS[rol ?? 'mesero']
  // Quien entró es siempre el primero de «quién atiende» (datos/mesas-vivas.ts). Cocina no atiende mesas.
  return rol && { id: `${s.rol}:${nombre}`, nombre, ...deCorto(nombre), rol, puesto: PUESTOS[rol], pin: '', mesero: rol === 'cocina' ? undefined : 0 }
}
