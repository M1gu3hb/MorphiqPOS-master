import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoClientes } from '@morphiqpos/data';
import { limpiarNombre, limpiarTelefono, sirveTelefono } from '@morphiqpos/domain/publico';
import { z } from 'zod';

import { textoEntrada } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';

/** Lo que se escribe de un cliente, y las dos respuestas que se repiten. Ni los errores ni el rastro dicen quién es. */

const LARGO_DEL_NOMBRE = 60;
/** Al unir dos fichas se juntan sus notas: cabe más de lo que se teclea de una vez. */
export const LARGO_DE_LA_NOTA = 1_000;

export const nombreDeCliente = z
  .string()
  .max(200)
  .transform((texto) => limpiarNombre(texto, LARGO_DEL_NOMBRE))
  .refine((nombre) => nombre !== '', 'Falta el nombre.');

/** Siempre las mismas diez cifras. En blanco: no lo dejó. */
export const telefonoDeCliente = z
  .string()
  .max(40)
  .nullable()
  .transform((crudo, ctx) => {
    if (crudo === null || crudo.trim() === '') return null;
    const telefono = limpiarTelefono(crudo);
    if (sirveTelefono(telefono)) return telefono;
    ctx.addIssue({ code: 'custom', message: 'El teléfono son diez números.' });
    return z.NEVER;
  });

export const notaDeCliente = textoEntrada(LARGO_DE_LA_NOTA)
  .nullable()
  .transform((texto) => (texto === '' ? null : texto));

/** Quien lo pide ya vio que ese teléfono es de otro cliente, y quiere las dos fichas. */
export const aunqueYaEste = z.literal(true).optional();

export const clienteNoEncontrado = () =>
  new ErrorDominio(CODIGOS_ERROR.CLIENTE_NO_ENCONTRADO, 'Ese cliente ya no está en la lista.');

interface Nuevo {
  readonly nombre: string;
  readonly telefono: string | null;
  readonly nota: string | null;
  readonly aunqueYaEste?: true | undefined;
}

/** Aparta el teléfono y dice si ya es de otro. `menos`: de quien se está corrigiendo. */
export async function exigirTelefonoLibre({ tx, ambito }: Contexto, telefono: string, menos: string | null): Promise<void> {
  await repoClientes.apartarTelefono(tx, ambito.organizacionId, telefono);
  if (!(await repoClientes.esDeOtro(tx, ambito.organizacionId, telefono, menos))) return;
  throw new ErrorDominio(CODIGOS_ERROR.CLIENTE_YA_ESTA, 'Ese teléfono ya es de otro cliente.');
}

export async function darDeAlta(ctx: Contexto, { nombre, telefono, nota, ...nuevo }: Nuevo): Promise<string> {
  if (telefono !== null && nuevo.aunqueYaEste !== true) await exigirTelefonoLibre(ctx, telefono, null);
  return repoClientes.crear(ctx.tx, ctx.ambito.organizacionId, { nombre, telefono, notas: nota }, ctx.ahora);
}
