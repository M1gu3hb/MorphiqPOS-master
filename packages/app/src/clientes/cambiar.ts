import { CODIGOS_ERROR, ErrorDominio, type ClienteTocado } from '@morphiqpos/contracts';
import { repoClientes } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import {
  aunqueYaEste,
  clienteNoEncontrado,
  darDeAlta,
  exigirTelefonoLibre,
  LARGO_DE_LA_NOTA,
  nombreDeCliente,
  notaDeCliente,
  telefonoDeCliente,
} from './datos.ts';
import { alBorrarFicha, alCorregirFicha, alUnirFichas } from './su-tarjeta.ts';

/** Dar de alta, corregir, unir y borrar. En el rastro queda quién lo hizo y a cuál ficha; nunca el nombre ni el teléfono. */

const COMUN = { entidad: 'cliente', escribe: true } as const;

export const anadirCliente = definirComando({
  ...COMUN,
  nombre: 'cliente.anadir',
  roles: DE_GERENCIA,
  entrada: z.object({
    nombre: nombreDeCliente,
    telefono: telefonoDeCliente.default(null),
    nota: notaDeCliente.default(null),
    aunqueYaEste,
  }),
  ejecutar: async (ctx: Contexto, nuevo): Promise<ClienteTocado> => {
    const cliente = await darDeAlta(ctx, nuevo);
    ctx.auditar({ entidadId: cliente, payload: { entrada: {} } });
    return { cliente };
  },
});

/** Sólo cambia lo que viene. */
export const corregirCliente = definirComando({
  ...COMUN,
  nombre: 'cliente.corregir',
  roles: DE_GERENCIA,
  entrada: z
    .object({
      cliente: id,
      nombre: nombreDeCliente.optional(),
      telefono: telefonoDeCliente.optional(),
      nota: notaDeCliente.optional(),
      aunqueYaEste,
    })
    .refine(({ nombre, telefono, nota }) => [nombre, telefono, nota].some((uno) => uno !== undefined), 'No dice qué cambiar.'),
  ejecutar: async (ctx: Contexto, { cliente, nombre, telefono, nota, ...pedido }): Promise<ClienteTocado> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    // Antes que la ficha, como el alta: así ninguno espera al otro.
    if (telefono != null && pedido.aunqueYaEste !== true) await exigirTelefonoLibre(ctx, telefono, cliente);
    const [antes] = await repoClientes.apartar(tx, organizacionId, [cliente]);
    if (antes === undefined) throw clienteNoEncontrado();
    const cambio = {
      ...(nombre !== undefined && nombre !== antes.nombre && { nombre }),
      ...(telefono !== undefined && telefono !== antes.telefono && { telefono }),
      ...(nota !== undefined && nota !== antes.notas && { notas: nota }),
    };
    const cuales = Object.keys(cambio);
    if (cuales.length > 0) await repoClientes.corregir(tx, organizacionId, cliente, cambio, ahora);
    const tarjeta = await alCorregirFicha(ctx, antes, { ...antes, ...cambio });
    ctx.auditar({ entidadId: cliente, payload: { entrada: { cliente }, cambio: cuales, ...(tarjeta !== null && { tarjeta }) } });
    return { cliente };
  },
});

/** Dos fichas de la misma persona: las cuentas de `seVa` pasan a `queda`, con lo que a ésta le faltaba y lo de su tarjeta. */
export const unirClientes = definirComando({
  ...COMUN,
  nombre: 'cliente.unir',
  roles: DE_GERENCIA,
  entrada: z.object({ queda: id, seVa: id }),
  ejecutar: async (ctx: Contexto, { queda, seVa }): Promise<ClienteTocado> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    if (queda === seVa) throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, 'Es la misma ficha.');
    const suyas = await repoClientes.apartar(tx, organizacionId, [queda, seVa]);
    const [una, otra] = [queda, seVa].map((cual) => suyas.find((ficha) => ficha.id === cual));
    if (una === undefined || otra === undefined) throw clienteNoEncontrado();
    const notas = [...new Set([una.notas, otra.notas].filter((nota) => nota !== null))].join('. ');
    // No se recorta: lo que se perdería puede ser una alergia, y esto no se deshace.
    if (notas.length > LARGO_DE_LA_NOTA) {
      throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, 'Sus dos notas juntas no caben. Acorta una antes de unirlas.');
    }
    const cuentas = await repoClientes.pasarCuentas(tx, organizacionId, seVa, queda);
    await repoClientes.heredar(tx, organizacionId, { queda, seVa });
    await repoClientes.corregir(tx, organizacionId, queda, { notas: notas === '' ? null : notas }, ahora);
    await repoClientes.vaciar(tx, organizacionId, seVa, ahora);
    const tarjeta = await alUnirFichas(ctx, una, otra);
    ctx.auditar({ entidadId: queda, payload: { cuentas, ...(tarjeta !== null && { tarjeta }) } });
    return { cliente: queda };
  },
});

/** Se van su nombre, su teléfono y todo lo suyo, también de su tarjeta. Sus cuentas se quedan completas y sin nadie. No se deshace. */
export const borrarCliente = definirComando({
  ...COMUN,
  nombre: 'cliente.borrar',
  roles: DE_LA_DIRECCION,
  entrada: z.object({ cliente: id }),
  ejecutar: async (ctx: Contexto, { cliente }): Promise<ClienteTocado> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const [ficha] = await repoClientes.apartar(tx, organizacionId, [cliente]);
    if (ficha === undefined) throw clienteNoEncontrado();
    const cuentas = await repoClientes.soltarCuentas(tx, organizacionId, cliente);
    await repoClientes.vaciar(tx, organizacionId, cliente, ahora);
    await alBorrarFicha(ctx, ficha);
    ctx.auditar({ entidadId: cliente, payload: { cuentas } });
    return { cliente };
  },
});
