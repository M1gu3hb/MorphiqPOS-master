import { enPesos } from '../../entradas.ts';
import type { Frases, ParaEscribir } from '../frase.ts';
import { conSigno, junto, laCaja, laCuenta, platillos } from '../frase.ts';
import { dinero, esCierto, lista, numero, sumaDe, texto, unId } from '../leer-rastro.ts';

/** Lo que se quitó, se canceló o se devolvió. */

const menos = (centavos: bigint | null) => (centavos === null ? null : -centavos);
const PREPARADOS: readonly (string | null)[] = ['listo', 'entregado'];
const enPalabras = (unos: readonly unknown[]) => platillos(unos.map((uno) => ({ nombre: texto(uno, 'nombre'), cantidad: numero(uno, 'cantidad') })));
/** De lo que se devolvió o se canceló ya cobrado, lo que se puede volver a vender. */
const volvio = (p: unknown) => {
  const vuelven = enPalabras(lista(p, 'platillos').filter((uno) => esCierto(uno, 'seVende')));
  return vuelven && `Volvió al almacén: ${vuelven}`;
};
/** De cuáles cajas salió lo devuelto y, si fueron varias, cuánto de cada una. */
function susCajas(una: ParaEscribir) {
  const pagos = lista(una.p, 'pagos').filter((pago) => unId(pago, 'cajaId') !== null);
  const suyas = [...new Set(pagos.map((pago) => unId(pago, 'cajaId')))].map((id) => {
    const deElla = pagos.filter((pago) => unId(pago, 'cajaId') === id);
    const salio = sumaDe(deElla.flatMap((pago) => [dinero(pago, 'monto'), dinero(pago, 'propina')]));
    return { ...laCaja(una, id), salio };
  });
  if (suyas.length === 0) return { hilos: [laCaja(una, unId(una.p, 'cajaId')).hilo], reparto: null };
  const reparto = suyas.length > 1 && suyas.map(({ salio, nombre }) => `${enPesos(salio)} de ${nombre}`).join(' y ');
  return { hilos: suyas.map(({ hilo }) => hilo), reparto };
}

export const FRASES_DE_CANCELACIONES: Frases = {
  'orden.cancelar': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const { p } = una;
    const que = platillos([
      { nombre: texto(p, 'cancelado.producto'), cantidad: numero(p, 'cancelado.cantidad') },
    ]);
    return {
      familia: 'cancelacion',
      que: 'platillo_cancelado',
      dice: `canceló ${que || 'un platillo'} de ${dicha}`,
      motivo: texto(p, 'entrada.motivo'),
      centavos: menos(dinero(p, 'cancelado.total_centavos')),
      hilos: [hilo],
      ojo: PREPARADOS.includes(texto(p, 'cancelado.estaba')) ? 'Se canceló ya preparado' : null,
      hizo: `renglon:${texto(p, 'cancelado.renglon_id') ?? ''}`,
    };
  },
  'orden.regresar': (una) => {
    const { p } = una;
    const producto = texto(p, 'regresado.producto');
    if (producto === null) return null;
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    return {
      familia: 'cancelacion',
      que: 'platillo_regresado',
      dice: `regresó ${platillos([{ nombre: producto, cantidad: numero(p, 'regresado.cantidad') }])} a ${dicha}`,
      hilos: [hilo],
      deshace: `renglon:${texto(p, 'regresado.renglon_id') ?? ''}`,
    };
  },
  'cuenta.cancelar_cobro': (una) => {
    const { p } = una;
    if (esCierto(p, 'yaEstaba')) return null;
    const { hilo, dicha, folio } = laCuenta(una, una.rastro.entidadId);
    const regreso = lista(p, 'devuelto').flatMap((pago) => [
      dinero(pago, 'montoCentavos'),
      dinero(pago, 'propinaCentavos'),
    ]);
    return {
      familia: 'cancelacion',
      que: 'cobro_cancelado',
      dice: `canceló el cobro de ${dicha}`,
      detalle: junto(folio, volvio(p)),
      motivo: texto(p, 'motivo'),
      centavos: -sumaDe(regreso),
      hilos: [hilo, laCaja(una, unId(p, 'cajaId')).hilo],
      ojo: 'Se canceló después de cobrada',
    };
  },
  'cuenta.devolver_pago': (una) => {
    const { p } = una;
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    return {
      familia: 'cancelacion',
      que: 'pago_quitado',
      dice: `quitó un pago de ${dicha}`,
      motivo: texto(p, 'motivo'),
      centavos: -sumaDe([dinero(p, 'montoCentavos'), dinero(p, 'propinaCentavos')]),
      hilos: [hilo, laCaja(una, unId(p, 'cajaId')).hilo],
    };
  },
  'ventas.devolver': (una) => {
    const { p } = una;
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const cajas = susCajas(una);
    // Lo invitado va con lo último y no se cobró: sólo se dice si volvió al almacén.
    const cobrados = lista(p, 'platillos').filter((uno) => dinero(uno, 'importe') !== 0n);
    const que = esCierto(p, 'completa') ? 'todo' : enPalabras(cobrados) || 'una parte';
    return {
      familia: 'cancelacion',
      que: 'devolucion',
      dice: `devolvió ${que} de ${dicha}`,
      detalle: junto(texto(p, 'comprobante'), cajas.reparto, volvio(p)),
      motivo: texto(p, 'motivo'),
      centavos: -sumaDe([dinero(p, 'consumo'), dinero(p, 'propina')]),
      hilos: [hilo, ...cajas.hilos],
      hizo: `operacion:${unId(p, 'operacionId') ?? ''}`,
    };
  },
  'ventas.terminal_regresada': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    return {
      familia: 'cancelacion',
      que: 'terminal_regresada',
      dice: esCierto(una.p, 'hecha') ? `ya regresó en la terminal lo de ${dicha}` : `corrigió: falta regresar en la terminal lo de ${dicha}`,
      hilos: [hilo],
    };
  },
  'caja.arreglar_terminal': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    return {
      familia: 'caja',
      que: 'terminal_arreglada',
      dice: `arregló lo que la terminal cobró de ${dicha}`,
      detalle: conSigno(dinero(una.p, 'centavos')),
      motivo: texto(una.p, 'motivo'),
      hilos: [hilo],
    };
  },
};
