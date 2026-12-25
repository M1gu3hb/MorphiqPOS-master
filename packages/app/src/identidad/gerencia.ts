import { CODIGOS_ERROR, ErrorDominio, veConsolidado, type Ambito } from '@morphiqpos/contracts';
import { conTransaccion, repoLimite } from '@morphiqpos/data';
import { esDeGerencia, type Permiso } from '@morphiqpos/domain';
import { z } from 'zod';

import type { Autoriza, ContextoComando } from '../definicion.ts';
import { fallo } from '../errores.ts';
import { Rechazo } from '../fallos.ts';
import { comprobarPin } from './comprobar-pin.ts';

/**
 * El PIN de gerencia en una acción: alguien del piso pide algo que baja una cuenta o mueve el cajón, y
 * quien manda pone su PIN en el mismo aparato.
 *
 * Llega en el cuerpo, junto a la entrada, y aquí se acaba: la acción sólo recibe quién autorizó. Así no
 * entra en la huella de la petición, ni en la auditoría, ni en la respuesta guardada.
 */
const CAMPO = 'pinDeGerencia';
const forma = z.string().max(64);

/** Separa el PIN de lo demás. Sin él, la entrada queda igual. */
export function separarElPin(entrada: unknown, campo = CAMPO): { readonly entrada: unknown; readonly pin: string | null } {
  if (typeof entrada !== 'object' || entrada === null || !(campo in entrada)) {
    return { entrada, pin: null };
  }
  const { [campo]: pin, ...resto } = entrada as Record<string, unknown>;
  const leido = forma.safeParse(pin);
  if (!leido.success) throw new Rechazo('ENTRADA_INVALIDA', null);
  return { entrada: resto, pin: leido.data };
}

/**
 * Quién autoriza. Lanza `Rechazo` si el PIN no sirve o si ya fueron demasiados intentos.
 *
 * No contesta 401 con un PIN malo: la sesión de quien lo pide sigue siendo buena.
 */
export async function quienAutoriza(
  pin: string,
  peticion: { readonly ambito: Ambito; readonly direccion: string; readonly correlationId: string },
  pimienta: string,
  soloElSuyo = false,
  ahora: Date = new Date(),
): Promise<Autoriza> {
  const { ambito, direccion, correlationId } = peticion;
  const { organizacionId, terminalId, identidadId } = ambito;
  const comprobado = await comprobarPin(
    { pin, organizacionId, terminalId, identidadId, direccion, correlationId },
    pimienta,
    ahora,
    // Un gerente manda en su sucursal; el dueño y el administrador, en todas.
    ({ rol, sucursalId, empleoId }) =>
      soloElSuyo
        ? empleoId === ambito.empleoId
        : esDeGerencia(rol) && (veConsolidado(rol) || sucursalId === ambito.sucursalId),
  );
  if (!comprobado.ok) {
    throw comprobado.motivo === 'espera'
      ? new Rechazo('DEMASIADOS_INTENTOS', null, {
          ...fallo('DEMASIADOS_INTENTOS'),
          datos: { esperaSegundos: comprobado.esperaSegundos },
        })
      : new Rechazo('REGLA_DE_NEGOCIO', null, {
          codigo: 'REGLA_DE_NEGOCIO',
          mensaje: soloElSuyo ? 'Ese PIN no es el tuyo.' : 'Ese PIN no autoriza esto. Pide el de gerencia.',
          datos: { regla: CODIGOS_ERROR.PIN_DE_GERENCIA_INVALIDO },
        });
  }
  await conTransaccion((tx) => repoLimite.devolverIntento(tx, comprobado.intentos));
  const { persona } = comprobado;
  return { identidadId: persona.identidadId, empleoId: persona.empleoId, rol: persona.rol };
}

/** Para lo que lleva el PIN de quien lo hace, aunque ya sea su sesión: alguien pudo tomar su aparato. */
export function exigirSuPin({ ambito, autoriza }: Pick<ContextoComando<unknown>, 'ambito' | 'autoriza'>): void {
  if (autoriza === null) {
    throw new ErrorDominio(CODIGOS_ERROR.PIN_DE_GERENCIA_REQUERIDO, 'Esto lleva tu PIN.');
  }
  if (autoriza.empleoId !== ambito.empleoId) {
    throw new ErrorDominio(CODIGOS_ERROR.PIN_DE_GERENCIA_INVALIDO, 'Ese PIN no es el tuyo.');
  }
}

/**
 * Aplica lo que dice la regla del puesto y devuelve el empleo de quien responde por lo que se hace: quien
 * puso el PIN o, si no hizo falta, quien lo hace.
 *
 * `sirve`: qué puesto puede autorizarlo, si no es cualquiera de gerencia.
 */
export function exigirPermiso(
  ctx: Pick<ContextoComando<unknown>, 'ambito' | 'autoriza'>,
  permiso: Permiso,
  sirve: (rol: string) => boolean = esDeGerencia,
): string {
  if (permiso === 'libre') return ctx.ambito.empleoId;
  if (permiso === 'no') throw new Rechazo('SIN_PERMISO', 'denegado');
  if (ctx.autoriza === null) {
    throw new ErrorDominio(
      CODIGOS_ERROR.PIN_DE_GERENCIA_REQUERIDO,
      'Esto lo autoriza gerencia con su PIN.',
    );
  }
  if (!sirve(ctx.autoriza.rol)) {
    throw new ErrorDominio(
      CODIGOS_ERROR.PIN_DE_GERENCIA_INVALIDO,
      'Ese PIN no autoriza esto: pide el de la dueña o el dueño.',
    );
  }
  return ctx.autoriza.empleoId;
}
