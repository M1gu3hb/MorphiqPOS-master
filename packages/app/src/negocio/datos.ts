import { ANCHOS_DE_PAPEL, LARGOS_DEL_NEGOCIO, ROLES, type NegocioEnPantalla } from '@morphiqpos/contracts';
import { repoAjustes, repoNegocio, repoReservasEnLinea } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { ajustesEn, texto } from '../reservas/ajustes.ts';

/**
 * Cómo se llama el negocio, dónde está y qué dice su ticket. El nombre es del negocio; la dirección y el teléfono, de la sucursal,
 * que es de donde los toman las páginas de los clientes. Lo del papel usa las claves que ya conocía el motor viejo.
 */

const DE_FABRICA = { mensaje: '¡Gracias por tu visita!', anchoMm: 80 } as const;

const delPapel = z.object({
  mensaje_ticket: z.string().trim().min(1).catch(DE_FABRICA.mensaje),
  ancho_papel_ticket: z.literal(ANCHOS_DE_PAPEL).catch(DE_FABRICA.anchoMm),
});
/** Una dirección general, de cuando no había una por sucursal. Vale mientras la sucursal no tenga la suya. */
const deAntes = z.object({ direccion: z.string().nullable().catch(null), telefono: z.string().nullable().catch(null) });

const limpio = (valor: string | null) => (valor === null || valor.trim() === '' ? null : valor.trim());

async function leerNegocio({ tx, ambito }: Contexto): Promise<NegocioEnPantalla> {
  const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
  const { nombre, direccion, telefono } = await repoNegocio.leerSenas(tx, donde);
  const valores = (await repoAjustes.verValores(tx, donde.organizacionId)) ?? {};
  const [papel, general] = [delPapel.parse(valores), deAntes.parse(valores)];
  const reservas = await repoReservasEnLinea.leerAjustes(tx, donde);
  const { semana, cerrados } = ajustesEn(reservas?.ajustes);
  return {
    nombre,
    direccion: limpio(direccion) ?? limpio(general.direccion),
    telefono: limpio(telefono) ?? limpio(general.telefono),
    papel: { mensaje: papel.mensaje_ticket, anchoMm: papel.ancho_papel_ticket },
    horario: reservas === null ? null : { semana, cerrados, version: reservas.version },
  };
}

/** Lo leen todos: va en los papeles que imprime cualquiera. */
export const verNegocio = definirComando({
  nombre: 'negocio.ver',
  entidad: 'organizacion',
  escribe: false,
  roles: ROLES,
  entrada: z.object({}),
  ejecutar: (ctx: Contexto): Promise<NegocioEnPantalla> => leerNegocio(ctx),
});

const { nombre, direccion, telefono, mensaje } = LARGOS_DEL_NEGOCIO;
const entrada = z
  .strictObject({
    nombre: texto(nombre).min(1).optional(),
    direccion: texto(direccion).optional(),
    telefono: texto(telefono).optional(),
    papel: z.strictObject({ mensaje: texto(mensaje).optional(), anchoMm: z.literal(ANCHOS_DE_PAPEL).optional() }).optional(),
  })
  .refine(({ papel, ...lo }) => Object.keys({ ...lo, ...papel }).length > 0, 'No dice qué cambia.');

/** Sólo cambia lo que viene. Un texto vacío lo quita. */
export const guardarNegocio = definirComando({
  nombre: 'negocio.guardar',
  entidad: 'organizacion',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada,
  ejecutar: async (ctx: Contexto, { papel = {}, ...lo }): Promise<NegocioEnPantalla> => {
    const { tx, ambito, auditar } = ctx;
    const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
    // En fila con los demás que cambian los ajustes del negocio.
    const valores = z.record(z.string(), z.unknown()).catch({}).parse(await repoAjustes.apartarValores(tx, donde.organizacionId));

    if (lo.nombre !== undefined) await repoNegocio.ponerNombre(tx, donde.organizacionId, lo.nombre);
    const senas = {
      ...(lo.direccion !== undefined && { direccion: limpio(lo.direccion) }),
      ...(lo.telefono !== undefined && { telefono: limpio(lo.telefono) }),
    };
    await repoNegocio.ponerSenas(tx, donde, senas);
    const ajustes = {
      // La general la sigue imprimiendo el motor viejo: si la hay, dice lo mismo.
      ...Object.fromEntries(Object.entries(senas).filter(([clave]) => clave in valores)),
      ...(papel.mensaje !== undefined && { mensaje_ticket: limpio(papel.mensaje) }),
      ...(papel.anchoMm !== undefined && { ancho_papel_ticket: papel.anchoMm }),
    };
    if (Object.keys(ajustes).length > 0) await repoAjustes.guardarAjustes(tx, donde.organizacionId, ajustes);

    auditar({ entidadId: donde.organizacionId, payload: { cambio: Object.keys({ ...lo, ...papel }) } });
    return leerNegocio(ctx);
  },
});
