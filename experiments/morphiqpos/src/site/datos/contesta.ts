import { personaActual } from '../persona'
import { esDeGesto } from './gesto'
import { FalloMotor, SERVIDOR, SIN_RESPUESTA } from './motor'

// LO QUE UNA PANTALLA HACE CON UN BOTÓN QUE ESPERA SU RESPUESTA: `{ ok: true, … }` con lo que contestó el servidor, o por qué no.
// Los tres estados y la clave de cada gesto los pone el comando (datos/comandos/comando.ts); aquí sólo se le da esa forma.

export type No = Readonly<{ ok: false; porque: string }>
export type Salio<Mas = object> = (Readonly<{ ok: true }> & Mas) | No
export const no = (porque: string): No => ({ ok: false, porque })

/** Lo que se está pidiendo: el segundo toque en lo mismo espera la misma respuesta. */
const van = new Map<string, Promise<unknown>>()
export function pide<Mas extends object>(que: readonly unknown[], hacer: () => Promise<Mas>): Promise<Salio<Mas>> {
  const de = personaActual()?.id
  const id = JSON.stringify([de, ...que])
  const va = van.get(id)
  if (va) return va as Promise<Salio<Mas>>
  const esta = intentar(de, hacer).finally(() => van.delete(id))
  van.set(id, esta)
  return esta
}
async function intentar<Mas extends object>(de: string | undefined, hacer: () => Promise<Mas>): Promise<Salio<Mas>> {
  try {
    const mas = await hacer()
    // Ya está otra persona: lo que se conteste no es suyo.
    return personaActual()?.id === de ? { ok: true, ...mas } : no('Cambió la persona.')
  } catch (e) {
    if (esDeGesto(e)) return no(e.detalle)
    if (e instanceof FalloMotor) return no(porQueNoLlega(e))
    throw e
  }
}
/** Lo que contestó un comando, si alcanzó a llegar. */
export async function oir<T>(hacer: (oye: (datos: unknown) => void) => Promise<void>): Promise<T | null> {
  const dicho: { es: T | null } = { es: null }
  await hacer((datos) => (dicho.es = datos as T))
  return dicho.es
}
/** Por qué no llegó algo que se pidió. */
export function porQueNoLlega({ codigo, message }: FalloMotor) {
  if (codigo === SIN_RESPUESTA) return 'No hay conexión.'
  return codigo === SERVIDOR || !message ? 'El servidor no contestó.' : message
}
