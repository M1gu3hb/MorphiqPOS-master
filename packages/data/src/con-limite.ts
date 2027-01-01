import {
  CompiledQuery,
  PostgresDialect,
  PostgresDriver,
  type DatabaseConnection,
  type PostgresDialectConfig,
  type TransactionSettings,
} from 'kysely';

/** La base suelta lo que se quedó a medias: lo que aguanta callada una transacción. */
const CALLADA_A_LO_MAS = '20s';

/**
 * El límite va en el mismo mensaje que abre la transacción: no cuesta otro viaje, y se acaba con ella. Así la conexión queda
 * como estaba para quien la use después.
 */
class ManejadorConLimite extends PostgresDriver {
  override async beginTransaction(conexion: DatabaseConnection, { isolationLevel, accessMode }: TransactionSettings): Promise<void> {
    const nivel = isolationLevel === undefined ? '' : ` isolation level ${isolationLevel}`;
    const modo = accessMode === undefined ? '' : ` ${accessMode}`;
    const abrir = `start transaction${nivel}${modo}; set local idle_in_transaction_session_timeout = '${CALLADA_A_LO_MAS}'`;
    try {
      await conexion.executeQuery(CompiledQuery.raw(abrir));
    } catch (error) {
      // Si falla al abrir, kysely no deshace nada, y la conexión regresaría al grupo con la transacción abierta.
      await this.rollbackTransaction(conexion).catch(() => undefined);
      throw error;
    }
  }
}

export class PostgresConLimite extends PostgresDialect {
  readonly #configuracion: PostgresDialectConfig;

  constructor(configuracion: PostgresDialectConfig) {
    super(configuracion);
    this.#configuracion = configuracion;
  }

  override createDriver(): PostgresDriver {
    return new ManejadorConLimite(this.#configuracion);
  }
}
