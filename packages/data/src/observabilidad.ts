export interface EventoDeDatos {
  readonly nivel: 'error' | 'alerta';
  readonly modulo: string;
  readonly mensaje: string;
}

/** Deja una línea en los registros. Nunca lleva el error de Postgres: trae datos y nombres de tablas. */
export function registrar(evento: EventoDeDatos): void {
  console.error(JSON.stringify(evento));
}
