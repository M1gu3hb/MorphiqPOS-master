import type { EnElCajon } from '../billetes-vivos'
import type { CuerpoDeCobro } from '../cobrar-vivo'
import type { Division } from '../cobro-vivo'
import { alMoverseElDinero } from '../dinero-movido'
import type { SeVenden } from '../ventas-del-motor'
import { comando } from './comando'

// COBRAR Y DEVOLVER. Un cobro no se arma aquí: primero se vuelve a leer la cuenta, y si ya no es la que se le dijo al cliente, no se
// cobra (datos/cobrar-vivo.ts). Por eso las pantallas no llegan por `cobrarMesa` ni `registrarPago` (cobro.ts), que son de la
// demostración: ahí la cuenta se cierra aparte de cobrarla, y el servidor hace las dos cosas juntas.
//
// «PURE»: sin el motor nadie los usa y no se quedan en el JavaScript.

/** `sobre`: qué se cobra (la cuenta, una parte o esa tarjeta). `dice`: «la mesa 4», «la parte 2 de la mesa 4». */
export const cobrarCuenta = /* @__PURE__ */ comando('cobrar', {
  ruta: 'cobrar',
  nombre: 'cuenta.cobrar',
  arma: (cuerpo: CuerpoDeCobro, { sobre, clave, dice, contesta }: { sobre: string; clave: string; dice: string; contesta?: (datos: unknown) => void }) => ({ sobre, clave, cuerpo, contesta, si: `Se cobró ${dice}`, no: `No se cobró ${dice}` }),
  luego: () => alMoverseElDinero(),
})

export const dividirCuenta = /* @__PURE__ */ comando('dividirCuenta', {
  ruta: 'dividir-cuenta',
  nombre: 'cuenta.dividir',
  arma: (cuentaId: string, { personas, reparto }: Division, dice: string) => ({ sobre: cuentaId, cuerpo: { cuentaId, personas, reparto }, si: `Se dividió la cuenta de ${dice}`, no: `No se dividió la cuenta de ${dice}` }),
  luego: () => undefined, // Quien la divide la vuelve a leer: con eso cobra.
})

/** La tarjeta no pasó. No mueve dinero: queda escrito quién lo dijo, y ese cobro ya no entra a la cuenta. */
export const tarjetaNoPaso = /* @__PURE__ */ comando('tarjetaNoPaso', {
  ruta: 'tarjeta-no-paso',
  nombre: 'cuenta.tarjeta_no_paso',
  arma: ({ cuentaId, referencia, montoCentavos }: { cuentaId: string; referencia: string; montoCentavos: number }, dice: string) => ({
    sobre: `${cuentaId} ${referencia}`,
    cuerpo: { cuentaId, referencia, montoCentavos },
    si: `Quedó escrito que la tarjeta de ${dice} no pasó`,
    no: `No se guardó que la tarjeta de ${dice} no pasó`,
  }),
  luego: () => undefined,
})

/** Regresar uno solo, mientras a la cuenta le falta algo. El efectivo de esta caja, de un toque; lo demás lo autoriza gerencia. */
export const devolverPago = /* @__PURE__ */ comando('devolverPago', {
  ruta: 'devolver-pago',
  nombre: 'cuenta.devolver_pago',
  arma: ({ cuentaId, pagoId, cajaId, motivo, billetes }: { cuentaId: string; pagoId: string; cajaId?: string; motivo?: string; billetes?: EnElCajon }, dice: string) => ({
    sobre: pagoId,
    cuerpo: { cuentaId, pagoId, ...(motivo && { motivo }), ...(cajaId && { cajaId }), ...(billetes && { billetes }) },
    si: `Se regresaron ${dice}`,
    no: `No se regresaron ${dice}`,
  }),
  luego: () => alMoverseElDinero(),
})

/**
 * Todo lo que se cobró de una cuenta. Lo de otra caja abierta no se toca: se cancela desde ella. `seVenden`: de lo que salió del almacén, si se
 * puede volver a vender. Va siempre, aunque no haya nada que decir: si falta uno, el servidor dice cuál en vez de darlo por perdido.
 */
export const cancelarCobro = /* @__PURE__ */ comando('cancelarCobro', {
  ruta: 'cancelar-cobro',
  nombre: 'cuenta.cancelar_cobro',
  arma: ({ cuentaId, motivo, cajaId, billetes, seVenden }: { cuentaId: string; motivo: string; cajaId?: string; billetes?: EnElCajon; seVenden: SeVenden }, dice: string, contesta?: (datos: unknown) => void) => ({
    sobre: cuentaId,
    cuerpo: { cuentaId, motivo, seVenden, ...(cajaId && { cajaId }), ...(billetes && { billetes }) },
    contesta,
    si: `Se canceló el cobro de ${dice}`,
    no: `No se canceló el cobro de ${dice}`,
  }),
  luego: () => alMoverseElDinero(),
})
