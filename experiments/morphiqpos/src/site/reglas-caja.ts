import { useSyncExternalStore } from 'react'

import { GASTOS, PROPINAS_PAGADAS, RETIRO } from '~/data/caja'
import * as como from '~/data/cajas'
import type { CajaDelNegocio, CajasDelNegocio, CambioDeCajas, NoSePuede, Reglas, Tiene } from '~/data/cajas'

import { ajustesDelMotor, alCambiarCajas, cajasGuardadas, conCuantoAbre, guardarCajas, reglasDeCaja, seGuardaron } from './cajas'
import { sacadoDelMotor } from './datos/corte-vivo'
import { tomarCajasGuardadas, tomarLaQueQuede } from './datos/memoria'
import { personaActual } from './persona'
import { alCambiarSesion, cajaDe, sacadoSinPin, sesion, usarCaja } from './sesion'

// LAS CAJAS, EN VIVO (P05). Cada acción cambia las cajas del negocio, las guarda en este aparato y contesta si se pudo o por
// qué no. Las cuentas están en data/cajas.ts; aquí se cruzan con los turnos: la que está abierta no se quita, y cambiar el
// monto no toca un turno que ya empezó. Se deshace el último cambio, uno solo. Antes de cambiar algo se vuelve a leer lo
// guardado: si otra ventana cambió otra cosa, se queda.

export { COLORES_DE_CAJA, TOPE_CAJAS, TOPE_COMISION } from '~/data/cajas'
export type { Reglas } from '~/data/cajas'
export { tomarCajasGuardadas }

export type Hecho = Readonly<{ ok: true; id?: string }> | NoSePuede
export type CajaViva = CajaDelNegocio & Readonly<{ turno?: Tiene }>
export type CajasVivas = Readonly<{
  cajas: readonly CajaViva[]
  montoCentavos: number
  reglas: Reglas
  /** Ya no caben más. */
  llenas: boolean
  puedeDeshacer: boolean
  /** `false`: el cambio se ve, pero este aparato no lo pudo guardar. */
  guardado: boolean
  /** Sólo con el motor: el último cambio todavía va en camino. */
  guardando: boolean
}>
/** `sigue`: es el mismo gesto (otra tecla, el deslizador que no se ha soltado). Deshacer regresa a como estaba al empezarlo. */
type Gesto = { sigue?: boolean }

/** Quién la tiene abierta, en el aparato que sea. */
function quienTiene(id: string): Tiene | undefined {
  const { turno } = cajaDe(sesion(), id)
  return turno ? { quien: turno.quien, desde: turno.abrio, ...(turno.dia && { dia: turno.dia }) } : undefined
}

// ─── Leer ───────────────────────────────────────────────────────────────────

/** `mudo`: ese cambio quitó la caja de este aparato (`de`), que se pasó `a` otra. */
let ultimo: { que: string; antes: CajasDelNegocio; luego: CajasDelNegocio; mudo?: { de: string; a: string | null } } | null = null
/** Lo que se puede deshacer: si otra ventana las cambió después, ya no. */
const porDeshacer = () => (ultimo?.luego === cajasGuardadas() ? ultimo : null)

let foto: { de: unknown[]; cajas: CajasVivas } | undefined
export function cajasVivas(): CajasVivas {
  const c = cajasGuardadas()
  const guardando = ajustesDelMotor()?.falta() ?? false
  const de = [c, sesion(), ultimo, seGuardaron(), guardando]
  if (!foto || foto.de.some((x, i) => x !== de[i])) {
    const cajas = c.cajas.map((x): CajaViva => {
      const turno = quienTiene(x.id)
      return turno ? { ...x, turno } : x
    })
    foto = { de, cajas: { cajas, montoCentavos: c.montoCentavos, reglas: c.reglas, llenas: cajas.length >= como.TOPE_CAJAS, puedeDeshacer: porDeshacer() !== null, guardado: seGuardaron(), guardando } }
  }
  return foto.cajas
}
function suscribir(o: () => void) {
  const [a, b] = [alCambiarCajas(o), alCambiarSesion(o)]
  return () => {
    a()
    b()
  }
}
export const useCajas = () => useSyncExternalStore(suscribir, cajasVivas)

// ─── Cambiar ────────────────────────────────────────────────────────────────

/** `que`: qué se toca. Con `sigue`, lo mismo dos veces es un solo cambio. */
function hacer(que: string, cambia: (c: CajasDelNegocio) => CambioDeCajas, { sigue }: Gesto = {}): Hecho {
  tomarCajasGuardadas()
  const ahora = cajasGuardadas()
  const r = cambia(ahora)
  if (!r.ok) return r
  const hecho: Hecho = { ok: true, ...(r.id !== undefined && { id: r.id }) }
  if (como.mismasCajas(ahora, r.queda)) return hecho
  const previo = porDeshacer()
  const antes = sigue && previo?.que === que ? previo.antes : ahora
  const de = sesion().aqui
  guardarCajas(r.queda)
  tomarLaQueQuede()
  const a = sesion().aqui
  ultimo = como.mismasCajas(antes, r.queda) ? null : { que, antes, luego: r.queda, ...(de !== null && de !== a && { mudo: { de, a } }) }
  return hecho
}

export const ponerMonto = (centavos: number, g?: Gesto) => hacer('monto', (c) => como.conMonto(c, centavos), g)
/** `null`: como todas. */
export const ponerMontoDeCaja = (id: string, centavos: number | null, g?: Gesto) => hacer(`monto ${id}`, (c) => como.conMontoDe(c, id, centavos), g)
/** Al final, con el lugar y el color que siguen. Contesta su `id`. */
export const anadirCaja = () => hacer('añadir', (c) => como.conUnaMas(c, ajustesDelMotor()?.suId(c)))
/** Al terminar de escribir. Repetido o vacío, se queda el que tenía y dice por qué. */
export const nombrarCaja = (id: string, nombre: string) => hacer(`nombre ${id}`, (c) => como.conNombre(c, id, nombre))
/** Mientras se escribe, sin guardar: por qué no sirve, o `null`. */
export const nombreRepetido = (id: string, nombre: string) => como.malNombre(cajasGuardadas(), id, nombre)
export const pintarCaja = (id: string, color: string) => hacer(`color ${id}`, (c) => como.conColor(c, id, color))
/** Una vez, al soltarla. `a`: en qué lugar queda, desde 0. */
export const moverCaja = (id: string, a: number) => hacer(`orden ${id}`, (c) => como.enOtroLugar(c, id, a))
export const ponerRegla = <K extends keyof Reglas>(cual: K, valor: Reglas[K], g?: Gesto) => hacer(`regla ${cual}`, (c) => como.conRegla(c, cual, valor), g)

export const quitarCaja = (id: string) => hacer(`quitar ${id}`, (c) => como.sinCaja(c, id, quienTiene(id)))

/** Regresa el último cambio. No, si con eso se iría una caja que ya se abrió. */
export function deshacerCajas(): Hecho {
  tomarCajasGuardadas()
  const paso = porDeshacer()
  if (!paso) return { ok: false, porque: 'No hay nada que deshacer.' }
  const { antes, luego, mudo } = paso
  const abierta = luego.cajas.find((c) => !antes.cajas.some((x) => x.id === c.id) && quienTiene(c.id))
  if (abierta) {
    const tiene = quienTiene(abierta.id)!
    return { ok: false, porque: como.quienLaTiene(tiene), tiene }
  }
  ultimo = null
  guardarCajas(como.deVuelta(antes, luego))
  // Este aparato vuelve a la suya, si no ha abierto ni escogido otra desde entonces.
  if (mudo && !sesion().turno && sesion().aqui === mudo.a) usarCaja(mudo.de)
  tomarLaQueQuede()
  return { ok: true }
}

export function reintentarGuardarCajas(): Hecho {
  return guardarCajas(cajasGuardadas()) ? { ok: true } : { ok: false, porque: 'Este aparato no dejó guardar las cajas. Libera espacio e inténtalo otra vez.' }
}

// ─── Usar ───────────────────────────────────────────────────────────────────

/** Con cuánto abre una caja: siempre lo fijo. `dejoCentavos`: sólo si su último corte dejó otra cantidad. */
export function comoAbre(id: string): Readonly<{ montoCentavos: number; dejoCentavos?: number }> {
  const montoCentavos = conCuantoAbre(id)
  const { fondoDejado } = cajaDe(sesion(), id)
  const dejoCentavos = fondoDejado === null ? montoCentavos : Math.round(fondoDejado * 100)
  return dejoCentavos === montoCentavos ? { montoCentavos } : { montoCentavos, dejoCentavos }
}

/** Gerencia y la dueña no se piden permiso. */
const esGerencia = () => personaActual()?.rol === 'duena'

/** Lo que la caja saca sola hasta el límite: los retiros y, con «ambos», los gastos. */
export const conLimite = (concepto: string) => concepto === RETIRO || (reglasDeCaja().pagan === 'ambos' && GASTOS.includes(concepto))
/** Lo que la caja de este aparato lleva sacado así en el turno: todo junto cuenta, o varios chicos se brincan el límite. */
export const llevaRetirado: () => number = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? () => sacadoDelMotor() / 100 : () => sacadoSinPin(sesion(), conLimite)

/** Lo que pide sacar dinero del cajón, según para qué es, cuánto y quién lo hace. */
export function pideSalida(concepto: string, centavos: number): 'libre' | 'pin' {
  const { pagan, retiroCentavos } = reglasDeCaja()
  if (esGerencia()) return 'libre'
  // Es dinero del equipo: siempre lo ve gerencia.
  if (concepto === PROPINAS_PAGADAS) return 'pin'
  if (conLimite(concepto)) return Math.abs(centavos) + Math.round(llevaRetirado() * 100) >= retiroCentavos ? 'pin' : 'libre'
  return GASTOS.includes(concepto) && pagan !== 'caja' ? 'pin' : 'libre'
}
/** Lo que pide cancelar un platillo ya enviado. `no`: sólo lo hace gerencia, y no es quien está. */
export const pideCancelar = (): 'libre' | 'pin' | 'no' => (esGerencia() ? 'libre' : reglasDeCaja().cancela === 'pin' ? 'pin' : 'no')

/**
 * En qué sale el corte: en papel al cerrar, y con el botón de guardarlo en PDF. Donde no se puede guardar (`pdf` en `false`),
 * sale en papel aunque se haya elegido PDF: de un corte siempre queda algo.
 */
export function comoSaleElCorte(sePuedeGuardar: boolean): Readonly<{ papel: boolean; pdf: boolean }> {
  const { sale } = reglasDeCaja()
  const pdf = sePuedeGuardar && sale !== 'papel'
  return { papel: sale !== 'pdf' || !pdf, pdf }
}

/** Lo que cobra el banco por lo que pasó por la terminal, y lo que llega. `null`: sin comisión no hay nada que decir. */
export function comisionDe(centavos: number): Readonly<{ cobraCentavos: number; llegaCentavos: number }> | null {
  const { comision } = reglasDeCaja()
  if (!comision) return null
  const cobraCentavos = Math.round((centavos * comision) / 100_00)
  return { cobraCentavos, llegaCentavos: centavos - cobraCentavos }
}
