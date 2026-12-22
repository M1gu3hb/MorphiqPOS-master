/** @morphiqpos/data: el único paquete que sabe de Postgres. El ejecutor de migraciones va aparte. */
export { cerrarDb, conTransaccion, obtenerDb, type Transaccion } from './cliente.ts';
export type { Esquema } from './esquema.ts';
export { esFalloDeConexion, leyendoConReintento } from './reintento-de-conexion.ts';
export * as repoComandos from './repos/comandos.ts';
export * as repoIdentidad from './repos/identidad.ts';
export * as repoLimite from './repos/limite.ts';
export * as repoSalon from './repos/salon.ts';
export * as repoSesion from './repos/sesion.ts';
