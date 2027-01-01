import { esErrorDominio, type PorqueNoSuma, type TarjetaAlCobrar } from '@morphiqpos/contracts';
import { repoClientes, repoFidelidad } from '@morphiqpos/data';
import { avanceDe } from '@morphiqpos/domain/fidelidad';
import { sql } from 'kysely';

import type { Contexto } from '../mesas/apartar.ts';
import { claseDelFallo, registrar } from '../observabilidad.ts';
import { tarjetaDeSuFicha } from './de-su-ficha.ts';
import { comoQueda, tomarTarjeta } from './en-la-mano.ts';
import { noSuma } from './no-suma.ts';
import { leerPrograma } from './programa.ts';
import { sumarCuenta } from './sumar.ts';

/**
 * Se terminó de cobrar una cuenta que ya tiene cliente: suma sola en su tarjeta, en la misma transacción, y si todavía no
 * tenía se le hace. Nunca detiene el cobro: lo que no se pueda se deshace solo, y se dice por qué.
 *
 * La de alguien del equipo no suma sola: ésa la autoriza gerencia, desde su tarjeta.
 */
export async function sumarAlCobrar(
  ctx: Contexto,
  { id: cuentaId, sucursalId }: { readonly id: string; readonly sucursalId: string },
): Promise<TarjetaAlCobrar | undefined> {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  await sql`savepoint tarjeta_al_cobrar`.execute(tx);
  let tarjeta: string | null = null;
  try {
    if (!(await leerPrograma(tx, organizacionId)).programa.encendido) return undefined;
    const ficha = await repoClientes.elDeLaCuenta(tx, organizacionId, cuentaId);
    if (ficha === null) return undefined;
    tarjeta = await tarjetaDeSuFicha(ctx, ficha);
    if (tarjeta === null) return { tarjeta, no: 'sin-telefono' };
    if (await repoFidelidad.esDelEquipo(tx, organizacionId, tarjeta, null)) throw noSuma('del-equipo');
    const mano = await tomarTarjeta(ctx, tarjeta, sucursalId);
    // Sin `como`: nadie la buscó ni leyó su código. Es la del cliente de la cuenta.
    const hecho = await ctx.paso('sumar_en_su_tarjeta', () => sumarCuenta(ctx, mano, cuentaId, {}));
    return { ...hecho, tarjeta, avance: avanceDe(mano.programa, await comoQueda(ctx, mano)) };
  } catch (error) {
    await sql`rollback to savepoint tarjeta_al_cobrar`.execute(tx);
    // Si se le estaba haciendo, ya no quedó hecha.
    const sigue = tarjeta === null ? null : ((await repoFidelidad.leerTarjeta(tx, organizacionId, tarjeta))?.id ?? null);
    if (esErrorDominio(error) && 'porque' in error.detalles) {
      const { porque, dato } = error.detalles as { readonly porque: PorqueNoSuma; readonly dato?: number | string };
      // Lo que quedó en cero fue todo cortesía: no es que no esté pagada.
      return { tarjeta: sigue, no: porque === 'sin-cuenta' ? 'no-cuenta' : porque, ...(dato !== undefined && { dato }) };
    }
    registrar({
      nivel: 'alerta',
      modulo: 'fidelidad',
      correlationId: ctx.correlationId,
      organizacionId,
      mensaje: `Se cobró y no se pudo sumar en la tarjeta. ${claseDelFallo(error)}`,
    });
    return { tarjeta: sigue, no: 'no-se-pudo' };
  }
}
