import type { Deshecho } from '@morphiqpos/contracts';
import {
  repoAnticipos,
  repoCajas,
  repoCobros,
  repoCuentas,
  repoDevoluciones,
  repoPropinas,
  type repoOperaciones,
} from '@morphiqpos/data';
import { diaDeTrabajo } from '@morphiqpos/domain/tiempo';

import { anotar } from '../inventario/operacion.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { noSePuede } from './entrada.ts';
import { comoSeDeshaceLaDevolucion } from './historia.ts';
import { alDiaConSuTarjeta } from './su-tarjeta.ts';

/**
 * Se deshace una devolución: el dinero vuelve a su caja y la venta queda cobrada como antes. Sólo la última, y
 * mientras nadie haya firmado un corte con ella ni la haya regresado en la terminal.
 */
export async function deshacerDevolucion(
  ctx: Contexto,
  { id: operacionId, cuentaId, llegoEn }: repoOperaciones.Operacion,
): Promise<Deshecho> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  if (cuentaId === null) throw noSePuede('No se sabe de qué venta es.');
  await repoPropinas.apartarPropinas(tx, organizacionId, { cuentaId });
  const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
  const antes = await repoDevoluciones.devolucionesDeLaOperacion(tx, organizacionId, operacionId);
  const cajas = antes.flatMap((una) => una.cajaId ?? []);
  await repoCajas.apartarCajas(tx, organizacionId, [...new Set(cajas)], 'mover');
  // Ya apartada su caja: si alguien la cerró mientras tanto, aquí se ve.
  const hechas = await repoDevoluciones.devolucionesDeLaOperacion(tx, organizacionId, operacionId);
  if (hechas.some((una) => una.hayOtraDespues)) {
    throw noSePuede('Después se le devolvió algo más. Deshaz primero lo último.');
  }
  const como = comoSeDeshaceLaDevolucion({
    cuando: llegoEn,
    cajaCortada: hechas.some((una) => una.cajaCortada),
    terminalHecha: hechas.some((una) => una.terminalEn !== null),
  });
  if ('no' in como) throw noSePuede(como.no);
  // La que salió sin ninguna caja no está en un corte que la detenga: la detiene su día.
  const sinCaja = hechas.some((una) => una.cajaId === null && una.porTerminal);
  if (sinCaja && diaDeTrabajo(llegoEn, ajustes) !== ajustes.hoy) {
    throw noSePuede('Es de otro día, y ya se contó. Cóbrala otra vez.');
  }

  if (!(await repoAnticipos.volverAUsar(tx, { organizacionId, cuentaId, operacionId }))) {
    throw noSePuede('Gerencia ya resolvió lo de su anticipo. Cóbrala otra vez.');
  }

  const { operacionId: contraria } = await anotar(ctx, 'devolucion', { cuentaId, deshaceId: operacionId });
  await repoDevoluciones.quitarDevolucion(tx, organizacionId, operacionId);
  await repoPropinas.deberLaQueVolvio(tx, organizacionId, cuentaId);
  // De una que ya se había devuelto pudo regresarse sólo la propina: ésa sigue devuelta.
  const vigentes = await repoCobros.pagosVigentes(tx, organizacionId, cuentaId);
  const queda = vigentes.reduce((suma, pago) => suma + pago.montoCentavos, 0n);
  const sigueCobrada = cuenta.totalCentavos === 0n || queda > 0n;
  const cambio = sigueCobrada ? { estado: 'pagada' } : {};
  await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, cambio, ahora);
  await alDiaConSuTarjeta(ctx, cuentaId, queda, ajustes.hoy);
  ctx.auditar({ entidadId: operacionId, payload: { tipo: 'devolucion', contraria, cuentaId } });
  return { operacionId: contraria, deshacer: { no: 'Ya quedó deshecho.' }, dineroEn: null, seQuedaron: [] };
}
