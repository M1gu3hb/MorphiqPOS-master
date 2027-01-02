import { randomBytes } from 'node:crypto';

import { esRol, type Rol } from '@morphiqpos/contracts';
import {
  conTransaccion,
  obtenerDb,
  repoComandos,
  repoIdentidad,
  repoLimite,
  repoPareja,
} from '@morphiqpos/data';

import { topesDelPin, type TopeDelPin } from './limites.ts';
import { FORMA_PIN, hashearPin, huellaDelPin, verificarPin } from './pin.ts';

/**
 * Comprobar un PIN: el mismo camino para entrar y para autorizar algo, con los mismos topes.
 *
 *   1. Se cuenta el intento ANTES de mirar el PIN. Si se pasó, se acabó: no se compara nada.
 *   2. La huella encuentra a la persona y Argon2id decide. Si no es de nadie se compara igual, contra un
 *      hash de mentira, para que tarde lo mismo.
 *   3. Todo lo que sale mal contesta igual. Decir «bloqueado» o «de baja» confirmaría que el PIN era bueno.
 */

export type Persona = repoIdentidad.DuenoDelPin & { readonly rol: Rol };

export interface PinPorComprobar {
  readonly pin: string;
  readonly organizacionId: string;
  /** El aparato, si ya se conoce: lleva su propia cuenta. */
  readonly terminalId: string | null;
  readonly direccion: string;
  readonly correlationId: string;
  /** Quien tiene la sesión abierta en el aparato, si hay alguien. Para la auditoría. */
  readonly identidadId: string | null;
}

export type PinComprobado =
  /** `intentos`: lo que se contó. Quien llama lo devuelve cuando lo que hace con el PIN ya quedó. */
  | { readonly ok: true; readonly persona: Persona; readonly intentos: readonly string[] }
  | { readonly ok: false; readonly motivo: 'pin' }
  | { readonly ok: false; readonly motivo: 'espera'; readonly esperaSegundos: number };

/** `sirve`: si ese PIN bueno vale para lo que se pide. Uno que no vale cuenta y contesta como uno malo. */
export async function comprobarPin(
  peticion: PinPorComprobar,
  pimienta: string,
  ahora: Date,
  sirve: (persona: Persona) => boolean = () => true,
): Promise<PinComprobado> {
  const topes = topesDelPin(await repoPareja.dondeSeCuenta(obtenerDb(), peticion), pimienta);
  const rebasado = await repoLimite.contarIntento(topes);
  if (rebasado !== null) {
    if (rebasado.primero) await anotarFreno(peticion, topes, rebasado);
    return { ok: false, motivo: 'espera', esperaSegundos: rebasado.esperaSegundos };
  }
  const persona = await quienEs(peticion.pin, peticion.organizacionId, pimienta, ahora);
  if (persona === null || !sirve(persona)) return { ok: false, motivo: 'pin' };
  return { ok: true, persona, intentos: topes.map((tope) => tope.clave) };
}

/** La persona, sólo si el PIN es bueno y puede entrar. Compara siempre, también si no es de nadie. */
async function quienEs(
  pin: string,
  organizacionId: string,
  pimienta: string,
  ahora: Date,
): Promise<Persona | null> {
  const huellaEn = (negocio: string) => huellaDelPin(pin, negocio, pimienta);
  const db = obtenerDb();
  const persona = FORMA_PIN.test(pin)
    ? ((await repoIdentidad.duenoDelPin(db, organizacionId, huellaEn(organizacionId), ahora)) ??
      (await repoPareja.duenoDelPinDeAlla(db, organizacionId, huellaEn, ahora)))
    : null;
  const guardado = persona?.pinHash ?? (await hashDeMentira(pimienta));
  const esBueno = await verificarPin(pin, guardado, pimienta);
  if (persona === null || !esBueno) return null;
  if (persona.bloqueadaHasta !== null && persona.bloqueadaHasta > ahora) return null;
  const { rol } = persona;
  return esRol(rol) ? { ...persona, rol } : null;
}

let mentira: Promise<string> | undefined;

/** Uno por proceso: lo que cuenta es que cueste lo mismo que uno de verdad. */
function hashDeMentira(pimienta: string): Promise<string> {
  mentira ??= hashearPin(randomBytes(16).toString('hex'), pimienta);
  return mentira;
}

/** Se anota el primer rechazo de cada ventana, no cada petición: si no, un ataque llenaría la auditoría. */
async function anotarFreno(
  { organizacionId, terminalId, correlationId, identidadId }: PinPorComprobar,
  topes: readonly TopeDelPin[],
  { clave, esperaSegundos }: repoLimite.TopeRebasado,
): Promise<void> {
  const motivo = topes.find((tope) => tope.clave === clave)?.motivo ?? null;
  await conTransaccion((tx) =>
    repoComandos.escribirAuditoria(tx, {
      organizacionId,
      terminalId,
      correlationId,
      identidadId,
      accion: 'sesion.frenar',
      entidad: 'sesion',
      entidadId: null,
      payload: { v: 1, motivo, esperaSegundos },
    }),
  );
}
