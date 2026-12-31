import { sql } from 'kysely';

import { conTransaccion, type Transaccion } from '../cliente.ts';

/** El contador de intentos. La clave es una huella con la pimienta: nunca una dirección a la vista. */

export interface Tope {
  readonly clave: string;
  readonly intentos: number;
  readonly ventanaSegundos: number;
}

export interface TopeRebasado {
  readonly clave: string;
  /** Segundos que faltan para que la cuenta empiece de cero. */
  readonly esperaSegundos: number;
  /** Es el primer rechazo de esta ventana: así se anota una vez y no una por petición. */
  readonly primero: boolean;
}

/**
 * Cuenta un intento en cada tope, en orden, y se detiene en el primero que se pase.
 *
 * Contar y leer es una sola sentencia: con «leer y luego sumar», veinte peticiones a la vez leerían cero
 * y pasarían las veinte. Al vencer la ventana, la cuenta vuelve a uno.
 */
export async function contarIntento(topes: readonly Tope[]): Promise<TopeRebasado | null> {
  return conTransaccion((tx) => contarIntentoEn(tx, topes));
}

/** Lo mismo, dentro de la transacción de una acción: si se deshace, ese intento no queda contado. */
export async function contarIntentoEn(tx: Transaccion, topes: readonly Tope[]): Promise<TopeRebasado | null> {
  for (const { clave, intentos: maximo, ventanaSegundos } of topes) {
    const { intentos, esperaSegundos } = await sumar(tx, clave, ventanaSegundos);
    if (intentos > maximo) return { clave, esperaSegundos, primero: intentos === maximo + 1 };
  }
  return null;
}

async function sumar(tx: Transaccion, clave: string, ventanaSegundos: number) {
  const ventana = sql`make_interval(secs => ${ventanaSegundos})`;
  const { rows } = await sql<{ readonly intentos: number; readonly esperaSegundos: number }>`
    insert into limite_tasa as l (clave, ventana_en, intentos)
    values (${clave}, now(), 1)
    on conflict (clave) do update set
      intentos = case when l.ventana_en < now() - ${ventana} then 1 else l.intentos + 1 end,
      ventana_en = case when l.ventana_en < now() - ${ventana} then now() else l.ventana_en end
    returning intentos,
      greatest(1, ceil(extract(epoch from (ventana_en + ${ventana}) - now())))::int
        as "esperaSegundos"
  `.execute(tx);
  const cuenta = rows[0];
  if (cuenta === undefined) throw new Error('El contador de intentos no devolvió su cuenta.');
  return cuenta;
}

/** Devuelve el intento de quien sí acertó: el límite frena a quien falla, no a quien entra y sale. */
export async function devolverIntento(tx: Transaccion, claves: readonly string[]): Promise<void> {
  // Siempre en el orden en que se contaron: así dos personas a la vez no se cruzan.
  for (const clave of claves) {
    await tx
      .updateTable('limite_tasa')
      .set({ intentos: sql<number>`greatest(intentos - 1, 0)` })
      .where('clave', '=', clave)
      .execute();
  }
}

/** Borra las cuentas que empezaron hace más de `segundos`. */
export async function purgarCuentas(tx: Transaccion, segundos: number): Promise<void> {
  await tx
    .deleteFrom('limite_tasa')
    .where('ventana_en', '<', sql<Date>`now() - make_interval(secs => ${segundos})`)
    .execute();
}
