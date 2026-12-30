import type { CajaEnPantalla, CajasEnPantalla } from '@morphiqpos/contracts'

import { diaDe } from '~/data/cajas'
import { nombreLimpio, type Persona } from '~/data/personal'

import { nombreDeCaja, ponerCajasDelMotor } from '../cajas'
import { cajaDe, estado, poner, type Turno } from './estado'
import { pedir } from './motor'
import { horaEnCorto } from './traducir-corte'
import { idDeCaja, traducirCajas, traducirReglas } from './traducir'

// LAS CAJAS QUE MANDA EL MOTOR, puestas donde la pantalla las lee: cuáles hay (site/cajas.ts) y cómo está cada una
// (datos/estado.ts). Igual que las mesas (datos/mesas-vivas.ts): cuándo se piden lo decide datos/vigia.ts, y la última
// respuesta se guarda en la pestaña para que al recargar no se vea cerrada una caja que está abierta. Lo del dinero de la caja
// (`caja`) no se guarda ahí ni se queda aquí: eso lo lleva el corte (datos/corte-vivo.ts), sólo en memoria.

const CLAVE = 'morphiqpos-caja-abierta'
type Llegado = Readonly<{ de: string; cajas: CajasEnPantalla }>

let yo: Persona | null = null
let llegado: Llegado | null = null
/** La que se tocó en «Abrir caja», mientras siga libre. */
let escogida: string | null = null
let puesto = ''
let lugares: ReadonlyMap<string, number> = new Map()
/** El corte más nuevo que hizo este aparato: con él se puede reabrir, mientras su caja siga libre. */
let previo: Readonly<{ cajaId: string; nombre: string; turno: Turno }> | null = null
/** Se le hizo su corte aquí: sigue debajo de la pantalla hasta que se escoja otra. */
let recienCerrada: string | null = null

/** La que le toca a este aparato, si tiene una; si no, la primera libre: así las ordena el servidor. */
export function primeraLibre(): string | null {
  const [suya] = llegado?.cajas.libres ?? []
  return suya ? idDeCaja(suya.lugar, '') : null
}

/** Alguien empieza: nada de lo de antes; si acaba de recargar, lo que recuerda la pestaña. Va después de `empezarSalon`, que deja todo vacío. */
export function empezarCajas(persona: Persona) {
  yo = persona
  llegado = null
  escogida = null
  puesto = ''
  lugares = new Map()
  previo = null
  recienCerrada = null
  olvidarAjustes()
  ponerCajasDelMotor([], 0)
  try {
    const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Llegado | null
    if (v?.de !== persona.id) return
    llegado = v
    ponerLlegado()
  } catch {
    llegado = null // Lo guardado no se entiende: se espera a lo que conteste el servidor.
  }
}

export function olvidarCajas() {
  olvidarAjustes()
  yo = null
  llegado = null
  previo = null
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {}
}

/** Pide cómo están las cajas y, en cuanto `cuando` lo permita, las pone. `sola`: nadie tocó nada (datos/motor.ts). */
export async function traerCajas(cuando?: () => Promise<void>, sola = false) {
  const de = yo
  const turno = ++pedidas
  const { datos } = await pedir<CajasEnPantalla>('caja', {}, { sola })
  await cuando?.()
  // Entró alguien más, o ya se puso una que se pidió después: ésta es de antes.
  if (!de || yo !== de || turno < puestas) return
  puestas = turno
  llegado = { de: de.id, cajas: { ...datos, caja: null } }
  ponerLlegado()
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(llegado))
  } catch {
    // Sin almacenamiento: al recargar se espera la respuesta.
  }
}
let pedidas = 0
let puestas = 0

function ponerLlegado() {
  if (!llegado) return
  const { reglas, ultimoCorte } = llegado.cajas
  let t = traducirCajas(llegado.cajas, { escogida: escogida ?? recienCerrada })
  // La que estaba abierta aquí y ya no: se le hizo su corte. Se queda a la vista, libre.
  if (t.aqui === null && estado.aqui !== null && estado.turno && t.lugares.has(estado.aqui)) {
    recienCerrada = estado.aqui
    t = traducirCajas(llegado.cajas, { escogida: recienCerrada })
  }
  if (previo && previo.cajaId === ultimoCorte?.cajaId) {
    const { nombre, turno } = previo
    const suya = t.cajas.find((c) => c.nombre === nombre && t.lugares.has(c.id))
    const como = suya && t.estan.get(suya.id)
    // Mientras no se escoja otra, la del último corte de hoy es la que sigue a la vista.
    if (como) t = { ...t, aqui: t.aqui ?? (turno.dia ? null : suya.id), estan: new Map([...t.estan, [suya.id, { ...como, turnoPrevio: turno }]]) }
  }
  const nuevo = JSON.stringify([t.cajas, t.montoCentavos, t.aqui, [...t.estan], reglas])
  if (nuevo === puesto) return
  puesto = nuevo
  lugares = t.lugares
  ponerCajas(() => ponerCajasDelMotor(t.cajas, t.montoCentavos, reglas ? traducirReglas(reglas) : undefined))
  const { [t.aqui ?? '']: suya, ...otras } = Object.fromEntries(t.estan)
  const { turno = null, turnoPrevio = null, fondoDejado = null, movimientos = [], delEquipo } = suya ?? {}
  poner({ ...estado, aqui: t.aqui, turno, turnoPrevio, fondoDejado, movimientos, delEquipo, otras, sinCajas: undefined })
}

/** Mientras se cambian en Cajas, lo que llega no pisa lo que se está cambiando (datos/cajas-ajustes.ts). */
let ponerCajas: (pone: () => void) => void = (pone) => pone()
let olvidarAjustes = () => {}
/** `olvida`: entró alguien más, y lo que faltaba guardar era de quien estaba. */
export function conAjustesDeCajas(como: typeof ponerCajas, olvida: () => void) {
  ponerCajas = como
  olvidarAjustes = olvida
}
/** Lo que se cambió ya se guardó, o no: se vuelve a ver lo que dijo el servidor. */
export function ponerCajasOtraVez() {
  puesto = ''
  ponerLlegado()
}

/** ¿Ya se le hizo su corte aquí? */
export const seCerroAqui = (cajaId: string) => llegado?.cajas.ultimoCorte?.cajaId === cajaId && !llegado.cajas.abiertas.some((a) => a.id === cajaId)

/** De quién fue el último corte de este aparato, para poder reabrirlo. Se pide una vez, y sólo donde se abre la caja. */
export async function traerPrevio(sola = false) {
  const de = yo
  const cajaId = llegado?.cajas.ultimoCorte?.cajaId
  if (!cajaId || previo?.cajaId === cajaId || estado.turno) return
  const { datos } = await pedir<CajasEnPantalla>('caja', { cajaId }, { sola })
  if (yo === de && datos.caja?.cierre) recordarPrevio(datos.caja)
}
/** Ya llegó la caja con su corte hecho. */
export function recordarPrevio({ id, nombre, abrio, abiertaEn }: CajaEnPantalla) {
  const dia = diaDe(new Date(abiertaEn))
  previo = { cajaId: id, nombre, turno: { abrio: horaEnCorto(abiertaEn), quien: nombreLimpio(abrio ?? '') || 'Alguien', fondo: 0, sinFondo: true, folio: id, ...(dia !== diaDe(new Date()) && { dia }) } }
  ponerLlegado()
}

/** Dónde está una que se abrió en otro aparato: con eso se trae, y si mientras cambió de lugar el servidor dice que no. */
export function abiertaEnOtro(id: string) {
  const { turno, donde } = cajaDe(estado, id)
  const suya = donde === undefined ? undefined : llegado?.cajas.abiertas.find((a) => a.id === turno?.folio)
  return suya && { cajaId: suya.id, aparatoId: suya.aparatoId, donde }
}

/** Pone una debajo de la pantalla: una libre, o la que se quedó de otro día en este aparato. Sólo se ve aquí; no se le pide a nadie. */
export function escogerCaja(id: string) {
  escogida = id
  recienCerrada = null
  ponerLlegado()
}

/** La que se va a abrir, con el lugar con que la conoce el servidor. */
export function cajaPorAbrir() {
  const id = estado.aqui !== null && !cajaDe(estado, estado.aqui).turno ? estado.aqui : ''
  return { id, lugar: lugares.get(id), nombre: nombreDeCaja(id) }
}

/** No se pueden ver (su puesto, su sucursal): lo dice el servidor. */
export const noHayCajas = (porque: string) => poner({ ...estado, sinCajas: porque })
