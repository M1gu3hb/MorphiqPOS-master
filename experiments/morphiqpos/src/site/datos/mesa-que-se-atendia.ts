import type { MesaDelSalon } from '@morphiqpos/contracts'

import { esDeLlevar } from '~/data/llevar'
import { nombreLimpio, type Persona } from '~/data/personal'
import { avisar } from '~/ui/aviso'

import { laMesa } from '../nombres'
import { ponerRuta, rutaActual } from '../router'

// LA MESA QUE SE ATENDÍA. Recargar la página a media orden regresa a ella, no a la primera del salón. La pestaña recuerda cuál era,
// qué cuenta llevaba y si era de quien la atendía; con la primera respuesta del servidor se ve si sigue igual. Si no, se dice y se
// va al mapa: lo que se anotara ahí sería de otra gente. Cuándo se recuerda y cuándo se pregunta lo decide datos/mesas-vivas.ts.

const CLAVE = 'morphiqpos-mesa'
/** En vez del id de una mesa: se tomaba un pedido para llevar. */
const UNA_BOLSA = 'bolsa'
type Atendida = Readonly<{ de: string; mesa: string; cuenta: string | null; suya: boolean }>

/** A la que se vuelve mientras contesta el servidor. */
let era: Atendida | null = null
let guardada = ''

/** La que lleva la cuenta: ella misma o, si está unida, la principal. */
const conLaCuenta = (mesas: readonly MesaDelSalon[], m: MesaDelSalon) => mesas.find((x) => x.id === m.unidaA) ?? m
const esDe = (m: MesaDelSalon, yo: Persona) => nombreLimpio(m.atiende ?? '') === yo.nombre

/** Alguien empieza: si acaba de recargar, la que atendía. De un pedido para llevar se vuelve a su lista, donde está con lo que lleva. */
export function volverALaMesa(yo: Persona) {
  era = null
  guardada = ''
  try {
    const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Atendida | null
    if (v?.de !== yo.id) return
    if (v.mesa !== UNA_BOLSA) era = v
    else if (rutaActual() === 'orden') ponerRuta('para-llevar')
  } catch {
    // Lo guardado no se entiende: se empieza en la primera, como siempre.
  }
}
export const mesaALaQueSeVuelve = () => era?.mesa

export function olvidarLaMesa() {
  era = null
  guardada = ''
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {}
}

/** Con la que se está ahora: su número y su id. Mientras no se sepa si la de antes sigue igual, se queda la de antes. */
export function recordarLaMesa(yo: Persona, mesas: readonly MesaDelSalon[], n: number, id: string | undefined) {
  const m = mesas.find((x) => x.id === id)
  const bolsa = esDeLlevar(n)
  if (era || !(m || bolsa)) return
  const lleva = m && conLaCuenta(mesas, m)
  const nueva = JSON.stringify({ de: yo.id, mesa: m?.id ?? UNA_BOLSA, cuenta: lleva?.cuentaId ?? null, suya: !!lleva && esDe(lleva, yo) } satisfies Atendida)
  if (nueva === guardada) return
  guardada = nueva
  try {
    sessionStorage.setItem(CLAVE, nueva)
  } catch {
    // Sin almacenamiento: al recargar se empieza en la primera.
  }
}

/** Contestó el servidor. `numero`: el que tiene aquí cada mesa. */
export function revisarLaMesa(yo: Persona, mesas: readonly MesaDelSalon[], id: string | undefined, numero: (id: string) => number | undefined) {
  const antes = era
  era = null
  // Sin cuenta no había nada que cuidar; y si ya escogió otra, ésa es.
  if (!antes?.cuenta || antes.mesa !== id || rutaActual() !== 'orden') return
  const m = mesas.find((x) => x.id === id)
  const n = m && numero(m.id)
  if (!m || n === undefined) return
  const lleva = conLaCuenta(mesas, m)
  const titulo = lleva.cuentaId !== antes.cuenta ? seFue(n, antes.cuenta, mesas, numero) : antes.suya && !esDe(lleva, yo) ? `Ahora ${laMesa(n)} la atiende ${nombreLimpio(lleva.atiende ?? '') || 'otra persona'}` : null
  if (!titulo) return
  avisar({ titulo, detalle: 'Escoge en el mapa a quién le tomas la orden.', tono: 'alerta' })
  ponerRuta('mesas')
}

function seFue(n: number, cuenta: string, mesas: readonly MesaDelSalon[], numero: (id: string) => number | undefined) {
  const otra = numero(mesas.find((x) => x.cuentaId === cuenta)?.id ?? '')
  return otra === undefined ? `La cuenta de ${laMesa(n)} ya se cerró` : `La gente de ${laMesa(n)} ahora está en ${laMesa(otra)}`
}
