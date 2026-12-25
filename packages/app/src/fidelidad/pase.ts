import type { PaseDelTicket } from '@morphiqpos/contracts';
import { repoCuentas, repoFidelidad, type Transaccion } from '@morphiqpos/data';
import { TOPES } from '@morphiqpos/domain/fidelidad';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { Rechazo } from '../fallos.ts';
import type { Ruta } from '../http/puerta.ts';
import { rutaDeComando } from '../http/ruta.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { esLaMisma, huellaDe } from '../publico/llaves.ts';
import { noSuma } from './no-suma.ts';
import { leerPrograma } from './programa.ts';

/**
 * El código impreso en el ticket: dice qué cuenta es y va firmado, así que nadie hace el de otra. Si esa cuenta ya sumó,
 * no está pagada o tiene más de tres días, se ve al usarlo. Queda quién lo sacó.
 */
const LARGO = 32;
const firmaDe = (secreto: string, organizacionId: string, cuenta: string) =>
  huellaDe(secreto, 'ticket', organizacionId, cuenta).slice(0, LARGO);

export function paseDe(secreto: string, organizacionId: string, cuentaId: string): string {
  const cuenta = cuentaId.replaceAll('-', '').toLowerCase();
  return Buffer.from(cuenta + firmaDe(secreto, organizacionId, cuenta), 'hex').toString('base64url');
}

/** De qué cuenta es. Nulo: no lo hicimos aquí. */
export function cuentaDelPase(secreto: string, organizacionId: string, pase: string): string | null {
  const crudo = Buffer.from(pase, 'base64url').toString('hex');
  const [cuenta, firma] = [crudo.slice(0, LARGO), crudo.slice(LARGO)];
  if (cuenta.length !== LARGO || !esLaMisma(firma, firmaDe(secreto, organizacionId, cuenta))) return null;
  return cuenta.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** La cuenta de ese ticket, si todavía se puede sumar. */
export async function cuentaPorSumarDelPase(
  tx: Transaccion,
  { secreto, organizacionId, ahora }: { readonly secreto: string; readonly organizacionId: string; readonly ahora: Date },
  pase: string,
): Promise<string | null> {
  const cuentaId = cuentaDelPase(secreto, organizacionId, pase);
  if (cuentaId === null) return null;
  const [cuenta] = await repoFidelidad.cuentasPagadas(tx, organizacionId, { cuentaId });
  const sirve =
    cuenta !== undefined && !cuenta.usada && ahora.getTime() - cuenta.cuando.getTime() <= TOPES.cuentaVieja;
  return sirve ? cuentaId : null;
}

export const hacerPase = (secreto: string | null) =>
  definirComando({
    nombre: 'fidelidad.pase',
    entidad: 'orden',
    escribe: true,
    roles: DEL_PISO,
    sucursal: { cuentaId: 'ordenes' },
    entrada: z.object({ cuentaId: id }),
    ejecutar: async (ctx: Contexto, { cuentaId }): Promise<PaseDelTicket> => {
      const { tx, ambito, ahora } = ctx;
      const { organizacionId, empleoId: empleadoId } = ambito;
      const { programa } = await leerPrograma(tx, organizacionId);
      if (!programa.encendido || secreto === null) throw noSuma('apagado');
      const [cuenta] = await repoCuentas.apartarCuentas(tx, organizacionId, [cuentaId]);
      if (cuenta === undefined) throw new Rechazo('NO_ENCONTRADO', null);
      await repoFidelidad.anotarPase(tx, { organizacionId, cuentaId, empleadoId, ahora });
      ctx.auditar({ entidadId: cuentaId, payload: {} });
      return { pase: paseDe(secreto, organizacionId, cuentaId) };
    },
  });

export const rutaHacerPase: Ruta = (llamada) => rutaDeComando(hacerPase(llamada.entorno.secretoDeClientes))(llamada);
