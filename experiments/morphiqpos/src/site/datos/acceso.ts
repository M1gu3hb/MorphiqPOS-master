import { personaDelPin, type Persona } from '~/data/personal'

import { servidor } from './acceso-servidor'

// QUIÉN ABRE LA PUERTA. El mismo gesto de la entrada con dos salidas: en la demostración, el PIN se compara aquí con los de
// prueba y se sabe al instante; con el motor lo compara el servidor, que además abre y cierra la sesión. La pantalla sólo
// pregunta «¿de quién es?».

/** Lo que contesta la puerta. Sin `aviso`, el PIN no es de nadie; con él, no se pudo entrar por otra cosa y dice cuál. */
export type Acceso = { persona: Persona; aviso?: undefined } | { persona: null; aviso?: string }

export type Puerta = {
  probarPin(pin: string): Acceso | Promise<Acceso>
  /** Quien estaba ya salió de la pantalla: se cierra también donde haga falta. */
  cerrarSesion(): void
}

const memoria: Puerta = {
  probarPin(pin) {
    const persona = personaDelPin(pin)
    return persona ? { persona } : { persona: null }
  },
  cerrarSesion() {},
}

export const { probarPin, cerrarSesion } = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? servidor : memoria
