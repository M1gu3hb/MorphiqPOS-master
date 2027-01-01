import type { CobroHecho, CuentaEnPantalla, FormaDePago, TarjetaAlCobrar } from '@morphiqpos/contracts'
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina'

import { mxn } from '~/data/restaurante'

import { cobroDe, pagaSolo, porMandar, type CobroDeMesa, type terminarCobro, type Toma } from '../cobro'
import { laMesa } from '../nombres'
import { loQueEntro, recordarBilletes, type EnElCajon } from './billetes-vivos'
import type { EnElMotor } from './cobro-vivo'
import { cobrarCuenta, dividirCuenta } from './comandos/cobrar'
import { estado } from './estado'
import { NoSePudo, NoSeSabe } from './gesto'
import { claveDe } from './intentos'
import { SIN_RESPUESTA } from './motor'
import { idDeCuenta, laCuenta, leerParaCobrar, ponerCuenta } from './ordenes-vivas'
import { enCentavos } from './traducir'

// COBRAR, CON EL MOTOR. El total lo pone el servidor, dos veces: al abrir Cobrar, y aquí, justo antes de recibir el dinero. Si ya no es
// el que se le dijo al cliente, no se cobra: se dice cuánto es ahora. Y al mandarlo, él lo vuelve a comparar.
//
// Lo que sale se arma una vez por cobro y se guarda con él: repetirlo lo manda tal cual, con su misma clave, así que se hace uno solo
// aunque se perdiera la respuesta, se tocara dos veces o entrara otra persona a la mitad.

type PagoPorMandar = Readonly<{ metodo: FormaDePago; montoCentavos: number; propinaCentavos: number; recibidoCentavos?: number; billetes?: EnElCajon; referencia?: string }>
/** `totalCentavos`: lo que la pantalla dijo que faltaba, sin propina. `abono`: se paga sólo una parte de eso, y la cuenta sigue abierta. */
export type CuerpoDeCobro = Readonly<{ cuentaId: string; totalCentavos: number; pagos: readonly PagoPorMandar[]; parte?: number; abono?: true; cajaId?: string }>
type DeMuestra = ReturnType<typeof terminarCobro>
/** Cómo quedó. `cuenta`: la que contestó el servidor; sin ella, se cobró pero todavía no se pudo leer cómo quedó. `tarjeta`: lo que esa cuenta le dejó a su cliente en su tarjeta. `pase`: el de la demostración, que con el motor no va: la cuenta de un cliente suma sola. */
export type Queda = Omit<DeMuestra, 'pase'> & Readonly<{ pase?: DeMuestra['pase']; cuenta?: CuentaEnPantalla; tarjeta?: TarjetaAlCobrar }>

const NO = 'No se cobró'
/** Al abrir Cobrar: la cuenta de esa mesa, recién leída. */
export async function alDia(n: number): Promise<void> {
  const id = idDeCuenta(n)
  if (id) await leerParaCobrar(id)
}
/** Dónde está hoy esa cuenta: la mesa se pudo mudar. */
const dondeVa = (cuentaId: string) => {
  const suya = Object.entries(estado.cuentas ?? {}).find(([, v]) => v.de.id === cuentaId)
  return suya && Number(suya[0])
}
/** Lo que decía la pantalla. Quien tocó antes de que llegara su cuenta (sin `motor`) sólo vio el total y lo que decía el botón: lo demás no es un cambio. */
const loQueSePide = ({ cuenta, montoPropina, falta, aPagar, suConsumo, motor }: CobroDeMesa, yaLlego: boolean) =>
  JSON.stringify([...[cuenta, montoPropina, falta, ...(yaLlego ? [] : [aPagar, suConsumo])].map(enCentavos), ...(yaLlego ? [motor?.indice, motor?.faltaCentavos, motor?.propinaCentavos] : [])])

/** Vuelve a leer la cuenta y revisa que siga pidiendo lo mismo. */
async function comoEstaAhora({ cobro, mesa }: Toma): Promise<EnElMotor> {
  const cuentaId = cobro.motor?.cuentaId ?? idDeCuenta(mesa)
  if (!cuentaId) throw new NoSePudo(NO, 'Esa mesa ya no tiene una cuenta abierta.', 'ORDEN_NO_EDITABLE')
  const de = await leerParaCobrar(cuentaId)
  if (!cuentaPorCobrar(de.estado)) throw new NoSePudo(NO, 'Esa cuenta ya se cobró o se canceló.', 'ORDEN_NO_EDITABLE')
  const n = dondeVa(cuentaId)
  const ahora = n === undefined ? undefined : cobroDe(estado, n, cobro.ajuste)
  if (!ahora?.motor) throw new NoSePudo(NO, 'La cuenta se movió de lugar. Vuelve a abrirla y cóbrala.', 'ORDEN_NO_EDITABLE')
  // La pantalla todavía no sabía que había algo sin mandar, y no lo preguntó.
  if (!cobro.motor && porMandar(estado, n!, ahora).length) throw new NoSePudo(NO, 'Hay algo que nadie mandó a cocina. Vuelve a tocar y decide si se manda.', 'ORDEN_NO_EDITABLE')
  // Con varias formas se cobra sólo una parte: se compara contra esa misma parte.
  const pide = pagaSolo(ahora, cobro.queda === undefined ? null : cobro.aPagar)
  if (loQueSePide(pide, !!cobro.motor) !== loQueSePide(cobro, !!cobro.motor)) throw new NoSePudo('El total cambió', `Ahora son ${mxn(ahora.aPagar)}. Revísalo con el cliente antes de cobrar.`, 'TOTAL_DESACTUALIZADO')
  return ahora.motor
}

/**
 * Deja la cuenta como se ve en la pantalla (dividida, si se dividió) y contesta lo que se va a mandar. Todavía no se cobra nada.
 * `referencia`: la de la tarjeta.
 */
export async function prepararCobro(toma: Toma, referencia?: string): Promise<CuerpoDeCobro> {
  try {
    return await armar(toma, referencia)
  } catch (e) {
    // Se perdió la respuesta de algo de antes (dividirla, cerrar una parte en ceros). El dinero no se movió, y repetirlo lo aclara.
    if (e instanceof NoSeSabe) throw new NoSePudo(NO, 'Se perdió la conexión. Vuelve a intentarlo.', SIN_RESPUESTA)
    throw e
  }
}
async function armar(toma: Toma, referencia?: string): Promise<CuerpoDeCobro> {
  const { cobro, metodo, billetes, recibido, s } = toma
  let motor = await comoEstaAhora(toma)
  const dice = laMesa(dondeVa(motor.cuentaId) ?? toma.mesa)
  if (motor.dividir) {
    await dividirCuenta(motor.cuentaId, motor.dividir, dice)
    motor = await comoEstaAhora(toma)
    if (motor.dividir) throw new NoSePudo(NO, 'La cuenta cambió mientras se dividía. Revísala y vuelve a cobrar.', 'TOTAL_DESACTUALIZADO')
  }
  const { cuentaId, indice, faltaCentavos } = motor
  const cajaId = s.turno?.folio
  const comun = { cuentaId, ...(cajaId && { cajaId }) }
  // A quien no le toca nada no se le cobra, pero su parte se cierra: si no, la cuenta se quedaría abierta.
  if (cobro.ultima)
    for (const parte of motor.enCero.filter((i) => i !== indice)) {
      const sobre = `${cuentaId} ${parte}`
      await cobrarCuenta({ ...comun, totalCentavos: 0, pagos: [], parte }, { sobre, clave: claveDe('cobrar', sobre), dice: `la parte ${parte} de ${dice}` })
    }
  const [paga, consumo] = [enCentavos(cobro.aPagar), enCentavos(cobro.suConsumo)]
  const recibidoCentavos = Math.max(paga, enCentavos(recibido ?? cobro.aPagar))
  const suyos = loQueEntro(billetes, { pagaCentavos: paga, recibidoCentavos })
  const pago = {
    metodo,
    montoCentavos: consumo,
    propinaCentavos: paga - consumo,
    ...(metodo === 'efectivo' && { recibidoCentavos, ...(suyos && { billetes: suyos }) }),
    ...(referencia && { referencia }),
  }
  return {
    ...comun,
    totalCentavos: faltaCentavos,
    pagos: paga > 0 ? [pago] : [],
    ...(indice !== undefined && { parte: indice }),
    // Paga menos de lo que falta (varias formas de pago): se guarda ya, y la cuenta sigue abierta.
    ...(consumo < faltaCentavos && { abono: true as const }),
  }
}

/** Manda ese cobro. Con la misma clave se puede repetir las veces que haga falta. Contesta cómo quedó la cuenta. */
export async function anotarCobro(cuerpo: CuerpoDeCobro, { sobre, clave }: { sobre: string; clave: string }, toma: Toma): Promise<Queda> {
  const { cuentaId, parte, pagos } = cuerpo
  const mesa = dondeVa(cuentaId) ?? toma.mesa
  let hecho: CobroHecho | undefined
  await cobrarCuenta(cuerpo, { sobre, clave, dice: parte === undefined ? laMesa(mesa) : `la parte ${parte} de ${laMesa(mesa)}`, contesta: (datos) => (hecho = datos as CobroHecho) })
  const cuenta = hecho?.cuenta ?? (await comoQuedo(cuentaId))
  if (cuenta) ponerCuenta(cuenta)
  if (toma.billetes && pagos[0]?.billetes) {
    const [{ montoCentavos, propinaCentavos }] = pagos
    const suyo = cuenta?.pagos.filter((p) => p.metodo === 'efectivo' && !p.devuelto && p.montoCentavos === montoCentavos && p.propinaCentavos === propinaCentavos).at(-1)
    if (suyo) recordarBilletes(suyo.id, toma.billetes)
  }
  const abierta = cuenta ? cuentaPorCobrar(cuenta.estado) : !toma.cobro.ultima
  return {
    folio: cuenta?.folio ?? '',
    mesa: dondeVa(cuentaId) ?? mesa,
    falta: (cuenta?.faltaCentavos ?? 0) / 100,
    deMas: 0,
    sobra: abierta ? 0 : (cuenta?.anticipo?.sobraCentavos ?? 0) / 100,
    abierta,
    cuenta,
    ...(hecho?.tarjeta && { tarjeta: hecho.tarjeta }),
  }
}
/** Se supo tarde que sí pasó: la respuesta ya no trae la cuenta. Se pide unas veces; el dinero ya está anotado aunque no llegue. */
const ESPERAS = [0, 400, 1500, 4000]
async function comoQuedo(cuentaId: string): Promise<CuentaEnPantalla | undefined> {
  for (const ms of ESPERAS) {
    await new Promise((listo) => window.setTimeout(listo, ms))
    try {
      return await laCuenta(cuentaId)
    } catch (e) {
      if (!(e instanceof NoSePudo)) throw e
    }
  }
  return undefined
}

/** Lo que se armó para cada cobro de esta pantalla. */
const armados = new WeakMap<Toma, Readonly<{ cuerpo: CuerpoDeCobro; sobre: string; clave: string }>>()
/** En qué gesto va (datos/gesto.ts), si ya se armó. */
export const sobreDe = (toma: Toma) => armados.get(toma)?.sobre

/** Efectivo, transferencia y la tarjeta que se anota de un toque: el dinero ya está en la mano. El mismo cobro otra vez es la misma `toma`: no se vuelve a armar. */
export async function cobrarVivo(toma: Toma): Promise<Queda> {
  let suyo = armados.get(toma)
  if (!suyo) {
    const cuerpo = await prepararCobro(toma)
    const sobre = `${cuerpo.cuentaId} ${cuerpo.parte ?? ''}`
    suyo = { cuerpo, sobre, clave: claveDe('cobrar', sobre) }
    armados.set(toma, suyo)
  }
  return anotarCobro(suyo.cuerpo, suyo, toma)
}
