import { useSyncExternalStore } from 'react'

import { cartaViva, platillo, type Linea, type Platillo } from '~/data/menu'
import type { Mesa } from '~/data/salon'
import { useCarta } from '~/site/carta'
import { confirmaEnElMotor, deQuienesDelMotor, pedidoDelMotor, pidieronDelMotor, yaLesAvise } from '~/site/datos/pedido-del-motor'
import { abrirMesa, atender, hayDinero, lineasDe, llamar, ponerFuera, saleAlCobrar, sesion } from '~/site/sesion'

import { claveDeCuenta, leeCuenta } from './datos/almacen'
import { vence } from './datos/reglas'
import type { Estado, PersonaGuardada } from './datos/tipos'
import { cuentaDeMesa, delPortal, horaDelPortal, mandaAlEntrar, porConfirmar, quita, resuelve, unRato } from './entrada'
import { manda } from './pos/comanda'
import { tieneCuenta } from './pos/mesas'
import { oyePropinas } from './pos/propina'

// LO QUE PIDIÓ LA MESA, para que su mesero lo confirme (P27): quién está, qué pidió cada quien y qué ya se acabó. Se lee de
// la comanda, no del teléfono: si el mesero le cambió algo, aquí ya está cambiado.
//
// Con el motor lo dice el servidor (site/datos/pedido-del-motor.ts). Se pregunta por `__MOTOR__` en cada función: así, al construir
// apagado, lo del servidor se queda fuera del archivo.

export type DeQuien = { quien: PersonaGuardada; cantidad: number }
export type Renglon = { linea: Linea; /** Lo igual va en un renglón: puede ser de varios. */ de: readonly DeQuien[]; /** Se acabó mientras lo pedían: no entró. */ falto?: true; /** Con el motor: cómo se llama. La carta de este aparato puede no haber llegado. */ es?: Pick<Platillo, 'nombre' | 'categoria'> }
export type Pedido = {
  /** La mesa que lleva la cuenta: en un grupo puede ser la otra. */
  n: number
  gente: readonly PersonaGuardada[]
  renglones: readonly Renglon[]
  /** Se sentaron solos. */
  sinAbrir: boolean
  /** Los de la mesa que dijeron su alergia, hayan pedido en esta vuelta o no: comparten. */
  alergias: readonly PersonaGuardada[]
  /** Además del pedido, la mesa ya llamaba: mandar no lo apaga. */
  llaman?: 'mesero' | 'tiempo'
}

const estadoDe = (n: number): Estado | null => {
  const c = cuentaDeMesa(n)
  const e = c && leeCuenta({ disco: localStorage }, c.visita)
  // El pedido que nadie confirmó a tiempo ya no está, aunque falte un rato para que se borre de lo guardado.
  return e && vence(e, horaDelPortal())
}
const llevaDe = (n: number) => cuentaDeMesa(n)?.lleva ?? n
const mesaDe = (n: number) => sesion().mesas.find((x) => x.n === n)
/** Lo que mandaron y nadie ha confirmado, con la mesa sin abrir. */
const pedidas = (e: Estado) => e.lineas.filter((l) => e.rondas.some((r) => r.id === l.ronda && r.fase === 'enviando'))

/** ¿Llama porque pidió? Se sabe de la comanda; no hay otra señal. */
export function quierenPedir(m: Mesa): boolean {
  if (m.estado !== 'llamando') return false
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return pidieronDelMotor(m.n)
  if (!tieneCuenta(sesion(), m)) {
    const e = estadoDe(m.n)
    return !!e && pedidas(e).length > 0
  }
  return porConfirmar(m.n).length > 0
}

export function pedidoDe(m: Mesa): Pedido | null {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return m.estado === 'llamando' ? pedidoDelMotor(m) : null
  const e = quierenPedir(m) ? estadoDe(m.n) : null
  if (!e) return null
  const de = (id: string, cantidad: number): readonly DeQuien[] => {
    const quien = e.personas.find((p) => p.id === id)
    return quien ? [{ quien, cantidad }] : []
  }
  const sinAbrir = !tieneCuenta(sesion(), m)
  const suyos = delPortal(m.n)
  const n = llevaDe(m.n)
  const enCarta = (id: string) => cartaViva().some((p) => p.id === id && !p.baja)
  const renglones: readonly Renglon[] = sinAbrir
    ? pedidas(e).map((l) => ({ linea: { id: l.id, platillo: l.platillo, cantidad: l.cantidad, opciones: l.opciones, nota: l.nota, enviada: false }, de: de(l.de, l.cantidad), ...(!enCarta(l.platillo) && { falto: true }) }))
    : [
        ...porConfirmar(m.n).map((linea) => ({ linea, de: suyos.get(linea.id)!.flatMap((x) => de(x.de, x.cantidad)) })),
        ...(cuentaDeMesa(m.n)?.faltaron ?? []).map((f): Renglon => ({ linea: { id: f.linea, platillo: f.platillo, cantidad: f.cantidad, opciones: {}, enviada: false }, de: de(f.de, f.cantidad), falto: true })),
      ]
  // Lo de cada quien va junto, aunque haya pedido en dos veces.
  const orden = (r: Renglon) => (r.de[0] ? e.personas.indexOf(r.de[0].quien) : e.personas.length)
  const enOrden = [...renglones].sort((a, b) => orden(a) - orden(b))
  if (!enOrden.length) return null
  const llaman = e.llama ? 'mesero' : m.llamada?.motivo === 'tiempo' ? 'tiempo' : undefined
  return { n, gente: e.personas.filter((p) => enOrden.some((r) => r.de.some((d) => d.quien === p))), renglones: enOrden, sinAbrir, alergias: e.personas.filter((p) => p.alergia), llaman }
}

/** El pedido al día: con la mesa sin abrir, lo que suman desde el teléfono todavía no pasa por la comanda. */
export function usePedidoDe(m: Mesa): Pedido | null {
  const guardada = () => {
    // Con el motor, lo nuevo llega dentro de la mesa.
    if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return null
    const c = cuentaDeMesa(m.n)
    return c && localStorage.getItem(claveDeCuenta(c.visita))
  }
  useSyncExternalStore(oyePropinas, guardada, guardada)
  // Lo que se acaba con la ficha abierta se ve ahí mismo.
  useCarta()
  return pedidoDe(m)
}

/** Salen esos renglones; los demás se quedan en su orden, para después. La mesa se calma, si no llamaba por otra cosa. */
export function confirma(n: number, ids: readonly string[]): unknown {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return ids.length ? confirmaEnElMotor(n, ids, 0) : yaLesAvise(n)
  const m = mesaDe(n)
  const llaman = m && pedidoDe(m)?.llaman
  const salio = resuelve(n, ids)
  if (!llaman && !porConfirmar(n).length) atender(n)
  return salio
}

/** Se decidió al cobrar. Si la mesa llamaba por eso, se calma. */
function decide(n: number, hace: () => void) {
  const m = mesaDe(n)
  const pedia = m && pedidoDe(m)
  hace()
  if (pedia && !pedia.llaman && !porConfirmar(n).length) atender(n)
}
/** «Mandarlo y cobrar»: sale a cocina, y cocina lo termina aunque la mesa ya haya pagado. Lo que ya no hay no se cobra: se quita. */
export const mandaAlCobrar = (n: number, ids: readonly string[]) =>
  decide(n, () => {
    const seAcabo = (l: Linea) => !!platillo(l.platillo).agotado
    const suyas = lineasDe(sesion(), n).filter((l) => ids.includes(l.id))
    if (!hayDinero(sesion(), n)) quita(n, suyas.filter(seAcabo).map((l) => l.id))
    const salio = manda(n, suyas.filter((l) => !seAcabo(l)).map((l) => l.id))
    if (salio) saleAlCobrar(salio.id)
  })
/** «Quitarlo y cobrar»: nunca salió, y ya no se cobra. */
export const quitaAlCobrar = (n: number, ids: readonly string[]) => decide(n, () => quita(n, ids))

/** Se abre desde el pedido: su reserva sigue en pie (pueden no ser ellos) y, si además llamaban, siguen llamando. */
export function abreLaMesa(n: number, personas: number, mesero: number): unknown {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return abrirMesa(n, Math.max(1, personas), mesero)
  const m = mesaDe(n)
  const llaman = m && pedidoDe(m)?.llaman
  abrirMesa(n, personas, mesero, m?.reserva)
  if (llaman) llamar(n, llaman)
  return undefined
}

/** Se abre para los que pidieron y sale todo (con el motor, `ids`), en un solo toque. `false`: el pedido se venció mientras lo miraban; no se abre nada. */
export function abreYManda(n: number, personas: number, mesero: number, ids: readonly string[]): boolean | Promise<unknown> {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return ids.length ? confirmaEnElMotor(n, ids, personas) : Promise.resolve(abrirMesa(n, Math.max(1, personas), mesero))
  const m = mesaDe(n)
  if (!m || !pedidoDe(m)?.sinAbrir) {
    void unRato()
    return false
  }
  mandaAlEntrar(n)
  abreLaMesa(n, personas, mesero)
  return true
}

/** Sale de servicio, con su motivo. `false`: quieren pedir; primero hay que ir con ellos. */
export function sacaDeServicio(n: number, motivo: string): boolean | Promise<unknown> {
  const m = mesaDe(n)
  if (m && quierenPedir(m)) return false
  // Con el motor es una promesa: quien llama la espera (`despues`, en site/sesion.ts).
  const va: unknown = ponerFuera(n, motivo)
  return va instanceof Promise ? va : true
}

/** De quién es cada renglón de la comanda que todavía no sale, para verlo en Orden. */
export function deQuienes(n: number): ReadonlyMap<string, readonly PersonaGuardada[]> {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return deQuienesDelMotor(n)
  const suyos = delPortal(n)
  if (!suyos.size) return new Map()
  const personas = estadoDe(n)?.personas ?? []
  return new Map([...suyos].map(([id, de]) => [id, personas.filter((p) => de.some((d) => d.de === p.id))]))
}
