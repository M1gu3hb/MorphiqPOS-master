import type { AjustesDeVenta, PuestoConTope, TopeDeDescuento } from '@morphiqpos/contracts';
import { repoCuentas, repoSala, type Transaccion } from '@morphiqpos/data';
import { atiendeElPiso, esDeGerencia } from '@morphiqpos/domain';
import type { TopeDePuesto } from '@morphiqpos/domain/venta';

import { aNumero } from '../entradas.ts';
import type { VentaGuardada } from './ajustes-guardados.ts';

/** Cuánto puede descontar cada puesto sin permiso: lo que puso el negocio o, si no puso, lo de fábrica. */
const DIEZ_POR_CIENTO = 1000;
const TODO = 10_000;
/**
 * La tabla es la del motor viejo y no sabe decir «sin tope en dinero»: un millón, como él se lo pone a la
 * dueña.
 */
export const SIN_TOPE_CENTAVOS = 100_000_000n;

function deFabrica(rol: string): TopeDePuesto {
  const topeBp = esDeGerencia(rol) ? TODO : atiendeElPiso(rol) ? DIEZ_POR_CIENTO : 0;
  return { topeBp, topeCentavos: null };
}

type SiemprePin = Pick<VentaGuardada, 'siemprePin'>;

export async function topesDelNegocio(
  tx: Transaccion,
  organizacionId: string,
  { siemprePin }: SiemprePin,
): Promise<(rol: string) => TopeDePuesto> {
  const guardados = await repoCuentas.leerTopes(tx, organizacionId);
  return (rol) =>
    siemprePin && !esDeGerencia(rol)
      ? { topeBp: 0, topeCentavos: null }
      : (guardados.find((tope) => tope.rol === rol) ?? deFabrica(rol));
}

/**
 * El tope de un descuento ya puesto: el de cuando se dio o, si no se anotó, el que hoy tiene quien lo respalda. Nulo
 * si esa persona ya no trabaja aquí.
 */
export async function topeDeQuien(
  tx: Transaccion,
  organizacionId: string,
  { autorizaId, tope }: Pick<repoCuentas.DescuentoDeCuenta, 'autorizaId' | 'tope'>,
  venta: SiemprePin,
): Promise<TopeDePuesto | null> {
  const empleo = await repoSala.empleoActivo(tx, organizacionId, autorizaId);
  if (empleo === null) return null;
  return tope ?? (await topesDelNegocio(tx, organizacionId, venta))(empleo.rol);
}

type Topes = AjustesDeVenta['descuentos']['topes'];

export async function topesEnPantalla(
  tx: Transaccion,
  organizacionId: string,
  venta: SiemprePin,
): Promise<Topes> {
  const topes = await topesDelNegocio(tx, organizacionId, venta);
  const elDe = (rol: PuestoConTope): TopeDeDescuento => {
    const { topeBp, topeCentavos } = topes(rol);
    const sinTope = topeCentavos === null || topeCentavos >= SIN_TOPE_CENTAVOS;
    return { puntosBase: topeBp, centavos: sinTope ? null : aNumero(topeCentavos) };
  };
  return {
    mesero: elDe('mesero'),
    cajero: elDe('cajero'),
    gerente: elDe('gerente'),
    administrador: elDe('administrador'),
  };
}

/**
 * Guarda los que cambian. Los del mesero y la caja se escriben siempre, como se ven: sin renglón, el motor
 * viejo les pondría otros de fábrica.
 */
export async function guardarTopes(
  tx: Transaccion,
  organizacionId: string,
  { mesero, cajero }: Topes,
  cambio: { readonly [K in PuestoConTope]?: TopeDeDescuento | undefined },
): Promise<void> {
  const quedan = { ...cambio, mesero: cambio.mesero ?? mesero, cajero: cambio.cajero ?? cajero };
  await repoCuentas.guardarTopes(
    tx,
    organizacionId,
    Object.entries(quedan).flatMap(([rol, tope]) => {
      if (tope === undefined) return [];
      const topeCentavos = tope.centavos === null ? SIN_TOPE_CENTAVOS : BigInt(tope.centavos);
      return [{ rol, topeBp: tope.puntosBase, topeCentavos }];
    }),
  );
}
