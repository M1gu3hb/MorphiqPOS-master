import { avisar } from '~/ui/aviso'

import { MOTOR } from './datos/encendido'
import { esDeGesto } from './datos/gesto'

// LO QUE CONTESTÓ EL SERVIDOR a lo que se guarda solo. Cada almacén lo dice aquí, y lo enseña la señal (ui/senal.tsx) de la pantalla que
// lo cambió. Si esa pantalla ya no está, nadie lo toma: entonces lo dice un aviso.

export type Cosa = 'portal' | 'reservas' | 'codigos' | 'negocio' | `foto ${string}`
/** `espera`: no hay red, y sale solo cuando vuelva. `no`: no se guardó, y por qué. */
export type Contesto = Readonly<{ como: 'si' } | { como: 'espera' | 'no'; titulo: string; detalle?: string }>
/** Cómo acabó. `null`: otro cambio se lo llevó, y ése lo dirá. `nada`: se dejó como estaba. */
export type AlFinal = boolean | Contesto | null | 'nada'
/** Lo que se sabe en cuanto se cambia algo. `va`: lo contesta su almacén. */
export type Quedo = boolean | 'va' | Promise<AlFinal>
type Oye = (c: Contesto) => boolean

const oyen = new Map<Cosa, Set<Oye>>()
/** `f` dice si lo tomó: una pantalla sólo enseña lo que se cambió en ella. */
export function alContestar(cosa: Cosa, f: Oye) {
  const suyos = oyen.get(cosa) ?? new Set<Oye>()
  oyen.set(cosa, suyos.add(f))
  return () => void suyos.delete(f)
}
/** Cierto si alguien ya lo está enseñando. */
const contesto = (cosa: Cosa, c: Contesto) => [...(oyen.get(cosa) ?? [])].map((f) => f(c)).includes(true)

const SIN_RED = { titulo: 'Todavía no se guarda', detalle: 'No hay conexión. Deja abierta esta página: se guarda solo en cuanto vuelva.' } as const
type Dicho = Readonly<{ titulo: string; detalle: string }>

/** Con lo que cada almacén dice cómo le fue. */
export function vozDe(cosa: Cosa) {
  /** Ya se dijo que no hay red: no se repite cada vez que se intenta. */
  let yaDicho = false
  return {
    si() {
      yaDicho = false
      contesto(cosa, { como: 'si' })
    },
    espera() {
      if (!contesto(cosa, { como: 'espera', ...SIN_RED }) && !yaDicho) avisar({ ...SIN_RED, tono: 'alerta' })
      yaDicho = true
    },
    no({ titulo, detalle }: Dicho) {
      yaDicho = false
      if (!contesto(cosa, { como: 'no', titulo, detalle })) avisar({ titulo, detalle, tono: 'alerta' })
    },
  }
}

/** Lo que su almacén aceptó: con el motor falta que conteste; en la demostración ya quedó. */
export const loSabra = (bien: boolean): Quedo => (MOTOR && bien ? 'va' : bien)
/** Para lo que contesta por su cuenta: si quedó, y si no, por qué. */
export const comoQuedo = (va: Promise<unknown>): Promise<Contesto> =>
  va.then(
    () => ({ como: 'si' }),
    (e: unknown) => {
      if (!esDeGesto(e)) throw e
      return { como: 'no', titulo: e.titulo, detalle: e.detalle }
    },
  )
