import { useMemo, useSyncExternalStore } from 'react'

import { grupoDe } from '~/data/grupos'
import { CAE_MINUTOS } from '~/data/horas'
import { enServicio } from '~/data/restaurante'
import { subyacente, type Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import { entornoDeMuestra } from '~/reservar/datos'
import { abreLibro, mueveDinero, type Accion, type Libro } from '~/reservar/datos/aparato'
import { cobradorDeEjemplo, conoceLosDeEjemplo } from '~/reservar/datos/cobrador'
import { CAMBIO_DE_DIA, enHora } from '~/reservar/datos/fechas'
import * as S from '~/reservar/datos/libro'
import { reintentaDinero, type ConDinero } from '~/reservar/datos/pagos'
import { CLAVE_DEL_PISO, mapaDe } from '~/reservar/datos/plano'
import { siembra } from '~/reservar/datos/siembra'
import type { DelLibro, Dia, No } from '~/reservar/datos/tipos'
import { avisar, cerrarAviso } from '~/ui/aviso'

import { alCambiarSesion, poner } from './datos/estado'
import { useGesto } from './datos/gesto'
import { ACCIONES_EN_LINEA, aceptaEnElMotor, bloqueaEnElMotor, cancelaEnElMotor, desbloqueaEnElMotor, estorbosDelMotor, minutoDeAhora, noEranEnElMotor, noLlegoEnElMotor, numeroDeMesa, poneMesaEnElMotor, rechazaEnElMotor, seLePuedeDar, sientaEnElMotor, siLlegoEnElMotor, verElLibro } from './datos/libro-del-motor'
import { elLibro, oyeElLibro } from './datos/libro-vivo'
import { dejaAnticipo, quitarAnticipo, yaEntro } from './anticipo-en-la-cuenta'
import { laMesa } from './nombres'
import { reservasEnLinea } from './reservas-en-linea'
import { abrirMesa, hayDinero, liberarMesa, moverReserva, reservarMesa, restaurarMesa, sesion } from './sesion'

// LAS RESERVAS QUE ENTRAN EN LÍNEA, EN EL PUNTO DE VENTA. El libro lo escriben la página y esta pantalla; el mapa de mesas sigue siendo
// el de siempre. Lo que está por llegar cae solo en su mesa, y lo que se hace en la mesa (sentar, mover, liberar) se anota en el libro.
// Con el motor el libro es el del servidor (datos/libro-vivo.ts) y cada cosa que se hace es un comando suyo (datos/libro-del-motor.ts).

let libro: Libro | null = null
let version = 0
const oyen = new Set<() => void>()
/** Las que alguien soltó en el mapa: siguen en el libro y ya no vuelven a caer solas. */
const sueltas = new Set<string>()
let enElMapa: ReadonlyMap<string, number> = new Map()

const numeroDe = (mesa: string) => mapaDe(localStorage).mesas.find((m) => m.id === mesa)?.n
const idDe = (n: number) => mapaDe(localStorage).mesas.find((m) => m.n === n)?.id
const vistas = (mesas: readonly Mesa[]) => new Map(mesas.flatMap((m) => (m.estado === 'reservada' && m.reserva?.enLinea ? [[m.reserva.enLinea, m.n] as const] : [])))
const deHoy = (l: Libro) => l.lee(S.libro, { dia: l.ctx().pared.dia, completo: true })
const mesaN = (n: number | null) => sesion().mesas.find((m) => m.n === n)
/** La mesa que lleva la cuenta: de unas unidas, una sola. */
const laCuentaDe = (n: number) => grupoDe(sesion().mesas, n)[0]
const pesos = (c: number) => `$${(c / 100).toLocaleString('es-MX')}`

/** Una acción del libro, con el dinero que haya que mover. */
type Hecho = Readonly<{ ok: true } & ConDinero> | No
async function haz<D>(f: Accion<D, Hecho>, d: D): Promise<Hecho> {
  const l = abre()
  const r = await l.haz(f, d)
  if (r.ok) await mueveDinero(l, cobradorDeEjemplo(entornoDeMuestra(), '/morphiqpos/reservas'), r)
  return r
}

/** Lo que se hizo en las mesas, al libro. */
async function anota(antes: ReadonlyMap<string, number>, ahora: ReadonlyMap<string, number>) {
  const l = abre()
  for (const [id, n] of ahora) {
    const r = deHoy(l).find((x) => x.id === id)
    if (antes.has(id)) {
      if (antes.get(id) === n) continue
      // La movieron de mesa. Si esa hora ya es de otra reserva, regresa a la suya.
      const a = idDe(n)
      if (a && !(await haz(S.poneMesa, { id, mesa: a })).ok && moverReserva(n, antes.get(id)!)) {
        momento('error')
        avisar({ titulo: 'Esa mesa ya tiene otra reserva a esa hora', tono: 'mal' })
      }
    } else {
      sueltas.delete(id)
      // Deshicieron el sentarla. Con su anticipo ya en una cuenta no: ésa es la suya. Si se sentaron en otra, ésta sólo falta soltarla.
      if (r?.estado === 'sentada' && mesaDelLibro(r) === n && !yaEntro(r.folio)) await haz(S.levanta, { id })
    }
  }
  for (const [id, n] of antes) {
    if (ahora.has(id)) continue
    const m = mesaN(n)
    const r = deHoy(l).find((x) => x.id === id)
    // Hay gente y la mesa la sigue esperando: se sentaron otros, o nadie ha dicho que son ellos.
    if (!m || r?.estado !== 'confirmada' || m.reserva?.enLinea === id) continue
    if (enServicio(subyacente(m))) await sentada(r, n)
    else if (m.estado === 'libre') sueltas.add(id)
  }
}
/** El último «ya dejó $600»: si no eran ellos, se quita. */
let dijo: number | null = null
/** Ya están en la mesa `n`: se anota en el libro y su anticipo entra a esa cuenta. Entra una sola vez, aunque se toque dos. */
async function sentada({ id }: DelLibro, n: number, deshacer?: (r: DelLibro) => void): Promise<boolean> {
  const l = abre()
  const r = deHoy(l).find((x) => x.id === id)
  const cuenta = laCuentaDe(n)
  if (!r || hayDinero(sesion(), cuenta) || !(await haz(S.sienta, { id, mesa: idDe(n), ya: true })).ok) return false
  const quedo = r.pagado > 0 && dejaAnticipo(cuenta, { monto: r.pagado, folio: r.folio, cliente: r.nombre })
  if (r.pagado || deshacer)
    dijo = avisar({
      titulo: r.pagado ? `${r.nombre} ya dejó ${pesos(r.pagado)}` : `${r.nombre}, en ${laMesa(n)}`,
      detalle: !r.pagado ? undefined : quedo ? 'Está en su cuenta como anticipo' : 'Descuéntalo al cobrar',
      ...(deshacer && { accion: { texto: 'Deshacer', alHacer: () => deshacer(r) } }),
    })
  return true
}

/** Lo que dice el libro, a las mesas. */
function cae(l: Libro) {
  const hoy = deHoy(l)
  const { min } = l.ctx().pared
  for (const [id, n] of vistas(sesion().mesas)) {
    const r = hoy.find((x) => x.id === id)
    if (r?.estado !== 'confirmada' || !r.mesa || numeroDe(r.mesa.id) !== n) liberarMesa(n)
  }
  // Donde ya hay gente: cuando se vayan, esa mesa ya no la espera.
  const yaNo = ({ n, estado, reserva }: Mesa) => {
    if (!reserva?.enLinea || estado === 'reservada') return false
    const r = hoy.find((x) => x.id === reserva.enLinea)
    return r?.estado !== 'confirmada' || !r.mesa || numeroDe(r.mesa.id) !== n
  }
  const { mesas } = sesion()
  // Si llaman desde su código y nadie la ha abierto, debajo queda libre: apartada para nadie no se podría abrir ni soltar.
  if (mesas.some(yaNo)) poner({ ...sesion(), mesas: mesas.map((m) => (yaNo(m) ? { ...m, reserva: undefined, ...(m.antes === 'reservada' && { antes: 'libre' as const }) } : m)) })
  const ya = vistas(sesion().mesas)
  for (const r of hoy) {
    const n = r.mesa && r.estado === 'confirmada' && !ya.has(r.id) && !sueltas.has(r.id) && r.min - min <= CAE_MINUTOS && numeroDe(r.mesa.id)
    if (n) reservarMesa(n, { hora: enHora(r.min), nombre: r.nombre, personas: r.personas, enLinea: r.id })
  }
}

/**
 * Lo que se queda de quien no llegó sale una sola vez, en el primer corte que se cierre. Cuál fue lo dice la caja al cerrar
 * (`cerrarTurno`); aquí se anota en el libro, y desde entonces ni otra caja ni otra ventana lo vuelven a sacar.
 */
async function apuntaLoQueSeQueda(l: Libro) {
  const salieron = (sesion().seQuedan ?? []).filter((x) => x.turno !== undefined)
  for (const { folio, turno } of salieron) if (l.lee(S.seQuedan, null).some((x) => x.folio === folio)) await l.haz(S.salioEnCorte, { folios: [folio], corte: turno! })
  const s = sesion()
  const antes = s.seQuedan ?? []
  const ya = antes.filter((x) => x.turno !== undefined)
  const quedan = [...ya, ...l.lee(S.seQuedan, null).filter((x) => !ya.some((y) => y.folio === x.folio))]
  if (JSON.stringify(quedan) !== JSON.stringify(antes)) poner({ ...s, seQuedan: quedan })
}

let corre = false
let otra = false
/** Se ponen de acuerdo, de uno en uno: primero lo que hizo una persona en las mesas y luego lo que dice el libro. */
async function acuerda() {
  if (corre) return void (otra = true)
  corre = true
  try {
    do {
      otra = false
      const l = abre()
      const ahora = vistas(sesion().mesas)
      const antes = enElMapa
      enElMapa = ahora
      await anota(antes, ahora)
      cae(l)
      await apuntaLoQueSeQueda(l)
      enElMapa = vistas(sesion().mesas)
      cuentaElPiso(l)
    } while (otra)
  } finally {
    corre = false
  }
  version++
  oyen.forEach((f) => f())
}
/** Lo que ocupan las mesas ahora, para que la página no ofrezca una con gente. */
function cuentaElPiso(l: Libro) {
  const mesas = sesion().mesas.map(({ n, estado, minutos, comensales, reserva }) => ({ n, estado, minutos, comensales, ...(reserva && { reserva: { hora: reserva.hora, personas: reserva.personas, ...(reserva.enLinea && { enLinea: reserva.enLinea }) } }) }))
  const nuevo = JSON.stringify({ dia: l.ctx().pared.dia, mesas })
  try {
    if (localStorage.getItem(CLAVE_DEL_PISO) !== nuevo) localStorage.setItem(CLAVE_DEL_PISO, nuevo)
  } catch {
    // Sin dónde guardar, la página usa el salón de ejemplo.
  }
}
function abre(): Libro {
  return (libro ??= abreLibro({ entorno: entornoDeMuestra(), siembra }))
}
let arrancado: Promise<unknown> | null = null
/** Empieza a cuidar el libro. Una vez por visita, y sólo si el negocio ya publicó su página. */
export function cuidaElLibro(): Promise<unknown> {
  // Con el motor llega solo, con las mesas.
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return Promise.resolve()
  return (arrancado ??= (async () => {
    const l = abre()
    // La gente de ejemplo se guarda la primera vez: si no, cada lectura inventaría otra.
    await l.haz((b) => ({ base: { ...b }, sale: null }), null)
    conoceLosDeEjemplo(entornoDeMuestra(), l.lee((b) => b.pagos, null))
    await l.haz(S.limpiaViejos, null)
    l.alCambiar(() => void acuerda())
    alCambiarSesion(() => void acuerda())
    await acuerda()
  })())
}

/** `falta`: con el motor, ese día todavía no llega o no se pudo traer. */
export type EnElLibro = Readonly<{ hoy: Dia; min: number; tolerancia: number; contestar: readonly DelLibro[]; revisar: readonly DelLibro[]; del: (dia: Dia) => readonly DelLibro[]; cuenta: (dias: readonly Dia[]) => ReturnType<typeof S.cuentaDias>; bloqueados: () => readonly Pick<S.Bloqueado, 'bloqueo' | 'quien'>[]; falta?: (dia: Dia) => 'buscando' | 'no' | null }>
/** Si alguien tiene lugar y todavía no llega. Sin confirmar también: su mesa ya se le guarda. */
export const hayPorLlegar = (delDia: readonly Pick<DelLibro, 'estado'>[]) => delDia.some(({ estado }) => estado === 'confirmada' || estado === 'por-contestar' || estado === 'por-pagar')
const suscribe = (f: () => void) => {
  oyen.add(f)
  return () => void oyen.delete(f)
}
const useDelMotor = (_completo: boolean): EnElLibro | null => {
  const v = useSyncExternalStore(oyeElLibro, elLibro, elLibro)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `v` es lo que se lee adentro
  return useMemo(verElLibro, [v])
}
function useDeMuestra(completo: boolean): EnElLibro | null {
  const v = useSyncExternalStore(suscribe, () => version)
  return useMemo(() => {
    if (!v || reservasEnLinea().publicacion.estado === 'apagada') return null
    const l = abre()
    const { pared, ajustes } = l.ctx()
    return { hoy: pared.dia, min: pared.min, tolerancia: ajustes.tolerancia, contestar: l.lee(S.porContestar, { completo }), revisar: l.lee(S.porRevisar, { completo }), del: (dia) => l.lee(S.libro, { dia, completo }), cuenta: (dias) => l.lee(S.cuentaDias, { dias }), bloqueados: () => l.lee((b) => S.bloqueados(b), null) }
  }, [v, completo])
}
/** El libro, como se le enseña a esta persona. `null`: todavía no se publica la página. */
export const useLibroEnLinea = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useDelMotor : useDeMuestra
const useCualquiera = (id: string | undefined) => ACCIONES_EN_LINEA.map((a) => useGesto(a, id ?? '')?.fase === 'enviando').includes(true)
/** ¿Se le está haciendo algo a esa reserva? En la demostración todo pasa al instante. */
export const useEnCamino: (id: string | undefined) => boolean = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useCualquiera : () => false

/** La hora de la reserva en línea que ya tiene cada mesa en ese rato, para no apartarla dos veces. Con la página apagada no hay ninguna. */
export function estorbosEnLinea(hora: number | string, personas: number, menos?: string): (n: number) => string | null {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return estorbosDelMotor(hora, personas, menos)
  if (!arrancado || reservasEnLinea().publicacion.estado === 'apagada') return () => null
  const ids = new Map(mapaDe(localStorage).mesas.map((m) => [m.n, m.id]))
  const [h, m = 0] = typeof hora === 'string' ? hora.split(':').map(Number) : [0, hora]
  const min = h * 60 + m
  const desde = min < CAMBIO_DE_DIA ? min + 1440 : min
  return abre().lee((b, c) => (n: number) => {
    const mesa = ids.get(n)
    const r = mesa && S.yaTiene(b, c, { mesa, min: desde, personas, menos })
    return r ? enHora(r.min) : null
  }, null)
}
/** Esas mesas, si los sentaran ahora mismo. */
export const estorbosAhora = (r: DelLibro) => estorbosEnLinea(typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? minutoDeAhora() : abre().ctx().pared.min, r.personas, r.id)
/** ¿Se le puede dar esa mesa a la hora de su reserva? */
export function sePuedeDar(id: string): (n: number) => boolean {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return seLePuedeDar(id)
  const ids = new Map(mapaDe(localStorage).mesas.map((m) => [m.n, m.id]))
  return abre().lee((b, c) => (n: number) => ids.has(n) && S.seLePuedeDar(b, c, { id, mesa: ids.get(n)! }), null)
}

/**
 * Qué pasa si los sientan en esa mesa: está `lista` y se abre, o tiene gente y se dice que son ellos. `null`: ahí no se puede, porque
 * la guardan para otros, le falta limpiarse, ya se está cobrando, o a esa cuenta ya no le cabe su anticipo.
 */
export function comoEsta(m: Mesa, r: Pick<DelLibro, 'id' | 'pagado'>): 'lista' | 'con-gente' | null {
  const suya = subyacente(m)
  const laEspera = suya === 'reservada' && m.reserva?.enLinea === r.id
  if (m.estado === 'libre' || laEspera) return 'lista'
  // Piden por el código en una mesa sin abrir: alguien ya está ahí.
  if (sinAbrir(m)) return 'con-gente'
  // Unidas: hay gente en las dos, y manda la que lleva la cuenta.
  const n = laCuentaDe(m.n)
  const cuenta = n === m.n ? m : mesaN(n)
  if (!cuenta || !enServicio(subyacente(cuenta)) || cuenta.cobrado !== undefined || m.cobrado !== undefined || hayDinero(sesion(), n)) return null
  return r.pagado > 0 && sesion().anticipos?.[n] ? null : 'con-gente'
}
const sinAbrir = (m: Mesa) => m.estado === 'llamando' && m.antes === 'libre' && m.unidaCon === undefined

/** Sentarla desde el libro. `donde`: la mesa que se escogió, en vez de la suya; si ahí ya hay gente, son ellos. */
export async function sientaReserva(r: DelLibro, donde?: number): Promise<boolean> {
  const suya = mesaDelLibro(r)
  const n = donde ?? suya
  const m = mesaN(n)
  const como = m && comoEsta(m, r)
  const ajena = n !== null && n !== suya && como === 'lista' ? estorbosAhora(r)(n) : null
  if (!m || !como || ajena || (donde === undefined && como !== 'lista')) {
    momento('error')
    avisar({ titulo: ajena ? `Esa mesa ya la reservaron para las ${ajena}` : m ? 'Esa mesa está ocupada' : 'Todavía no tiene mesa', tono: 'alerta' })
    return false
  }
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return sientaEnElMotor(r, m.n, como === 'con-gente' && !sinAbrir(m))
  // Lo que se hace aquí ya se anota aquí: el mapa no lo cuenta otra vez.
  enElMapa = new Map([...enElMapa].filter(([id]) => id !== r.id))
  const abrio = como === 'lista' || sinAbrir(m)
  if (abrio) abrirMesa(m.n, Math.min(r.personas, m.sillas), m.mesero)
  momento('abrirMesa')
  return sentada(r, m.n, (r) => void noEranEllos(r, abrio ? m : undefined))
}
const cuentaDel = (folio: string) => Object.entries(sesion().anticipos ?? {}).find(([, a]) => a.folio === folio)?.[0]
/** ¿Todavía se puede decir que no eran ellos? Con su anticipo ya usado, o su cuenta cobrándose, no. */
export function puedeVolver(r: DelLibro): boolean {
  // Si su cuenta ya se cobró, el servidor dice que no.
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return true
  const n = cuentaDel(r.folio)
  return n === undefined ? !yaEntro(r.folio) : !hayDinero(sesion(), Number(n))
}
/** No eran ellos: vuelve a esperarse en la mesa que tenía, con su anticipo. `antes`: cómo estaba la mesa, si se abrió para ellos. */
export async function noEranEllos(r: DelLibro, antes?: Mesa): Promise<boolean> {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return noEranEnElMotor(r.id)
  const n = cuentaDel(r.folio)
  const quito = n === undefined ? !yaEntro(r.folio) : quitarAnticipo(Number(n), r.folio)
  if (!quito || (antes && !restaurarMesa(antes, 'sentada'))) {
    if (quito && n !== undefined) dejaAnticipo(Number(n), { monto: r.pagado, folio: r.folio, cliente: r.nombre })
    momento('error')
    avisar({ titulo: 'Ya no se puede deshacer', detalle: 'Su cuenta ya cambió', tono: 'alerta' })
    return false
  }
  momento('deshacer')
  if (dijo !== null) cerrarAviso(dijo)
  dijo = null
  await haz(S.levanta, { id: r.id })
  return true
}

const DICE: Partial<Record<No['porque'], string>> = { 'muy-pronto': 'Todavía está a tiempo de llegar', ocupada: 'Esa mesa ya está ocupada a esa hora', 'no-cabe': 'Ahí no caben' }
/** Con su sonido, y con el porqué si no se pudo. */
async function conAviso<D>(f: Accion<D, Hecho>, d: D, bien: Parameters<typeof momento>[0]) {
  const r = await haz(f, d)
  momento(r.ok ? bien : 'error')
  if (!r.ok) avisar({ titulo: DICE[r.porque] ?? 'Esa reserva ya cambió', tono: 'mal' })
  return r.ok
}
export const aceptaReserva = (id: string) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? aceptaEnElMotor(id) : conAviso(S.acepta, { id }, 'reserva'))
export const rechazaReserva = (id: string) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? rechazaEnElMotor(id) : conAviso(S.rechaza, { id }, 'cancelado'))
export const cancelaReserva = (id: string) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? cancelaEnElMotor(id) : conAviso(S.cancelaCasa, { id }, 'cancelado'))
export const noLlegoReserva = (id: string) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? noLlegoEnElMotor(id) : conAviso(S.noLlego, { id }, 'opcion'))
export const siLlegoReserva = (id: string) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? siLlegoEnElMotor(id) : conAviso(S.siLlego, { id }, 'deshacer'))
export const cobraGarantiaDe = (id: string) => conAviso(S.cobraGarantia, { id }, 'cobro')
/** Le pone una mesa a la que se quedó sin ella. */
export const poneMesaDe = (id: string, n: number) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? poneMesaEnElMotor(id, n) : conAviso(S.poneMesa, { id, mesa: idDe(n) ?? '' }, 'mudanza'))
/** Vuelve a pedir lo que no salió, o devuelve lo que no debía quedarse. Contesta si ya quedó. */
export async function arreglaDinero(id: string): Promise<boolean> {
  const r = await haz(reintentaDinero, { id })
  const quedo = r.ok && !abre().lee(S.porRevisar, {}).some((x) => x.id === id)
  momento(quedo ? 'cobro' : 'error')
  if (!quedo) avisar({ titulo: r.ok ? 'Otra vez no salió' : 'Esa reserva ya cambió', detalle: r.ok ? 'Inténtalo más tarde' : undefined, tono: 'mal' })
  return quedo
}
export const bloqueaReserva = (id: string) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? bloqueaEnElMotor(id) : conAviso(S.bloquea, { id }, 'opcion'))
export const desbloquea = (bloqueo: string) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? desbloqueaEnElMotor(bloqueo) : conAviso(S.desbloquea, { bloqueo }, 'deshacer'))
export const mesaDelLibro = (r: DelLibro) => (!r.mesa ? null : typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? numeroDeMesa(r.mesa.id) : (numeroDe(r.mesa.id) ?? null))
