import type { Ambito } from '@morphiqpos/contracts';

import { registrar } from './observabilidad.ts';
import type { RepositorioComandos } from './repositorio.ts';
import { payloadDeAuditoria } from './saneado.ts';

export interface DatosAuditoria {
  readonly definicion: { readonly nombre: string; readonly entidad: string };
  readonly ambito: Ambito;
  readonly correlationId: string;
  readonly entidadId: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
}

/**
 * Escribe el rastro de una acción.
 *
 * El de algo HECHO va dentro de su transacción: si se deshace, su rastro también, y si no se puede
 * escribir, no se hace. El de un RECHAZO (`tx` nulo) va aparte y no puede tumbar la respuesta, que ya
 * está decidida: si falla, queda en los registros. Contesta si se pudo.
 */
export async function auditar<TX>(
  repositorio: RepositorioComandos<TX>,
  tx: TX | null,
  { definicion, ambito, correlationId, entidadId, payload }: DatosAuditoria,
): Promise<boolean> {
  const fila = {
    organizacionId: ambito.organizacionId,
    identidadId: ambito.identidadId,
    terminalId: ambito.terminalId,
    accion: definicion.nombre,
    entidad: definicion.entidad,
    entidadId,
    correlationId,
    payload: payloadDeAuditoria({
      ...payload,
      v: 1,
      rol: ambito.rol,
      empleoId: ambito.empleoId,
      sucursalId: ambito.sucursalId,
    }),
  };
  if (tx !== null) {
    await repositorio.escribirAuditoria(tx, fila);
    return true;
  }
  try {
    await repositorio.escribirAuditoria(null, fila);
    return true;
  } catch {
    registrar({
      nivel: 'alerta',
      modulo: 'auditoria',
      correlationId,
      organizacionId: ambito.organizacionId,
      mensaje: `No se pudo anotar el rechazo de ${definicion.nombre}.`,
    });
    return false;
  }
}
