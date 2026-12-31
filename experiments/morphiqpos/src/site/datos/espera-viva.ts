import type { ListaDeEspera } from '@morphiqpos/contracts'

import { personaActual } from '../persona'
import { estado, poner, type EnEspera } from './estado'
import { olvidarLibro, traerLibro } from './libro-vivo'
import { pedir } from './motor'

// QUIÉN ESPERA MESA, como lo dice el servidor. Se pide al abrir Mesas y con cada vuelta (datos/vigia.ts). Los nombres viven sólo en
// la página abierta: ni se guardan en el aparato ni en la pestaña, y al salir se van. Lo reservado en línea viene en la misma vuelta.

let pedidas = 0
let puestas = 0

export async function traerEspera(sola = false): Promise<void> {
  const de = personaActual()?.id
  const turno = ++pedidas
  const [{ datos }] = await Promise.all([pedir<ListaDeEspera>('lista-de-espera', {}, { sola }), traerLibro({ sola })])
  // Ya es de otra persona, se cerró la sesión, o llegó después de una más nueva.
  if (!de || personaActual()?.id !== de || turno < puestas) return
  puestas = turno
  const desfase = Date.parse(datos.ahora) - Date.now()
  const habia = new Map((estado.espera ?? []).map((e) => [e.id, e]))
  // La hora en que llegó, con el reloj de aquí: se saca una vez, para que no brinque en cada vuelta.
  const espera = datos.grupos.map(({ id, nombre, personas, llego }): EnEspera => ({ id, nombre, personas, llego: habia.get(id)?.llego ?? Date.parse(llego) - desfase }))
  if (JSON.stringify(espera) !== JSON.stringify(estado.espera ?? [])) poner({ ...estado, espera })
}

/** Alguien sale, o entra otra persona. */
export function olvidarEspera() {
  olvidarLibro()
  puestas = pedidas + 1
  if (estado.espera) poner({ ...estado, espera: undefined })
}
