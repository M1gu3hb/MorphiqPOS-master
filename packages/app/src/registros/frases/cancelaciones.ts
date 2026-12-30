import type { Frases } from '../frase.ts';
import { conSigno, junto, laCaja, laCuenta, platillos } from '../frase.ts';
import { dinero, esCierto, lista, numero, sumaDe, texto, unId } from '../leer-rastro.ts';

/** Lo que se quitó, se canceló o se devolvió. */

const menos = (centavos: bigint | null) => (centavos === null ? null : -centavos);
const PREPARADOS: readonly (string | null)[] = ['listo', 'entregado'];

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
      detalle: folio,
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
    const enPalabras = (unos: ReturnType<typeof lista>) =>
      platillos(unos.map((uno) => ({ nombre: texto(uno, 'nombre'), cantidad: numero(uno, 'cantidad') })));
    const suyos = lista(p, 'platillos');
    const que = esCierto(p, 'completa') ? 'todo' : enPalabras(suyos) || 'una parte';
    const vuelven = enPalabras(suyos.filter((uno) => esCierto(uno, 'seVende')));
    return {
      familia: 'cancelacion',
      que: 'devolucion',
      dice: `devolvió ${que} de ${dicha}`,
      detalle: junto(texto(p, 'comprobante'), vuelven && `Volvió al almacén: ${vuelven}`),
      motivo: texto(p, 'motivo'),
      centavos: -sumaDe([dinero(p, 'consumo'), dinero(p, 'propina')]),
      hilos: [hilo, laCaja(una, unId(p, 'cajaId')).hilo],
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
