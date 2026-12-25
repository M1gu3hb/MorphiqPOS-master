import { createHmac } from 'node:crypto';

import {
  veConsolidado,
  type ErrorComando,
  type SesionEnPantalla,
  type SucursalesEnPantalla,
} from '@morphiqpos/contracts';
import {
  conTransaccion,
  repoComandos,
  repoIdentidad,
  repoSesion,
  type Transaccion,
} from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando, type ContextoComando } from '../definicion.ts';
import type { Entorno } from '../entorno.ts';
import { fallo } from '../errores.ts';
import { sinSesion } from '../http/ruta.ts';
import { resolverSesion } from '../sesion/resolver.ts';
import { firmarSesion, verificarSesion } from '../sesion/token.ts';
import { huellaDelAparato } from './entrar.ts';

/**
 * Un aparato nuevo en un negocio con varias sucursales: el PIN de la dueña abre, pero no dice dónde está.
 * Ella elige una vez y el aparato queda dado de alta ahí.
 */

export const verSucursales = definirComando({
  nombre: 'sucursal.ver_todas',
  entidad: 'sucursal',
  escribe: false,
  roles: ['dueno', 'administrador'],
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: ContextoComando<Transaccion>): Promise<SucursalesEnPantalla> => ({
    sucursales: await repoIdentidad.sucursalesDe(tx, ambito.organizacionId),
  }),
});

export type Eligio =
  | {
      readonly ok: true;
      readonly sesion: string;
      readonly aparato: string;
      readonly pantalla: SesionEnPantalla;
    }
  | { readonly ok: false; readonly error: ErrorComando };

const no = (error: ErrorComando): Eligio => ({ ok: false, error });

export async function elegirSucursal(
  token: string | undefined,
  sucursalId: string,
  correlationId: string,
  { secretoSesion, pimienta }: Entorno,
  ahora: Date = new Date(),
): Promise<Eligio> {
  const sesion = await resolverSesion(token, secretoSesion, ahora);
  if (!sesion.ok) return no(sinSesion(sesion.motivo));
  const verificada = verificarSesion(token, secretoSesion, ahora);
  if (!verificada.ok) return no(sinSesion(verificada.motivo));
  const { organizacionId, identidadId, rol, terminalId } = sesion.ambito;
  if (!veConsolidado(rol)) return no(fallo('SIN_PERMISO'));
  if (terminalId !== null) return no(yaTiene());

  // Sale de la sesión: dos toques a la vez son el mismo aparato, no dos.
  const { sid } = verificada.carga;
  const aparato = createHmac('sha256', secretoSesion).update(`aparato:${sid}`).digest('base64url');
  const tokenHash = huellaDelAparato(aparato, pimienta);

  const id = await conTransaccion(async (tx) => {
    await repoSesion.apartarSesion(tx, sid);
    const ya = await repoIdentidad.aparatoConocido(tx, organizacionId, tokenHash);
    if (ya !== null) return ya.sucursalId === sucursalId ? ya.terminalId : yaTiene();
    const suyas = await repoIdentidad.sucursalesDe(tx, organizacionId);
    if (!suyas.some((una) => una.id === sucursalId)) {
      return { codigo: 'NO_ENCONTRADO', mensaje: 'Esa sucursal ya no está.' } as const;
    }
    const nuevo = await repoIdentidad.crearAparato(tx, {
      organizacionId,
      sucursalId,
      tokenHash,
      ahora,
    });
    await repoSesion.ponerAparato(tx, sid, nuevo);
    await repoComandos.escribirAuditoria(tx, {
      organizacionId,
      identidadId,
      terminalId: nuevo,
      accion: 'sesion.elegir_sucursal',
      entidad: 'sucursal',
      entidadId: sucursalId,
      payload: { v: 1, rol },
      correlationId,
    });
    return nuevo;
  });
  if (typeof id !== 'string') return no(id);

  const firmada = firmarSesion({ ...verificada.carga, terminalId: id }, secretoSesion);
  const nueva = await resolverSesion(firmada, secretoSesion, ahora);
  if (!nueva.ok) return no(sinSesion(nueva.motivo));
  return { ok: true, sesion: firmada, aparato, pantalla: nueva.pantalla };
}

const yaTiene = (): ErrorComando => ({
  codigo: 'CONFLICTO_ESTADO',
  mensaje: 'Este aparato ya es de una sucursal.',
});
