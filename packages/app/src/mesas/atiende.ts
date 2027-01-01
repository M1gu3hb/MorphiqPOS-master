import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoCocina, repoCuentas, repoSala } from '@morphiqpos/data';
import { atiendeElPiso, seQuedaConLaMesa } from '@morphiqpos/domain';

import { quien, type Contexto, type CuentaConSusMesas } from './apartar.ts';

/** Que esa persona siga trabajando aquí y atienda el piso: a su nombre queda una mesa. */
export async function exigirQueAtienda(
  { tx, ambito }: Contexto,
  meseroId: string,
  sucursalId: string,
): Promise<void> {
  const entra = await repoSala.empleoActivo(tx, ambito.organizacionId, meseroId);
  const esDeAqui = entra?.sucursalId === null || entra?.sucursalId === sucursalId;
  if (entra === null || !esDeAqui || !atiendeElPiso(entra.rol)) {
    throw new ErrorDominio(
      CODIGOS_ERROR.ACCESO_NO_ENCONTRADO,
      'Esa persona no puede atender mesas aquí.',
    );
  }
}

/** La cuenta, ya apartada, queda a nombre de esa persona: con todas sus mesas y con lo que falte por servir. */
export async function dejarANombreDe(
  ctx: Contexto,
  { cuenta, mesas }: Pick<CuentaConSusMesas, 'cuenta' | 'mesas'>,
  meseroId: string,
): Promise<void> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  if (cuenta.atiendeId === meseroId) return;
  await repoSala.relevar(tx, cuenta, cuenta.atiendeId ?? meseroId, meseroId, quien(ctx));
  await repoCuentas.escribirCuenta(tx, organizacionId, cuenta.id, { empleado_atiende_id: meseroId }, ahora);
  for (const mesa of mesas) {
    await repoSala.escribirMesa(tx, mesa, { atiendeId: meseroId }, quien(ctx));
  }
  await repoCocina.cambiarDeResponsable(tx, organizacionId, cuenta.id, meseroId, ahora);
}

/**
 * La cuenta, ya apartada, es de quien va con ella, si todavía no es de nadie y le toca quedársela (`seQuedaConLaMesa`). La que ya es
 * de alguien no cambia de manos.
 *
 * `queda`: la cuenta y sus mesas ya con su nombre. Lo que se escriba después va con éstas: una mesa se escribe entera, y con las de
 * antes volvería a quedar sin nadie.
 */
export async function quedarseConElla<Suya extends Pick<CuentaConSusMesas, 'cuenta' | 'mesas'>>(
  ctx: Contexto,
  suya: Suya,
): Promise<{ readonly seQuedo: boolean; readonly queda: Suya }> {
  const { empleoId: atiendeId, rol } = ctx.ambito;
  const { cuenta, mesas } = suya;
  if (cuenta.atiendeId !== null || !seQuedaConLaMesa(rol)) return { seQuedo: false, queda: suya };
  await dejarANombreDe(ctx, suya, atiendeId);
  const queda = { ...suya, cuenta: { ...cuenta, atiendeId }, mesas: mesas.map((mesa) => ({ ...mesa, atiendeId })) };
  return { seQuedo: true, queda };
}
