import { esErrorDominio } from '@morphiqpos/contracts';
import { esFalloDeConexion, repoDemostracion, type Transaccion } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import type { Ajustes } from '../../ajustes.ts';
import { esCruce } from '../../cruces.ts';
import type { DefinicionComando } from '../../definicion.ts';
import { Rechazo } from '../../fallos.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { claseDelFallo, registrar } from '../../observabilidad.ts';
import { payloadDeAuditoria } from '../../saneado.ts';
import type { Persona, Quienes } from './quienes.ts';

/** Lo que tiene a la mano una vuelta. */
export interface Vuelta {
  readonly ctx: Contexto;
  readonly sucursalId: string;
  /** El aparato con el que cobra. */
  readonly terminalId: string;
  readonly quienes: Quienes;
  readonly ajustes: Ajustes;
}

interface Cuando {
  /** La hora en que pasó. Sin decirla, ahora. */
  readonly en?: Date;
  /** Quien pone su PIN, si la acción lo pide. */
  readonly autoriza?: Persona | null;
}

/** El contexto de una acción, como si esa persona la hubiera hecho desde el aparato de la demostración. */
export function contextoDe(
  { ctx, sucursalId, terminalId }: Vuelta,
  { identidadId, empleoId, rol }: Persona,
  { en = ctx.ahora, autoriza = null }: Cuando = {},
): Contexto {
  return {
    ...ctx,
    ahora: en,
    autoriza,
    ambito: { organizacionId: ctx.ambito.organizacionId, sucursalId, terminalId, identidadId, empleoId, rol },
  };
}

/** El renglón de Registros de una acción hecha así: el mismo que deja el envoltorio de siempre. */
export function anotado(
  suyo: Contexto,
  { nombre, entidad }: { readonly nombre: string; readonly entidad: string },
  entidadId: string | null,
  payload: Readonly<Record<string, unknown>>,
): repoDemostracion.Anotado {
  const { ambito, autoriza, correlationId, ahora } = suyo;
  return {
    identidadId: ambito.identidadId,
    terminalId: ambito.terminalId ?? '',
    accion: nombre,
    entidad,
    entidadId,
    correlationId,
    en: ahora,
    payload: payloadDeAuditoria({
      resultado: 'ok',
      ...payload,
      ...(autoriza !== null && { autoriza: { empleoId: autoriza.empleoId, rol: autoriza.rol } }),
      v: 1,
      rol: ambito.rol,
      empleoId: ambito.empleoId,
      sucursalId: ambito.sucursalId,
    }),
  };
}

/**
 * Corre una acción de las de siempre, con sus reglas y su rastro, dentro de esta vuelta. Es la misma que corre cuando la
 * persona toca el botón: aquí no hay una forma aparte de vender.
 */
export async function hacerComo<E extends ZodType, S>(
  vuelta: Vuelta,
  persona: Persona,
  definicion: DefinicionComando<Transaccion, E, S>,
  entrada: E['_input'],
  cuando: Cuando = {},
): Promise<S> {
  if (!definicion.roles.includes(persona.rol)) throw new Rechazo('SIN_PERMISO', null);
  const datos = definicion.entrada.parse(entrada);
  const rastros: Parameters<Contexto['auditar']>[0][] = [];
  const suyo: Contexto = {
    ...contextoDe(vuelta, persona, cuando),
    paso: (_nombre, fn) => fn(),
    auditar: (rastro) => void rastros.push(rastro),
  };
  const salida = await definicion.ejecutar(suyo, datos);
  const [rastro] = rastros;
  if (definicion.escribe && rastro === undefined) throw new Error(`${definicion.nombre} no dejó rastro.`);
  if (rastro !== undefined) {
    const { organizacionId } = suyo.ambito;
    await repoDemostracion.anotar(suyo.tx, organizacionId, [
      anotado(suyo, definicion, rastro.entidadId, { entrada: datos, ...rastro.payload }),
    ]);
  }
  return salida;
}

/** ¿Se negó una regla del negocio? Lo demás es un error de verdad, o un cruce que se repite completo. */
export const loNegoUnaRegla = (error: unknown): boolean => esErrorDominio(error) || error instanceof Rechazo;

/** Lo intenta sin perder lo de antes. Falso: una regla dijo que no, y no quedó nada de esto. */
export async function siSePuede(tx: Transaccion, fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await repoDemostracion.aparte(tx, fn);
    return true;
  } catch (error) {
    if (loNegoUnaRegla(error)) return false;
    throw error;
  }
}

/**
 * Como `siSePuede`, para lo de una sola cuenta: si falla por otra cosa, queda en los registros del servidor y las demás siguen.
 * Sin base no hay con qué seguir, y un cruce se repite completo: esos dos sí detienen la vuelta.
 */
export async function sinDetenerLasDemas({ tx, ambito, correlationId }: Contexto, fn: () => Promise<unknown>): Promise<boolean> {
  try {
    return await siSePuede(tx, fn);
  } catch (error) {
    if (esCruce(error) || esFalloDeConexion(error)) throw error;
    const mensaje = `Falló el paso de una cuenta del modo automático. ${claseDelFallo(error)}`;
    registrar({ nivel: 'error', modulo: 'demostracion', correlationId, organizacionId: ambito.organizacionId, mensaje });
    return false;
  }
}
