import type { Deshecho } from '@morphiqpos/contracts';
import {
  repoAnticipos,
  repoCajas,
  repoCobros,
  repoCuentas,
  repoDevoluciones,
  repoFidelidad,
  repoInsumos,
  repoPropinas,
  type repoOperaciones,
} from '@morphiqpos/data';

import { anotar } from '../inventario/operacion.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { volverASacar } from './al-almacen.ts';
import { noSePuede } from './entrada.ts';
import { comoSeDeshaceLaDevolucion } from './historia.ts';
import { alDiaConSuTarjeta } from './su-tarjeta.ts';

/**
 * Se deshace una devolución: el dinero vuelve a su caja, la venta queda cobrada como antes y lo que había vuelto al
 * almacén sale otra vez. Sólo la última, y mientras nadie haya firmado un corte con ella ni la haya regresado en la
 * terminal.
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
  await repoInsumos.apartarUniones(tx, organizacionId, 'mover');
  const antes = await repoDevoluciones.devolucionesDeLaOperacion(tx, organizacionId, operacionId);
  const cajas = antes.flatMap((una) => una.cajaId ?? []);
  await repoCajas.apartarCajas(tx, organizacionId, [...new Set(cajas)], 'mover');
  await repoDevoluciones.apartarDevoluciones(tx, organizacionId, operacionId);
  // Ya apartadas: si alguien cerró el corte donde salen mientras tanto, aquí se ve.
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
  // Si no, quedaría cobrada con un platillo gratis y el premio en la tarjeta.
  if (await repoFidelidad.yaVolvioSuPremio(tx, organizacionId, cuentaId)) {
    throw noSePuede('Su premio ya volvió a la tarjeta. Cóbrala otra vez.');
  }

  if (!(await repoAnticipos.volverAUsar(tx, { organizacionId, cuentaId, operacionId }))) {
    throw noSePuede('Gerencia ya resolvió lo de su anticipo. Cóbrala otra vez.');
  }

  const { operacionId: contraria } = await anotar(ctx, 'devolucion', { cuentaId, deshaceId: operacionId });
  await repoDevoluciones.quitarDevolucion(tx, organizacionId, operacionId);
  await volverASacar(ctx, { cuentaId, operacionId, contraria });
  await repoPropinas.deberLaQueVolvio(tx, organizacionId, cuentaId);
  // De una que ya se había devuelto pudo regresarse sólo la propina: ésa sigue devuelta.
  const vigentes = await repoCobros.pagosVigentes(tx, organizacionId, cuentaId);
  const queda = vigentes.reduce((suma, pago) => suma + pago.montoCentavos, 0n);
  const sigueCobrada = cuenta.totalCentavos === 0n || queda > 0n;
  const cambio = sigueCobrada ? { estado: 'pagada' } : {};
  await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, cambio, ahora);
  await alDiaConSuTarjeta(ctx, cuentaId, { queda, deshace: hechas[0]?.cuando ?? null }, ajustes.hoy);
  ctx.auditar({ entidadId: operacionId, payload: { tipo: 'devolucion', contraria, cuentaId } });
  return { operacionId: contraria, deshacer: { no: 'Ya quedó deshecho.' }, dineroEn: null, seQuedaron: [] };
}
