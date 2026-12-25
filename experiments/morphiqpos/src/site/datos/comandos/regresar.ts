import { cocinaYa } from '../cocina-viva'
import { NoSePudo } from '../gesto'
import { laQueSeCancele, releer, seLlevoElDescuento } from '../ordenes-vivas'
import { comando } from './comando'

// Regresar a la cuenta lo que se quitó por error. «PURE»: sin el motor nadie las usa y no se quedan en el JavaScript.

/** Regresar un platillo que se canceló, con el descuento que se llevó. El motor da diez minutos. */
export const regresarRenglon = /* @__PURE__ */ comando('regresarLinea', {
  ruta: 'regresar-renglon',
  nombre: 'orden.regresar',
  arma: (cuentaId: string, lineaId: string) => ({ sobre: lineaId, cuerpo: { cuentaId, lineaId }, si: 'El platillo volvió a la cuenta', no: 'El platillo no volvió' }),
  luego: () => Promise.all([releer(), cocinaYa()]),
})
/**
 * Regresar el descuento que se fue solo, porque algo bajó la cuenta. El que alguien quitó a mano no: el motor ya no lo guarda, y se
 * vuelve a poner como cualquier otro (ui/cuenta/descuento.tsx).
 */
export const regresarDescuento = /* @__PURE__ */ comando('regresarDescuento', {
  ruta: 'regresar-descuento',
  nombre: 'cuenta.regresar_descuento',
  arma: (cuentaId: string) => ({ sobre: cuentaId, cuerpo: { cuentaId }, si: 'El descuento volvió a la cuenta', no: 'El descuento no volvió' }),
  luego: () => releer(),
})

/** Se llama antes de cancelar algo ya enviado; lo que devuelve es su «Deshacer». */
export function regresable(n: number, linea: string): () => Promise<void> {
  const cual = laQueSeCancele(n, linea)
  return () => {
    const una = cual()
    if (!una) throw new NoSePudo('El platillo no volvió', 'Revisa la cuenta: si no está, agrégalo otra vez.', 'SIN_RENGLON')
    return regresarRenglon(una.cuentaId, una.lineaId)
  }
}

/** Se deshizo lo que había bajado la cuenta (quitar algo sin mandar, una cortesía): si se había llevado el descuento, vuelve también. */
export async function conSuDescuento(n: number, linea: string) {
  const cuentaId = await seLlevoElDescuento(n, linea)
  if (cuentaId) await regresarDescuento(cuentaId)
}
