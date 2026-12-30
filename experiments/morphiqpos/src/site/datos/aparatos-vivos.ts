import type { AparatoDelNegocio, AparatosDelNegocio, PasoDePrueba } from '@morphiqpos/contracts'
import { useSyncExternalStore } from 'react'

import { enOrden, FALLAS, type Alta, type Aparato, type DeMuestra, type Encontrada, type Falla, type Impresora, type QuePrueba, type SalioPrueba } from '~/data/aparatos'
import { deCorto, nombreLimpio } from '~/data/personal'
import { pedirAutorizacion } from '~/ui/autorizar'

import type { ElNuevo } from '../aparatos'
import { personaActual } from '../persona'
import { comando } from './comandos/comando'
import { pide, porQueNoLlega } from './contesta'
import { conPin, NoSePudo } from './gesto'
import { probeLoMio } from './lo-mio'
import { FalloMotor, pedir } from './motor'
import { idDeCaja } from './traducir'

export { primeraLibre as cajaDeEsteAparato } from './cajas-vivas'

// LOS APARATOS DE LA SUCURSAL, COMO LOS TIENE EL SERVIDOR (P13). Los mismos nombres que la demostración (site/aparatos.ts).
//
// · Cada uno se da de alta solo, al entrar ahí con un PIN, y cuenta lo que tiene conectado (datos/lo-mio.ts). Desde aquí se le pone nombre
//   y caja, se le cierra la sesión, se quita o se le pide una prueba. Su impresora la elige su app.
// · Dos personas cambiando el mismo no se pisan: cada cambio dice sobre cuál versión va.

export const ESTE = 'este'
const NADIE: readonly DeMuestra[] = []
let leidos: AparatosDelNegocio | null = null
let lista = NADIE
let texto = ''
let porque = ''
/** De quién es lo que se tiene: a otra persona no se le enseña. */
let deQuien: string | undefined
let pedidas = 0
let puestas = 0
const oyentes = new Set<() => void>()
const avisa = () => oyentes.forEach((o) => o())
/** Al abrirse la pantalla se piden ya; después, en cada vuelta del vigía. */
function suscribir(o: () => void) {
  oyentes.add(o)
  if (oyentes.size === 1) void traerAparatos().catch(() => undefined)
  return () => void oyentes.delete(o)
}
const esMio = () => deQuien !== undefined && deQuien === personaActual()?.id
const losMios = () => (esMio() ? lista : NADIE)
const suPorque = () => (esMio() ? porque : '')
export const useAparatos = (_caso: string | null) => useSyncExternalStore(suscribir, losMios, losMios)
export const usePorQueFaltan = () => useSyncExternalStore(suscribir, suPorque, suPorque)

const MINUTO = 60_000
/** `hora`: la del servidor. La de aquí puede ir mal. */
const uno = (a: AparatoDelNegocio, hora: number): DeMuestra => ({
  id: a.id,
  nombre: a.nombre,
  tipo: a.tipo ?? 'computadora',
  sistema: a.sistema ?? 'Todavía no dice qué es',
  esEste: a.esEste,
  persona: a.persona && { id: a.persona.id, nombre: deCorto(nombreLimpio(a.persona.nombre)).corto },
  haceMin: a.esEste ? 0 : Math.max(0, Math.floor((hora - Date.parse(a.visto)) / MINUTO)),
  cajaId: (a.caja && idDeCaja(a.caja.lugar, '')) || null,
  cajaAbierta: a.caja?.abierta ?? false,
  impresora: a.conectado?.impresora ?? null,
  cajon: a.conectado?.cajon ?? false,
  sinMandar: a.sinMandar,
})

/** `cuando`: hasta cuándo aguanta sin moverle la pantalla a quien la toca. `sola`: nadie tocó nada (datos/motor.ts). */
export async function traerAparatos(cuando?: () => Promise<void>, sola = false): Promise<void> {
  const de = personaActual()?.id
  if (!de) return
  if (deQuien !== de) [deQuien, leidos, lista, texto, porque] = [de, null, NADIE, '', '']
  const turno = ++pedidas
  // Entró alguien más, o ya se puso una que se pidió después: ésta es de antes.
  const sirve = () => esMio() && deQuien === de && turno >= puestas
  try {
    const { datos, hora } = await pedir<AparatosDelNegocio>('aparatos', {}, { sola })
    await cuando?.()
    if (!sirve()) return
    puestas = turno
    leidos = datos
    const nueva = enOrden(datos.aparatos.map((a) => uno(a, hora)))
    if (JSON.stringify(nueva) === texto) return
    texto = JSON.stringify(nueva)
    lista = nueva
    avisa()
  } catch (e) {
    if (e instanceof FalloMotor && sirve() && !leidos) {
      porque = porQueNoLlega(e)
      avisa()
    }
    throw e
  }
}
/** Si no llegan, los trae la siguiente vuelta del vigía. */
const alDia = () => traerAparatos().catch((e: unknown) => {
  if (!(e instanceof FalloMotor)) throw e
})

// ─── Lo que se le pide al servidor ──────────────────────────────────────────

const DICE = { nombre: ['El nombre del aparato se guardó', 'El nombre del aparato no se guardó'], caja: ['La caja del aparato se guardó', 'La caja del aparato no se guardó'] } as const
const fijar = /* @__PURE__ */ comando('fijarAparato', {
  ruta: 'fijar-aparato',
  nombre: 'aparato.fijar',
  arma: ({ id, version }: AparatoDelNegocio, que: keyof typeof DICE, cambio: object) => ({ sobre: `${id} ${que}`, cuerpo: { aparatoId: id, version, ...cambio }, si: DICE[que][0], no: DICE[que][1] }),
  luego: alDia,
})
const cerrar = /* @__PURE__ */ comando('cerrarSesionDeAparato', {
  ruta: 'cerrar-sesion-de-aparato',
  nombre: 'aparato.cerrar_sesion',
  arma: ({ id, version }: AparatoDelNegocio) => ({ sobre: id, cuerpo: { aparatoId: id, version }, si: 'La sesión de ese aparato se cerró', no: 'La sesión de ese aparato sigue abierta' }),
  luego: alDia,
})
const olvidar = /* @__PURE__ */ comando('olvidarAparato', {
  ruta: 'olvidar-aparato',
  nombre: 'aparato.olvidar',
  arma: ({ id, version }: AparatoDelNegocio) => ({ sobre: id, cuerpo: { aparatoId: id, version }, si: 'El aparato se quitó', no: 'El aparato no se quitó' }),
  // Primero se pliega en la pantalla: la lista nueva la pide `quita`.
  luego: () => undefined,
})
const pedirla = /* @__PURE__ */ comando('pedirPrueba', {
  ruta: 'pide-prueba',
  nombre: 'aparato.probar',
  arma: (id: string, que: string) => ({ sobre: `${id} ${que}`, cuerpo: { aparatoId: id, que }, si: 'La prueba se pidió', no: 'La prueba no se pidió' }),
  luego: () => undefined,
})

// ─── Cambiarlos ─────────────────────────────────────────────────────────────

const elDe = (id: string) => (esMio() ? leidos?.aparatos.find((a) => a.id === id) : undefined)
/** De uno en uno: el segundo cambio va sobre la versión que dejó el primero. */
let ultimo: Promise<unknown> = Promise.resolve()
function enFila(id: string, hacer: (a: AparatoDelNegocio) => Promise<void> | undefined): Promise<boolean> {
  const de = personaActual()?.id
  const esta = ultimo.then(async () => {
    if (personaActual()?.id !== de) throw new NoSePudo('No se cambió', 'Cambió la persona.', '')
    const a = elDe(id)
    if (!a) throw new NoSePudo('No se cambió', 'Ese aparato ya no está dado de alta.', '')
    try {
      await hacer(a)
    } catch (e) {
      await alDia() // Alguien más lo cambió: que se vea cómo quedó.
      throw e
    }
    return true
  })
  ultimo = esta.catch(() => undefined)
  return esta
}
/** La que le toca. Nulo: ninguna, o la que tiene abierta. */
const suLugar = (a: AparatoDelNegocio | undefined) => (a?.caja && !a.caja.abierta ? a.caja.lugar : null)
const ponLugar = (id: string, lugar: number | null) => enFila(id, (a) => (suLugar(a) === lugar ? undefined : fijar(a, 'caja', { lugar })))

export const ponNombre = (id: string, nombre: string) => enFila(id, (a) => (a.nombre === nombre.trim() ? undefined : fijar(a, 'nombre', { nombre: nombre.trim() })))
export function ponCaja(id: string, cajaId: string | null) {
  const lugar = leidos?.cajas.find((c) => idDeCaja(c.lugar, '') === cajaId)?.lugar
  if (cajaId !== null && lugar === undefined) return Promise.reject(new NoSePudo('La caja del aparato no se guardó', 'Esa caja ya se quitó.', ''))
  return ponLugar(id, lugar ?? null)
}
export const cierraSesion = (id: string) => enFila(id, (a) => (a.persona ? cerrar(a) : undefined))
/** Ya se quitó con su PIN (`conSuPin`): falta que deje de verse. */
export const quita = async (_id: string) => {
  await alDia()
  return true
}
export const conSuPin = ({ id }: Aparato) => ({
  de: 'tuyo' as const,
  intenta: (pin: string) =>
    pide(['quitar', id, pin], async () => {
      await enFila(id, (a) => conPin(pin, () => olvidar(a)))
      return { autorizo: personaActual()?.corto ?? '' }
    }),
})
/** El servidor no tiene códigos de alta: quien trae un PIN puede volver a entrar ahí, y sale como nuevo. */
export const diceAlQuitar = (a: Aparato) => `Se cierra su sesión${a.sinMandar > 0 ? ' y se pierde lo que no ha mandado' : ''}. Para usarlo otra vez hay que entrar ahí con un PIN.`

/** Cerrar una sesión y quitarlo no regresan: hay que entrar otra vez ahí. */
export const seDeshace = (que: string) => que === 'nombre' || que === 'caja'
export const cambiosDeAparatos = (): readonly AparatoDelNegocio[] => leidos?.aparatos ?? []
export async function regresaCambios(antes: readonly AparatoDelNegocio[], { que, id }: Readonly<{ que: string; id: string }>) {
  const era = antes.find((a) => a.id === id)
  if (!era) return false
  if (que === 'nombre') return ponNombre(id, era.nombre)
  const lugar = suLugar(elDe(id))
  await ponLugar(id, suLugar(era))
  // Si la caja se le quitó a otro, vuelve con él.
  const suya = lugar === null ? undefined : antes.find((a) => a.id !== id && suLugar(a) === lugar)
  return suya ? ponLugar(suya.id, lugar) : true
}

// ─── Agregar ────────────────────────────────────────────────────────────────

/** Sólo una tableta o un teléfono: la impresora la elige la app de cada uno, y la terminal de tarjetas no pasa por el servidor. */
export const LO_QUE_SE_AGREGA: readonly Alta[] = ['aparato']
export const LLEVA_CODIGO = false
export const laEligeSuApp = (_a: Aparato) => true
export const ponImpresora = (_id: string, _i: (Impresora & { cajon: boolean }) | null) => false
export const agrega = (_a: Aparato) => true
export function busca(_que: Exclude<Alta, 'aparato'>, _caso: string | null, alEncontrar: (hay: readonly Encontrada[], termino: boolean) => void) {
  alEncontrar([], true)
  return () => {}
}
const SE_CONECTA = 1500
/** Ya contestó: lo que tarda el líquido en llegar. */
export function conecta(alTerminar: () => void) {
  const t = window.setTimeout(alTerminar, SE_CONECTA)
  return () => window.clearTimeout(t)
}
/** Cada cuánto se mira si ya contestó (ms). */
const CADA_MIRADA = 1500
const esperar = (ms: number) => new Promise<void>((listo) => window.setTimeout(listo, ms))
/** Uno que no estaba y ya dijo qué es. */
export function esperaAlNuevo(alContestar: (suyo: ElNuevo) => void) {
  let sigue = true
  const ya = new Set(leidos?.aparatos.map((a) => a.id))
  void (async () => {
    while (sigue) {
      await esperar(CADA_MIRADA)
      if (!sigue) return
      await alDia()
      const nuevo = leidos?.aparatos.find((a) => !ya.has(a.id) && a.tipo !== null)
      if (!sigue || !nuevo) continue
      sigue = false
      alContestar({ id: nuevo.id, nombre: nuevo.nombre, tipo: nuevo.tipo!, sistema: nuevo.sistema ?? '' })
    }
  })()
  return () => void (sigue = false)
}

// ─── Probar ─────────────────────────────────────────────────────────────────

/** El aparato dice hasta qué paso llegó, no por qué se quedó ahí. */
const EN_SU_PASO: Readonly<Record<PasoDePrueba, Falla>> = { app: 'sinApp', encuentra: 'apagada', acepta: 'ocupada', sale: 'noSalio' }
/** El encargo vale veinte segundos en el servidor: un poco más, y ya no va a contestar (ms). */
const LO_ESPERA = 24_000

async function alOtro({ id, nombre }: Aparato, que: 'impresora' | 'cajon', sigue: () => boolean): Promise<SalioPrueba | null> {
  const antes = elDe(id)?.conectado?.prueba?.cuando
  if (que === 'cajon') {
    // Ahí hay dinero, y puede no haber nadie enfrente.
    const intenta = (pin: string) =>
      pide(['cajon', id, pin], async () => {
        await conPin(pin, () => pedirla(id, que))
        return { autorizo: '' }
      })
    if (!(await pedirAutorizacion({ que: 'Abrir el cajón', detalle: nombre, siempre: true, intenta }))) return null
  } else await pedirla(id, que)
  const t0 = performance.now()
  while (sigue() && performance.now() - t0 < LO_ESPERA) {
    await esperar(CADA_MIRADA)
    await alDia()
    const a = elDe(id)
    if (!a) return null
    const p = a.conectado?.prueba
    if (!a.pruebaPedida && p?.que === que && p.cuando !== antes) return { que, paso: p.paso, falla: p.bien ? null : EN_SU_PASO[p.paso] }
    if (a.pruebaPedida?.caduco) break
  }
  return { que, paso: 'app', falla: 'noContesta' }
}
export function prueba(a: DeMuestra, que: QuePrueba, _intento: number, alSalir: (s: SalioPrueba | null) => void) {
  let vivo = true
  const sale = (s: SalioPrueba | null) => void (vivo && alSalir(s))
  const mal = (e: unknown) => {
    sale(null)
    throw e // Lo dice datos/vigia.ts.
  }
  if (que === 'cobro') sale(null)
  else if (a.esEste) void probeLoMio(que).then((falla) => sale({ que, paso: falla ? FALLAS[falla].paso : 'sale', falla }), mal)
  else void alOtro(a, que, () => vivo).then(sale, mal)
  return () => void (vivo = false)
}
