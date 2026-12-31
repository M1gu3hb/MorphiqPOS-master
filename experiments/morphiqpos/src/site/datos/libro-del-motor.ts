import type { LibroDeReservas, ReservaDelLibro } from '@morphiqpos/contracts'

import { enHora, minutoDeLaNoche } from '~/data/horas'
import type { Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import type { DelLibro, Dia } from '~/reservar/datos/tipos'
import { avisar, cerrarAviso } from '~/ui/aviso'

import { laMesa } from '../nombres'
import { personaActual } from '../persona'
import { comando } from './comandos/comando'
import { estado, nombreDeMesa } from './estado'
import { NoSePudo } from './gesto'
import { elLibro, traerLibro } from './libro-vivo'
import { idDeMesa, traerMesas } from './mesas-vivas'
import type { Accion } from './motor'

// LO QUE EL RESTAURANTE HACE CON UNA RESERVA EN LÍNEA, EN EL MOTOR. Qué mesa la espera y quién ya se sentó lo decide el servidor; aquí se
// manda y se vuelve a traer. Con lo que ya llegó se apagan las mesas que a esa hora no se pueden: si mientras cambió, él dice que no.

export const numeroDeMesa = (mesaId: string): number | null => estado.mesas.find((m) => idDeMesa(m.n) === mesaId)?.n ?? null

// ─── Lo que se ve ───────────────────────────────────────────────────────────

export type LoQueSeVe = Readonly<{
  hoy: Dia
  min: number
  tolerancia: number
  contestar: readonly DelLibro[]
  revisar: readonly DelLibro[]
  del: (dia: Dia) => readonly DelLibro[]
  cuenta: (dias: readonly Dia[]) => readonly Readonly<{ dia: Dia; reservas: number; personas: number }>[]
  bloqueados: () => readonly Readonly<{ bloqueo: string; quien: string }>[]
  /** Ese día todavía no llega, o no se pudo traer. */
  falta: (dia: Dia) => 'buscando' | 'no' | null
}>

/** Nulo: todavía no llega, o está apagada y no quedó nadie por atender. */
export function verElLibro(): LoQueSeVe | null {
  const { hoy: libro, dias, cuentas, bloqueados, noLlego } = elLibro()
  if (!libro || (libro.estado === 'apagada' && !libro.reservas.length && !libro.porContestar.length)) return null
  const { hoy, min, tolerancia, porContestar, porRevisar, reservas } = libro
  const deAlla = (una: readonly ReservaDelLibro[]) => una as readonly DelLibro[]
  return {
    hoy,
    min,
    tolerancia,
    contestar: deAlla(porContestar),
    revisar: deAlla(porRevisar),
    del: (dia) => deAlla(dia === hoy ? reservas : (dias.get(dia) ?? [])),
    cuenta: (cuales) => cuales.map((dia) => cuentas.get(dia) ?? { dia, reservas: 0, personas: 0 }),
    bloqueados: () => bloqueados,
    falta: (dia) => (dia === hoy || dias.has(dia) ? null : noLlego === dia ? 'no' : 'buscando'),
  }
}

// ─── Qué mesas no se pueden a esa hora ──────────────────────────────────────

const LA_ESPERAN: ReadonlySet<ReservaDelLibro['estado']> = new Set(['por-contestar', 'por-pagar', 'confirmada'] as const)
const duraPara = ({ dura }: LibroDeReservas, personas: number) => (personas >= dura.grandeDesde ? dura.grande : dura.chica)
type Rato = Readonly<{ desde: number; hasta: number }>
const seEnciman = (r: ReservaDelLibro, { desde, hasta }: Rato) => r.min < hasta && desde < r.min + r.dura

/** La hora de la que ya espera cada mesa en ese rato. */
export function estorbosDelMotor(hora: string | number, personas: number, menos?: string): (n: number) => string | null {
  const libro = elLibro().hoy
  if (!libro) return () => null
  const desde = minutoDeLaNoche(hora)
  const rato = { desde, hasta: desde + duraPara(libro, personas) }
  const suyas = libro.reservas.filter((r) => r.id !== menos && r.mesa && LA_ESPERAN.has(r.estado) && seEnciman(r, rato))
  return (n) => {
    const mesaId = idDeMesa(n)
    const r = suyas.find((una) => una.mesa!.id === mesaId)
    return r ? enHora(r.min) : null
  }
}
/** Qué minuto del día es ahora, para el servidor. */
export const minutoDeAhora = () => elLibro().hoy?.min ?? 0

const buscar = (id: string) => {
  const { hoy, dias } = elLibro()
  return [...(hoy?.reservas ?? []), ...(hoy?.porContestar ?? []), ...(hoy?.porRevisar ?? []), ...[...dias.values()].flat()].find((r) => r.id === id)
}
/** ¿Se le puede dar esa mesa a la hora de su reserva? De otro día se sabe de las reservas; de hoy, además, de lo que pasa en la mesa. */
export function seLePuedeDar(id: string): (n: number) => boolean {
  const { hoy: libro, dias } = elLibro()
  const r = buscar(id)
  if (!libro || !r) return () => false
  const rato = { desde: r.min, hasta: r.min + r.dura }
  const deEseDia = r.dia === libro.hoy ? libro.reservas : (dias.get(r.dia) ?? [])
  const tomadas = new Set(deEseDia.filter((una) => una.id !== id && una.mesa && LA_ESPERAN.has(una.estado) && seEnciman(una, rato)).map((una) => una.mesa!.id))
  const libre = (m: Mesa) => {
    if (r.dia !== libro.hoy) return true
    if (m.estado === 'fuera') return false
    const dura = duraPara(libro, Math.max(m.sillas, m.comensales))
    if (m.reserva && !m.reserva.enLinea) {
      const desde = minutoDeLaNoche(m.reserva.hora)
      return !seEnciman(r, { desde, hasta: desde + dura })
    }
    return m.comensales === 0 || Math.max(libro.min - m.minutos + dura, libro.min + 60) <= r.min
  }
  return (n) => {
    const m = estado.mesas.find((x) => x.n === n)
    const mesaId = idDeMesa(n)
    return !!m && !!mesaId && !tomadas.has(mesaId) && libre(m)
  }
}

// ─── Lo que se hace ─────────────────────────────────────────────────────────

const luego = () => Promise.all([traerMesas(), traerLibro({ yaMismo: true })])
/** Lo que se le hace a una, sin nada más que decir. Ni `si` ni `no` llevan de quién es: se quedan en el aparato si no se sabe si pasó. */
const conUna = (accion: string, ruta: Accion, nombre: string, si: string, no: string) => comando(accion, { ruta, nombre, arma: (id: string) => ({ sobre: id, cuerpo: { id }, si, no }), luego })

const aceptar = /* @__PURE__ */ conUna('aceptarEnLinea', 'reservas-aceptar', 'reservas.aceptar', 'La reserva quedó aceptada', 'La reserva no se aceptó')
const rechazar = /* @__PURE__ */ conUna('rechazarEnLinea', 'reservas-rechazar', 'reservas.rechazar', 'La reserva quedó rechazada', 'La reserva no se rechazó')
const cancelar = /* @__PURE__ */ conUna('cancelarEnLinea', 'reservas-cancelar', 'reservas.cancelar', 'La reserva quedó cancelada', 'La reserva no se canceló')
const noLlego = /* @__PURE__ */ conUna('noLlegoEnLinea', 'reservas-no-llego', 'reservas.no_llego', 'Quedó anotado que no llegó', 'No se anotó que no llegó')
const siLlego = /* @__PURE__ */ conUna('siLlegoEnLinea', 'reservas-si-llego', 'reservas.si_llego', 'La reserva se espera otra vez', 'La reserva no volvió a esperarse')
const levantar = /* @__PURE__ */ conUna('levantarEnLinea', 'reservas-levantar', 'reservas.levantar', 'La reserva se espera otra vez', 'La reserva no volvió a esperarse')
const bloquear = /* @__PURE__ */ conUna('bloquearEnLinea', 'reservas-bloquear', 'reservas.bloquear', 'Ese teléfono ya no puede reservar', 'Ese teléfono todavía puede reservar')
const desbloquear = /* @__PURE__ */ comando('desbloquearEnLinea', {
  ruta: 'reservas-desbloquear',
  nombre: 'reservas.desbloquear',
  arma: (bloqueo: string) => ({ sobre: bloqueo, cuerpo: { bloqueo }, si: 'Ese teléfono ya puede reservar', no: 'Ese teléfono sigue sin poder reservar' }),
  luego,
})

function mesaCon(n: number, no: string) {
  const mesaId = idDeMesa(n)
  if (!mesaId) throw new NoSePudo(no, `${nombreDeMesa(n)} cambió mientras tanto. Revisa cómo está.`, 'YA_NO_ESTA')
  return mesaId
}
const ponerMesa = /* @__PURE__ */ comando('mesaEnLinea', {
  ruta: 'reservas-poner-mesa',
  nombre: 'reservas.poner_mesa',
  arma: (id: string, n: number) => {
    const no = `La reserva no pasó a ${laMesa(n)}`
    return { sobre: id, cuerpo: { id, mesaId: mesaCon(n, no) }, si: `La reserva pasó a ${laMesa(n)}`, no }
  },
  luego,
})
const sentar = /* @__PURE__ */ comando('sentarEnLinea', {
  ruta: 'reservas-sentar',
  nombre: 'reservas.sentar',
  /** `yaEstan`: son los que ya tienen esa mesa abierta. */
  arma: (id: string, n: number, yaEstan: boolean) => {
    const no = yaEstan ? `La reserva no quedó en ${laMesa(n)}` : `${nombreDeMesa(n)} no se abrió`
    return { sobre: id, cuerpo: { id, mesaId: mesaCon(n, no), ...(yaEstan && { ya: true }) }, si: yaEstan ? `La reserva quedó en ${laMesa(n)}` : `${nombreDeMesa(n)} se abrió`, no }
  },
  luego,
})
/** Todas las de aquí, para saber si a una reserva se le está haciendo algo. */
export const ACCIONES_EN_LINEA = ['aceptarEnLinea', 'rechazarEnLinea', 'cancelarEnLinea', 'noLlegoEnLinea', 'siLlegoEnLinea', 'levantarEnLinea', 'bloquearEnLinea', 'mesaEnLinea', 'sentarEnLinea'] as const

/** Con su sonido, cuando ya pasó. Si no se pudo lo dice datos/vigia.ts; si mientras entró otra persona, no se le enseña. */
async function hecho(va: Promise<void>, suena: Parameters<typeof momento>[0]): Promise<boolean> {
  const de = personaActual()
  await va
  if (personaActual() !== de) return false
  momento(suena)
  return true
}
export const aceptaEnElMotor = (id: string) => hecho(aceptar(id), 'reserva')
export const rechazaEnElMotor = (id: string) => hecho(rechazar(id), 'cancelado')
export const cancelaEnElMotor = (id: string) => hecho(cancelar(id), 'cancelado')
export const noLlegoEnElMotor = (id: string) => hecho(noLlego(id), 'opcion')
export const siLlegoEnElMotor = (id: string) => hecho(siLlego(id), 'deshacer')
export const bloqueaEnElMotor = (id: string) => hecho(bloquear(id), 'opcion')
export const desbloqueaEnElMotor = (bloqueo: string) => hecho(desbloquear(bloqueo), 'deshacer')
export const poneMesaEnElMotor = (id: string, n: number) => hecho(ponerMesa(id, n), 'mudanza')
/** Lo mismo, desde el mapa: ahí lo dice y lo suena el mapa. */
export const mueveEnElMotor = (id: string, n: number): Promise<void> => ponerMesa(id, n)
export const sientaEnElMapa = (id: string, n: number): Promise<void> => sentar(id, n, false)

/** El último «Ana, en la mesa 4»: si no eran ellos, se quita. */
let dijo: number | null = null
export async function sientaEnElMotor(r: DelLibro, n: number, yaEstan: boolean): Promise<boolean> {
  if (!(await hecho(sentar(r.id, n, yaEstan), 'abrirMesa'))) return false
  dijo = avisar({ titulo: `${r.nombre}, en ${laMesa(n)}`, accion: { texto: 'Deshacer', alHacer: () => void noEranEnElMotor(r.id) } })
  return true
}
/** No eran ellos: vuelve a esperarse en su mesa. */
export async function noEranEnElMotor(id: string): Promise<boolean> {
  if (!(await hecho(levantar(id), 'deshacer'))) return false
  if (dijo !== null) cerrarAviso(dijo)
  dijo = null
  return true
}
