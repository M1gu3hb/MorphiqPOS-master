/**
 * Un reintento, sólo para LECTURAS y sólo cuando lo que se cayó fue la conexión.
 *
 * El intermediario de conexiones de Supabase a veces cierra una que `pg` cree viva, y la primera
 * consulta muere. Repetir una lectura no hace daño. Una ESCRITURA jamás se repite así: no se sabe si
 * la primera quedó hecha, y sería cobrar dos veces; para eso está la clave de no repetir.
 *
 * Es uno y no tres: con la base caída, insistir sólo convierte un error rápido en uno lento.
 */
const DE_LA_CONEXION = [
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  'Connection terminated unexpectedly',
  'Client has encountered a connection error',
  'terminating connection due to administrator command',
  // La base soltó lo que se quedó a medias.
  '25P03',
];

export function esFalloDeConexion(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const codigo = 'code' in error && typeof error.code === 'string' ? error.code : '';
  const mensaje = error instanceof Error ? error.message : '';
  return DE_LA_CONEXION.some((forma) => codigo === forma || mensaje.includes(forma));
}

export async function leyendoConReintento<T>(lectura: () => Promise<T>): Promise<T> {
  try {
    return await lectura();
  } catch (error) {
    if (!esFalloDeConexion(error)) throw error;
    return await lectura();
  }
}
