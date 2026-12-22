import type { Modulo } from '@morphiqpos/contracts';

import type { TablaDeSucursal } from './sucursal/frontera.ts';

/**
 * Lo único que el envoltorio necesita de la base.
 *
 * No sabe qué es una transacción (`TX`): sólo la pasa. Así se enlaza a Postgres de verdad en
 * `produccion.ts` y a un doble en las pruebas.
 */

export interface DatosReclamacion {
  readonly organizacionId: string;
  readonly comando: string;
  readonly idempotencyKey: string;
  readonly huellaEntrada: string;
  readonly identidadId: string;
  readonly correlationId: string;
}

export interface EjecucionGuardada {
  readonly huellaEntrada: string;
  readonly respuesta: unknown;
}

/**
 *   · `reclamada`: es la primera vez, sigue adelante.
 *   · `duplicada`: ya hay una terminada con esa clave.
 *   · `ocupada`: otra la tiene y no ha terminado.
 */
export type Reclamacion = 'reclamada' | 'duplicada' | 'ocupada';

export interface FilaAuditoria {
  readonly organizacionId: string;
  readonly identidadId: string | null;
  readonly terminalId: string | null;
  readonly accion: string;
  readonly entidad: string;
  readonly entidadId: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly correlationId: string;
}

export interface PerfilDelNegocio {
  readonly esRestaurante: boolean;
  readonly modulos: ReadonlySet<Modulo>;
}

export interface RepositorioComandos<TX> {
  /** `null` si el negocio no existe, está dado de baja o no se pudo leer. */
  leerPerfil(tx: TX, organizacionId: string): Promise<PerfilDelNegocio | null>;

  /** De `ids`, los que existen en el negocio y son de OTRA sucursal que `sucursalId`. */
  fueraDeLaSucursal(
    tx: TX,
    organizacionId: string,
    sucursalId: string | null,
    tabla: TablaDeSucursal,
    ids: readonly string[],
  ): Promise<ReadonlySet<string>>;

  reclamarClave(tx: TX, datos: DatosReclamacion): Promise<Reclamacion>;

  leerEjecucion(
    tx: TX,
    organizacionId: string,
    comando: string,
    idempotencyKey: string,
  ): Promise<EjecucionGuardada | null>;

  completarEjecucion(
    tx: TX,
    datos: {
      readonly organizacionId: string;
      readonly comando: string;
      readonly idempotencyKey: string;
      readonly respuesta: unknown;
      readonly ahora: Date;
    },
  ): Promise<void>;

  /** Cuenta un reintento contestado con la respuesta guardada. */
  registrarReintento(
    organizacionId: string,
    comando: string,
    idempotencyKey: string,
  ): Promise<void>;

  /**
   * Con `tx`, dentro de la transacción: el rastro de algo que se hizo. Con `null`, en una propia: el
   * rastro de un rechazo, que tiene que sobrevivir a la reversión.
   */
  escribirAuditoria(tx: TX | null, fila: FilaAuditoria): Promise<void>;
}
