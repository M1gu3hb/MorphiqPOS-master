import type { AjustesDeVenta as DelServidor, MotivosDeLaVenta } from '@morphiqpos/contracts'

import { leerVentas, mismaVenta, type AjustesDeVenta, type No } from '~/data/ventas'

import { personaActual } from '../persona'
import { avisarVenta, ponerVentaDelMotor, ventaGuardada } from '../venta-guardada'
import { comando } from './comandos/comando'
import { conPin, esDeGesto, NoSePudo } from './gesto'
import { pedir, SIN_RESPUESTA } from './motor'
import { empezarTarjetas } from './tarjeta-viva'

// VENTAS Y COBRO, COMO LOS TIENE EL SERVIDOR: con qué se paga, la propina que sale puesta, cómo se divide y hasta cuánto descuenta cada
// quien. Cambian de vez en cuando: se piden al entrar, cada minuto y al abrir Cobrar. El IVA de una cuenta ya abierta va con ella.
//
// Se cambian en Configuración → Ventas y cobro. La pantalla lo enseña al instante; aquí se compara con lo último que dijo el servidor y se
// manda sólo lo que cambió, junto. Así, dos personas pueden cambiar cosas distintas sin pisarse.

const CLAVE = 'morphiqpos-venta-del-motor'
/** Cada cuánto se vuelven a pedir (ms). */
const CADA = 60_000
/** Lo que se arrastra o se toca seguido va en un solo envío (ms). */
const JUNTA = 600
let al = -CADA

/** Lo último que dijo el servidor. */
let base: AjustesDeVenta | null = null
let abiertas: number | null = null
/** Aquí se está cambiando algo que el servidor todavía no tiene. */
let cambiando = false
/** No llegó al servidor: se ve, y se ofrece «Reintentar». */
let falta = false
/** La pantalla que los cambia está a la vista: sólo ahí se puede reintentar. */
let aLaVista = false
let turno = 0

export const cuentasSinCobrar = () => abiertas
export const faltaGuardarVentas = () => falta

function poner(son: unknown) {
  const nueva = leerVentas(son)
  // Lo que se está cambiando aquí se queda encima de lo que llega: lo que cambió otra persona se ve y no se le regresa.
  const queda = cambiando && base ? conLoMio(nueva, diferencias(base, ventaGuardada())) : nueva
  base = nueva
  abiertas = (son as Partial<DelServidor> | null)?.cuentasAbiertas ?? null
  if (mismaVenta(queda, nueva)) cambiando = falta = false
  ponerVentaDelMotor(queda)
  avisarVenta()
}
/** Se deja de cambiar: se ve lo que de verdad hay. */
function comoEstaba() {
  turno++
  cambiando = falta = false
  if (base) ponerVentaDelMotor(base)
}

/** Va antes que las cuentas, que se ponen con esto: los ajustes, y las tarjetas que se quedaron en la terminal. */
export function empezarVenta() {
  // Lo que otra persona dejó sin guardar no sale con esta sesión.
  comoEstaba()
  recordarVenta()
  empezarTarjetas()
}
/** Los últimos que se vieron en esta pestaña: con ésos se empieza al recargar. */
function recordarVenta() {
  al = -CADA
  try {
    const son = sessionStorage.getItem(CLAVE)
    if (son) poner(JSON.parse(son))
  } catch {
    // No se entiende lo guardado: se espera a que contesten.
  }
}

export async function traerVenta({ sola = false }: { sola?: boolean } = {}): Promise<void> {
  const { datos } = await pedir<DelServidor>('ajustes-de-venta', {}, { sola })
  al = performance.now()
  poner(datos)
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(datos))
  } catch {
    // Sin almacenamiento: al recargar se espera la respuesta.
  }
}
export const tocaTraerVenta = () => performance.now() - al >= CADA

// ─── Cambiarlos ─────────────────────────────────────────────────────────────

const loQueCambio = <T extends object>(antes: T, ahora: T) => Object.fromEntries(Object.entries(ahora).filter(([k, v]) => JSON.stringify(antes[k as keyof T]) !== JSON.stringify(v))) as Partial<T>
type Cambio = Readonly<Partial<Omit<AjustesDeVenta, 'propina' | 'motivos' | 'descuentos'>> & { propina?: Partial<AjustesDeVenta['propina']>; motivos?: Partial<MotivosDeLaVenta>; descuentos?: Readonly<{ activos?: boolean; topes?: Partial<AjustesDeVenta['descuentos']['topes']> }> }>
const DE_SIEMPRE: MotivosDeLaVenta = { cancelar: null, descuento: null, cortesia: null }
/** Lo que hay que pedirle al servidor para pasar de unos a otros. */
export function diferencias(antes: AjustesDeVenta, ahora: AjustesDeVenta): Cambio {
  const { propina, motivos, descuentos, ...directo } = loQueCambio(antes, ahora)
  const { topes, ...suyo } = descuentos ? loQueCambio(antes.descuentos, descuentos) : {}
  const listas = motivos ? loQueCambio(antes.motivos ?? DE_SIEMPRE, motivos) : {}
  return {
    ...directo,
    ...(propina && { propina: loQueCambio(antes.propina, propina) }),
    ...(Object.keys(listas).length > 0 && { motivos: listas }),
    ...(descuentos && { descuentos: { ...suyo, ...(topes && { topes: loQueCambio(antes.descuentos.topes, topes) }) } }),
  }
}
const conLoMio = (v: AjustesDeVenta, { propina, motivos, descuentos, ...directo }: Cambio) =>
  leerVentas({ ...v, ...directo, propina: { ...v.propina, ...propina }, ...(motivos && { motivos: { ...DE_SIEMPRE, ...v.motivos, ...motivos } }), descuentos: { ...v.descuentos, ...descuentos, topes: { ...v.descuentos.topes, ...descuentos?.topes } } })
const fijar = /* @__PURE__ */ comando('guardarVentas', {
  ruta: 'fijar-ajustes-de-venta',
  nombre: 'venta.fijar_ajustes',
  arma: (cambio: Cambio) => ({ sobre: 'ventas', cuerpo: cambio, si: 'Ventas y cobro se guardó', no: 'Ventas y cobro no se guardó', contesta: poner }),
  luego: () => traerVenta(),
})

const quien = () => personaActual()?.id
/** Se ve ya, y se guarda en cuanto se deja de tocar. `false`: después se cambió otra cosa y va con ésa. */
export async function cambiarVenta(queda: AjustesDeVenta): Promise<boolean> {
  const [mio, de] = [++turno, quien()]
  cambiando = true
  falta = false
  ponerVentaDelMotor(queda)
  avisarVenta()
  await new Promise<void>((listo) => window.setTimeout(listo, JUNTA))
  if (mio !== turno) return false
  if (de !== quien()) return (comoEstaba(), false)
  try {
    if (!base) await traerVenta()
    const cambio = diferencias(base!, ventaGuardada())
    if (Object.keys(cambio).length) await fijar(cambio)
  } catch (e) {
    if (mio !== turno) return false
    if (aLaVista && !(e instanceof NoSePudo && e.codigo !== SIN_RESPUESTA)) {
      // Sin red se queda como se dejó, para «Reintentar».
      falta = true
      avisarVenta()
    } else comoEstaba()
    throw e
  }
  if (mio !== turno) return false
  comoEstaba()
  return true
}
/** El IVA y quién cobra: salen de una vez, con el PIN de administración. Si no vale, no cambia nada. */
export async function cambiarVentaConPin(queda: AjustesDeVenta, pin: string): Promise<Readonly<{ ok: true }> | No> {
  try {
    await conPin(pin, () => fijar(diferencias(base ?? ventaGuardada(), queda)))
  } catch (e) {
    if (esDeGesto(e)) return { ok: false, porque: e.detalle }
    throw e
  }
  return { ok: true }
}
/** Se abrió la pantalla que los cambia. Al salir, lo que no se pudo guardar no se queda puesto: con eso cobraría la caja. Lo que apenas va a salir, sale. */
export function abrirVentas(): () => void {
  aLaVista = true
  void traerVenta().catch(() => undefined)
  return () => {
    aLaVista = false
    if (falta) comoEstaba()
  }
}
