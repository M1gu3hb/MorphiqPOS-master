import { esRol, type Ambito, type SesionEnPantalla } from '@morphiqpos/contracts';
import { conTransaccion, leyendoConReintento, obtenerDb, repoIdentidad, repoSesion } from '@morphiqpos/data';

import { nuevaExpiracion } from './politica.ts';
import { verificarSesion } from './token.ts';

/**
 * De la cookie al ámbito: el único lugar donde nace un ámbito. Cada petición lo vuelve a leer de la base.
 */
export type MotivoSinSesion = 'ausente' | 'invalida' | 'expirada' | 'revocada';

export type SesionResuelta =
  | { readonly ok: true; readonly ambito: Ambito; readonly pantalla: SesionEnPantalla }
  | { readonly ok: false; readonly motivo: MotivoSinSesion };

/** Cada cuánto se anota que un aparato sigue ahí. Más seguido sería escribir en la base con cada petición. */
const SE_ANOTA_CADA_MS = 60_000;

export async function resolverSesion(
  token: string | undefined,
  secreto: string,
  ahora: Date = new Date(),
  /** `false`: la pantalla preguntó sola. Se revisa igual, pero no cuenta como uso. */
  cuentaComoUso = true,
): Promise<SesionResuelta> {
  const verificada = verificarSesion(token, secreto, ahora);
  if (!verificada.ok) return verificada;
  const { sid, terminalId, empleoId, identidadId, exp } = verificada.carga;

  const fila = await leyendoConReintento(() =>
    repoSesion.leerSesion(obtenerDb(), sid, terminalId, ahora),
  );
  // Firmada por nosotros y sin fila: venció hace días y ya se limpió.
  if (fila === null) return { ok: false, motivo: 'expirada' };
  if (fila.revocadaEn !== null) return { ok: false, motivo: 'revocada' };
  if (fila.expiraEn <= ahora) return { ok: false, motivo: 'expirada' };
  if (
    !fila.vigente ||
    !esRol(fila.rol) ||
    fila.empleoId !== empleoId ||
    fila.identidadId !== identidadId ||
    // Entró desde un aparato que ya se dio de baja.
    fila.terminalId !== terminalId
  ) {
    return { ok: false, motivo: 'revocada' };
  }

  const expiraEn = cuentaComoUso
    ? nuevaExpiracion({
        rol: fila.rol,
        ahora,
        expiraEn: fila.expiraEn,
        topeDelToken: new Date(exp * 1000),
      })
    : null;
  // También si la pantalla preguntó sola: eso no cuenta como uso de la sesión, pero dice que el aparato está prendido.
  const visto = fila.aparatoVistoEn?.getTime() ?? 0;
  const seVe = terminalId !== null && ahora.getTime() - visto >= SE_ANOTA_CADA_MS;
  // De antes de que se anotara: si no, cerrarla desde otro aparato no la encontraría.
  const sinAnotar = terminalId !== null && fila.aparatoAnotado === null;
  if (expiraEn !== null || seVe || sinAnotar) {
    await conTransaccion(async (tx) => {
      if (expiraEn !== null) await repoSesion.renovarSesion(tx, sid, expiraEn, ahora);
      if (seVe) await repoIdentidad.tocarAparato(tx, terminalId, ahora);
      if (sinAnotar) await repoSesion.ponerAparato(tx, sid, terminalId);
    });
  }

  return {
    ok: true,
    ambito: {
      organizacionId: fila.organizacionId,
      sucursalId: fila.sucursalId,
      terminalId: fila.terminalId,
      identidadId: fila.identidadId,
      empleoId: fila.empleoId,
      rol: fila.rol,
    },
    pantalla: {
      id: fila.empleoId,
      nombre: fila.persona,
      rol: fila.rol,
      negocio: fila.negocio,
      sucursal: fila.sucursal,
      demostracion: fila.demostracionViva === null ? null : fila.demostracionViva ? 'viva' : 'mano',
    },
  };
}

/** Cierra la sesión en el servidor. Una cookie que no es nuestra, o ya vencida, no toca la base. */
export async function cerrarSesion(
  token: string | undefined,
  secreto: string,
  ahora: Date = new Date(),
): Promise<void> {
  const verificada = verificarSesion(token, secreto, ahora);
  if (!verificada.ok) return;
  await conTransaccion((tx) => repoSesion.revocarSesion(tx, verificada.carga.sid, ahora));
}
