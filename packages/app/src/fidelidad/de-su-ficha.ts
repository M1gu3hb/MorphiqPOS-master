import type { TarjetaHecha } from '@morphiqpos/contracts';
import { repoClientes, repoFidelidad } from '@morphiqpos/data';
import { limpiarNombre, limpiarTelefono, sirveTelefono } from '@morphiqpos/domain/publico';
import { z } from 'zod';

import { clienteNoEncontrado, darDeAlta, nombreDeCliente, telefonoDeCliente } from '../clientes/datos.ts';
import { altaConTelefono } from '../clientes/telefonos-de-nadie.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import type { QuienMueve } from './en-la-mano.ts';
import { nuevaLlave } from './llave.ts';
import { noSuma } from './no-suma.ts';
import { leerPrograma } from './programa.ts';

/**
 * La ficha de un cliente y su tarjeta son la misma persona, y lo que las une es su teléfono. La tarjeta se hace sola: no
 * se le vuelve a preguntar nada a quien ya está en Clientes.
 */

const LARGO_EN_LA_TARJETA = 40;

export const nombreEnLaTarjeta = (nombre: string): string => limpiarNombre(nombre, LARGO_EN_LA_TARJETA);

/** Las diez cifras de su ficha, o nulo si no dejó uno que sirva. */
export function telefonoDeSuFicha(telefono: string | null): string | null {
  const cifras = limpiarTelefono(telefono ?? '');
  return sirveTelefono(cifras) ? cifras : null;
}

/** La de ese cliente; si no tenía, se le hace. Nulo: no dejó teléfono. Dos a la vez hacen una. */
export async function tarjetaDeSuFicha(
  { tx, ambito, ahora }: QuienMueve,
  ficha: { readonly nombre: string; readonly telefono: string | null },
): Promise<string | null> {
  const { organizacionId } = ambito;
  const telefono = telefonoDeSuFicha(ficha.telefono);
  if (telefono === null) return null;
  const suya = await repoFidelidad.leerDelTelefono(tx, organizacionId, telefono);
  if (suya !== null) return suya.id;
  const nombre = nombreEnLaTarjeta(ficha.nombre) || 'Cliente';
  const datos = { llave: nuevaLlave(), nombre, telefono, aviso: null, ahora };
  const hecha = await repoFidelidad.crearTarjeta(tx, organizacionId, datos);
  return hecha ?? (await repoFidelidad.leerDelTelefono(tx, organizacionId, telefono))?.id ?? null;
}

/** Alguien que ya está en Clientes, o quien viene por primera vez y deja su nombre y su teléfono. */
const DE_QUIEN = z.union([
  z.strictObject({ cliente: id }),
  z.strictObject({ nombre: nombreDeCliente, telefono: telefonoDeCliente }),
]);

async function suFicha(ctx: Contexto, de: z.output<typeof DE_QUIEN>) {
  if ('cliente' in de) {
    const [ficha] = await repoClientes.apartar(ctx.tx, ctx.ambito.organizacionId, [de.cliente]);
    if (ficha === undefined) throw clienteNoEncontrado();
    return ficha;
  }
  if (de.telefono === null) throw noSuma('sin-telefono');
  await altaConTelefono(ctx, () => darDeAlta(ctx, { ...de, nota: null }));
  return de;
}

/** La tarjeta de un cliente. Si es nuevo, queda también en Clientes: es una sola persona. Repetirlo contesta la misma. */
export const hacerTarjeta = definirComando({
  nombre: 'fidelidad.hacer',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DEL_PISO,
  tope: { intentos: 30, ventanaSegundos: 60 },
  entrada: DE_QUIEN,
  ejecutar: async (ctx: Contexto, de): Promise<TarjetaHecha> => {
    const { tx, ambito } = ctx;
    if (!(await leerPrograma(tx, ambito.organizacionId)).programa.encendido) throw noSuma('apagado');
    const tarjeta = await tarjetaDeSuFicha(ctx, await suFicha(ctx, de));
    if (tarjeta === null) throw noSuma('sin-telefono');
    // Sin lo que se escribió: su nombre no se queda en el rastro cuando se borre su ficha.
    const cliente = 'cliente' in de ? de.cliente : null;
    ctx.auditar({ entidadId: tarjeta, payload: { entrada: cliente === null ? {} : { cliente }, clienteNuevo: cliente === null } });
    return { tarjeta };
  },
});
