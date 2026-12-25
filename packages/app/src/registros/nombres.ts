import { repoRegistros, type Transaccion } from '@morphiqpos/data';

/** Cómo se llama lo que un hecho nombra. */
export interface Nombres {
  /** Nulo: ya no está, o no se guardó cuál era. */
  de(cosa: repoRegistros.Cosa, id: string | null): repoRegistros.CosaConNombre | null;
}

/**
 * Las frases se escriben dos veces: la primera sólo para saber de qué cosas hace falta el nombre, y la segunda ya
 * con todos, pedidos de un jalón. Así ninguna frase tiene que decir aparte qué va a necesitar.
 */
export async function conNombres<T>(
  tx: Transaccion,
  organizacionId: string,
  escribir: (nombres: Nombres) => T,
): Promise<T> {
  const hacenFalta = new Map<repoRegistros.Cosa, Set<string>>();
  escribir({
    de: (cosa, id) => {
      if (id !== null) hacenFalta.set(cosa, (hacenFalta.get(cosa) ?? new Set()).add(id));
      return null;
    },
  });
  const sabidos = await repoRegistros.nombresDe(tx, organizacionId, hacenFalta);
  return escribir({ de: (cosa, id) => (id === null ? null : (sabidos.get(`${cosa}:${id}`) ?? null)) });
}
