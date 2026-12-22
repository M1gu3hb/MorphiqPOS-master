export interface EventoRegistro {
  readonly nivel: 'error' | 'alerta';
  readonly modulo: string;
  readonly correlationId: string;
  readonly organizacionId: string | null;
  readonly mensaje: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El número que une una petición con sus registros. Si el que llega no tiene forma, se hace otro. */
export function correlationIdDe(candidato: string | null | undefined): string {
  return typeof candidato === 'string' && UUID.test(candidato) ? candidato : crypto.randomUUID();
}

/** Una línea JSON en los registros. El error no se escribe: el de Postgres trae datos. */
export function registrar(evento: EventoRegistro): void {
  console.error(JSON.stringify(evento));
}

/** Cómo se llama un fallo, sin nada de lo de dentro: su clase y su código (`23503`, `ECONNRESET`). */
export function claseDelFallo(error: unknown): string {
  const clase = error instanceof Error ? error.constructor.name : typeof error;
  const codigo = codigoDe(error);
  return codigo === null ? `causa=${clase}` : `causa=${clase} codigo=${codigo}`;
}

/** El código de un error de Postgres o de red, o `null`. */
export function codigoDe(error: unknown): string | null {
  return typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
    ? error.code
    : null;
}
