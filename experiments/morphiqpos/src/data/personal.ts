// Las personas de ejemplo del turno y su rol. El PIN es de prueba y es interfaz, no seguridad: el candado de
// verdad del laboratorio es `middleware.js`. Cada PIN es de una sola persona: con cuatro toques se sabe quién entra.

export type Rol = 'duena' | 'caja' | 'mesero' | 'cocina'

/** Lo que cada rol encuentra al entrar: el nombre del rol para la navegación y la frase con que se le recibe. */
export const ROLES: Record<Rol, { nombre: string; frase: string }> = {
  duena: { nombre: 'Administración', frase: 'Así va el día' },
  caja: { nombre: 'Caja', frase: 'La caja es tuya' },
  mesero: { nombre: 'Servicio', frase: 'Tu salón te espera' },
  cocina: { nombre: 'Cocina', frase: 'Esto hay en curso' },
}

export type Persona = {
  id: string
  nombre: string
  corto: string
  iniciales: string
  rol: Rol
  /** Cómo se le dice a su puesto, con su género: «Mesera», «Cocinero». */
  puesto: string
  pin: string
  /** Su lugar en `MESEROS` (data/restaurante.ts), si atiende mesas: así «quién atiende» sale de quien entró. */
  mesero?: number
  /** A qué hora entró a su turno. Sin hora, hoy descansa. */
  entro?: string
  /** Sale en la entrada como PIN de prueba: una persona por rol. */
  muestra?: true
}

/** El equipo de ejemplo. Las cuatro de `muestra` son las de la entrada, una por rol. */
export const PERSONAS: readonly Persona[] = [
  { id: 'maydana', nombre: 'Maydana Herrera', corto: 'Maydana', iniciales: 'MH', rol: 'duena', puesto: 'Dueña', pin: '1111', entro: '12:40', muestra: true },
  { id: 'miguel', nombre: 'Miguel Solís', corto: 'Miguel', iniciales: 'MS', rol: 'caja', puesto: 'Cajero', pin: '2222', mesero: 2, entro: '13:00', muestra: true },
  { id: 'itzel', nombre: 'Itzel Ramírez', corto: 'Itzel', iniciales: 'IR', rol: 'mesero', puesto: 'Mesera', pin: '3333', mesero: 0, entro: '13:00', muestra: true },
  { id: 'tomas', nombre: 'Tomás Aguilar', corto: 'Tomás', iniciales: 'TA', rol: 'cocina', puesto: 'Cocinero', pin: '4444', entro: '12:00', muestra: true },
  { id: 'ramiro', nombre: 'Ramiro Cárdenas', corto: 'Ramiro', iniciales: 'RC', rol: 'mesero', puesto: 'Mesero', pin: '5555', mesero: 1, entro: '13:00' },
  { id: 'emiliano', nombre: 'Emiliano Ortega', corto: 'Emiliano', iniciales: 'EO', rol: 'mesero', puesto: 'Mesero', pin: '6666', mesero: 3, entro: '17:00' },
  { id: 'paola', nombre: 'Paola Méndez', corto: 'Paola', iniciales: 'PM', rol: 'mesero', puesto: 'Mesera', pin: '7777', mesero: 4 },
]

export const LARGO_PIN = 4

// El equipo que cuenta es el vivo: la dueña cambia un PIN o da de alta a alguien en «Negocio» (site/equipo.ts) y la
// entrada y la autorización de gerencia ya lo conocen.
let vivo: readonly Persona[] = PERSONAS
export const equipo = () => vivo
export const ponerEquipo = (p: readonly Persona[]) => {
  vivo = p
}

export const personaDe = (id: string | null | undefined) => vivo.find((p) => p.id === id) ?? null
export const personaDelPin = (pin: string) => vivo.find((p) => p.pin === pin) ?? null
/** Quien puede autorizar un descuento grande o una cancelación: gerencia (la dueña, o quien ella ponga con ese rol). */
export const gerenteDelPin = (pin: string) => vivo.find((p) => p.rol === 'duena' && p.pin === pin) ?? null
export const autoriza = (pin: string) => gerenteDelPin(pin) !== null
