import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';

import { aDiezmilesimas, centavos, deDiezmilesimas, redondear, type Centavos } from '../dinero/index.ts';
import type { MetodoDePago } from './pagos.ts';

/** `anticipo`: lo que dejó al reservar. */
export type PorDondeEntro = MetodoDePago | 'anticipo';

/** Devolver una venta ya cobrada, entera o por platillo: cuánto vale lo que se regresa y por dónde sale. */

export interface RenglonVendido {
  readonly id: string;
  /** Decimal en texto: también se vende por peso. */
  readonly cantidad: string;
  /** Lo que sumó a la cuenta, ya con su parte del descuento. */
  readonly importeCentavos: bigint;
  /** Lo que ya se había regresado. */
  readonly devuelta: string;
}
export interface ParteDeRenglon {
  readonly id: string;
  readonly cantidad: string;
  readonly importeCentavos: Centavos;
}

const noSePuede = (mensaje: string, datos?: Readonly<Record<string, string>>) =>
  new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, mensaje, datos);

/**
 * Lo que valen `piezas` de un renglón después de las que ya se regresaron. Pieza por pieza suma lo mismo que todas
 * juntas: cada una es la diferencia entre dos acumulados.
 */
function valen(importe: bigint, cantidad: bigint, ya: bigint, piezas: bigint): Centavos {
  const hasta = (cuantas: bigint) => redondear(importe * cuantas, cantidad);
  return centavos(hasta(ya + piezas) - hasta(ya));
}

/** Los renglones que se cobraron, con lo que valen de verdad: sumados dan el total, también si el IVA va aparte. */
function conSuValor(renglones: readonly RenglonVendido[], totalCentavos: bigint) {
  const cobrados = renglones.filter((uno) => uno.importeCentavos > 0n && aDiezmilesimas(uno.cantidad) > 0n);
  const bruto = cobrados.reduce((suma, uno) => suma + uno.importeCentavos, 0n);
  let antes = 0n;
  return cobrados.map((uno) => {
    const desde = redondear(antes * totalCentavos, bruto);
    antes += uno.importeCentavos;
    return {
      id: uno.id,
      cantidad: aDiezmilesimas(uno.cantidad),
      ya: aDiezmilesimas(uno.devuelta),
      importe: redondear(antes * totalCentavos, bruto) - desde,
    };
  });
}

/** Cuánto queda por devolver de cada renglón. Lo de cortesía no sale: no se cobró. */
export function loQueQueda(
  renglones: readonly RenglonVendido[],
  totalCentavos: bigint,
): readonly ParteDeRenglon[] {
  return conSuValor(renglones, totalCentavos)
    .filter((uno) => uno.cantidad > uno.ya)
    .map(({ id, cantidad, ya, importe }) => ({
      id,
      cantidad: deDiezmilesimas(cantidad - ya),
      importeCentavos: valen(importe, cantidad, ya, cantidad - ya),
    }));
}

/** Las piezas que no se han regresado, se hayan cobrado o no: al cancelar la cuenta entera, lo de cortesía también deja de venderse. */
export function lasQueFaltan(renglones: readonly RenglonVendido[]): readonly ParteDeRenglon[] {
  return renglones.flatMap(({ id, cantidad, devuelta }) => {
    const faltan = aDiezmilesimas(cantidad) - aDiezmilesimas(devuelta);
    return faltan > 0n ? [{ id, cantidad: deDiezmilesimas(faltan), importeCentavos: centavos(0n) }] : [];
  });
}

/** Lo que se dio sin cobrar y no se ha regresado. No tiene precio que devolver: deja de venderse con lo último que se cobró. */
export function loInvitado(renglones: readonly RenglonVendido[]): readonly ParteDeRenglon[] {
  return lasQueFaltan(renglones.filter((uno) => uno.importeCentavos <= 0n));
}

/** Cuánto valen esos platillos. No se regresa más de lo que queda, ni lo que no se cobró. */
export function loQueVale(
  renglones: readonly RenglonVendido[],
  totalCentavos: bigint,
  pedidos: readonly { readonly id: string; readonly cantidad: string }[],
): readonly ParteDeRenglon[] {
  if (new Set(pedidos.map((uno) => uno.id)).size < pedidos.length) {
    throw noSePuede('Ese platillo viene dos veces.');
  }
  const cobrados = conSuValor(renglones, totalCentavos);
  return pedidos.map((pedido) => {
    const suyo = cobrados.find((uno) => uno.id === pedido.id);
    const piezas = aDiezmilesimas(pedido.cantidad);
    if (suyo === undefined) throw noSePuede('Ese platillo no se cobró en esa cuenta.');
    if (piezas <= 0n || piezas > suyo.cantidad - suyo.ya) {
      throw noSePuede('De ese platillo ya no queda tanto por devolver.', {
        renglonId: suyo.id,
        quedan: deDiezmilesimas(suyo.cantidad - suyo.ya),
      });
    }
    return {
      id: suyo.id,
      cantidad: pedido.cantidad,
      importeCentavos: valen(suyo.importe, suyo.cantidad, suyo.ya, piezas),
    };
  });
}

/** Lo que todavía se puede regresar de un pago. */
export interface PagoPorRegresar {
  readonly id: string;
  readonly metodo: PorDondeEntro;
  readonly montoCentavos: bigint;
  readonly propinaCentavos: bigint;
}
export interface LoQueSeRegresa {
  readonly consumoCentavos: bigint;
  readonly propinaCentavos: bigint;
}

/** El efectivo primero: es lo único que se regresa en la mano. El anticipo, sólo si con lo demás no alcanza. */
const EN_ORDEN: readonly PorDondeEntro[] = ['efectivo', 'tarjeta', 'transferencia', 'anticipo'];
const suma = (montos: readonly bigint[]) => montos.reduce((todo, uno) => todo + uno, 0n);
const elMayor = (a: bigint, b: bigint) => (a > b ? a : b);
const elMenor = (a: bigint, b: bigint) => (a < b ? a : b);

/** Reparte llenando el primero, luego el segundo… hasta donde cabe en cada uno. */
const llenar = (caben: readonly bigint[], total: bigint): readonly bigint[] =>
  caben.map((cabe, lugar) => elMayor(0n, elMenor(cabe, total - suma(caben.slice(0, lugar)))));

/**
 * Por dónde sale: por donde entró, y nunca más de lo que entró por ahí. `pedido` dice cuánto de cada pago, con su
 * propina; vacío, primero el efectivo.
 */
export function porDondeRegresa(
  quedan: readonly PagoPorRegresar[],
  { consumoCentavos, propinaCentavos }: LoQueSeRegresa,
  pedido: readonly { readonly pagoId: string; readonly centavos: bigint }[],
): readonly PagoPorRegresar[] {
  if (consumoCentavos < 0n || propinaCentavos < 0n || consumoCentavos + propinaCentavos === 0n) {
    throw noSePuede('Di qué se regresa.');
  }
  if (propinaCentavos > suma(quedan.map((pago) => pago.propinaCentavos))) {
    throw noSePuede('De propina ya no queda tanto por devolver.');
  }
  if (consumoCentavos > suma(quedan.map((pago) => pago.montoCentavos))) {
    throw noSePuede('De esa cuenta ya no queda tanto por devolver.');
  }
  const regresa =
    pedido.length === 0
      ? enSuOrden(quedan, { consumoCentavos, propinaCentavos })
      : comoSePidio(quedan, { consumoCentavos, propinaCentavos }, pedido);
  const deSuAnticipo = (pagos: readonly PagoPorRegresar[]) =>
    suma(pagos.filter((pago) => pago.metodo === 'anticipo').map((pago) => pago.montoCentavos));
  const entroAqui = suma(quedan.map((pago) => pago.montoCentavos)) - deSuAnticipo(quedan);
  if (deSuAnticipo(regresa) > elMayor(0n, consumoCentavos - entroAqui)) {
    throw noSePuede('Lo de su anticipo sale al último, cuando ya no queda nada de lo que entró aquí.');
  }
  return regresa.filter((pago) => pago.montoCentavos + pago.propinaCentavos > 0n);
}

function enSuOrden(quedan: readonly PagoPorRegresar[], toca: LoQueSeRegresa): readonly PagoPorRegresar[] {
  const pagos = EN_ORDEN.flatMap((metodo) => quedan.filter((pago) => pago.metodo === metodo));
  const consumo = llenar(pagos.map((pago) => pago.montoCentavos), toca.consumoCentavos);
  const propina = llenar(pagos.map((pago) => pago.propinaCentavos), toca.propinaCentavos);
  return pagos.map((pago, lugar) => ({
    ...pago,
    montoCentavos: consumo[lugar] ?? 0n,
    propinaCentavos: propina[lugar] ?? 0n,
  }));
}

function comoSePidio(
  quedan: readonly PagoPorRegresar[],
  toca: LoQueSeRegresa,
  pedido: readonly { readonly pagoId: string; readonly centavos: bigint }[],
): readonly PagoPorRegresar[] {
  const noCuadra = () =>
    new ErrorDominio(CODIGOS_ERROR.PAGO_NO_CUADRA, 'Lo que sale por cada forma de pago no suma lo que se regresa.');
  const partes = pedido.map(({ pagoId, centavos: cuanto }) => {
    const pago = quedan.find((uno) => uno.id === pagoId);
    if (pago === undefined) throw noSePuede('Ese pago ya no tiene nada por devolver.');
    if (cuanto > pago.montoCentavos + pago.propinaCentavos) {
      throw noSePuede('De ese pago ya no queda tanto por devolver.', { pagoId });
    }
    // Lo que no cabe como consumo tiene que ser propina, y de propina no sale más de la que tiene.
    const menos = elMayor(0n, cuanto - pago.montoCentavos);
    return { pago, cuanto, menos, holgura: elMenor(cuanto, pago.propinaCentavos) - menos };
  });
  const porRepartir = toca.propinaCentavos - suma(partes.map((parte) => parte.menos));
  if (
    new Set(pedido.map((uno) => uno.pagoId)).size < pedido.length ||
    suma(partes.map((parte) => parte.cuanto)) !== toca.consumoCentavos + toca.propinaCentavos ||
    porRepartir < 0n ||
    porRepartir > suma(partes.map((parte) => parte.holgura))
  ) {
    throw noCuadra();
  }
  const mas = llenar(partes.map((parte) => parte.holgura), porRepartir);
  return partes.map(({ pago, cuanto, menos }, lugar) => {
    const propinaCentavos = menos + (mas[lugar] ?? 0n);
    return { ...pago, montoCentavos: cuanto - propinaCentavos, propinaCentavos };
  });
}

/**
 * De la propina que se regresa, cuánta ya la tiene el equipo. Primero sale la que no se le ha entregado.
 */
export function propinaYaEntregadaDe(
  regresaCentavos: bigint,
  { quedaCentavos, entregadaCentavos }: { readonly quedaCentavos: bigint; readonly entregadaCentavos: bigint },
): bigint {
  return elMayor(0n, regresaCentavos - elMayor(0n, quedaCentavos - entregadaCentavos));
}
