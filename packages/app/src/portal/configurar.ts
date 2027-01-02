import {
  CODIGOS_ERROR,
  ErrorDominio,
  type AspectoDelPortal,
  type PortalDelNegocio,
} from '@morphiqpos/contracts';
import { repoAjustes, repoPortalCarta } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPortada } from '../imagenes/usar.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { alCambiar, comoAjuste, partesDistintas, sinHuecos } from '../por-partes.ts';
import { exigirQueNoChoque, quienCambio } from '../quien-cambio.ts';
import {
  CLAVE_PORTAL,
  guardaDiasEntrada,
  portalGuardado,
  type PortalGuardado,
} from './ajustes-guardados.ts';
import { guardadoEntrada, hexEntrada } from './aspecto.ts';

/** «Portal QR» en la configuración: encenderlo, qué se puede y cómo se ve. Lo mismo que lee el teléfono. */

async function enPantalla(
  { tx, ambito, ahora }: Contexto,
  { puede, aspecto, guardaDias, historial }: PortalGuardado,
): Promise<PortalDelNegocio> {
  const { organizacionId } = ambito;
  const { venta } = await leerAjustes(tx, organizacionId, ahora);
  return {
    ...aspecto,
    puede: { ...puede, porcentajes: venta.propina.sugeridas },
    secciones: await repoPortalCarta.contarSecciones(tx, organizacionId),
    guardaDias,
    cambio: await quienCambio(tx, organizacionId, historial),
    version: historial.version,
  };
}

export const verPortal = definirComando({
  nombre: 'portal.ver_ajustes',
  entidad: 'configuracion',
  escribe: false,
  roles: DE_LA_DIRECCION,
  modulo: 'portal_qr',
  entrada: z.object({}),
  ejecutar: async (ctx: Contexto): Promise<PortalDelNegocio> => {
    const valores = await repoAjustes.verValores(ctx.tx, ctx.ambito.organizacionId);
    return enPantalla(ctx, portalGuardado(valores));
  },
});

const algo = (cambio: object) => Object.keys(cambio).length > 0;

/** Los colores como quedan: nulo quita el de esa sección. */
const conColores = (
  hay: AspectoDelPortal['colores'],
  cambian: Readonly<Record<string, AspectoDelPortal['colores'][string] | null>>,
): AspectoDelPortal['colores'] =>
  Object.fromEntries(
    Object.entries({ ...hay, ...cambian }).flatMap(([seccion, hex]) => (hex === null ? [] : [[seccion, hex]])),
  );

/**
 * Cambia sólo lo que viene. Vale desde ese momento, también para los teléfonos que ya están abiertos: lo reciben en su
 * siguiente consulta. Apagarlo no pierde lo pedido: se queda por enviar en su comanda.
 */
export const fijarPortal = definirComando({
  nombre: 'portal.fijar_ajustes',
  entidad: 'configuracion',
  escribe: true,
  roles: DE_LA_DIRECCION,
  modulo: 'portal_qr',
  entrada: z
    .strictObject({
      version: z.number().int().min(0),
      guardado: guardadoEntrada.optional(),
      puede: z
        .strictObject({
          encendido: z.boolean(),
          pide: z.boolean(),
          llamar: z.boolean(),
          cuenta: z.boolean(),
          propina: z.boolean(),
          confirma: z.enum(['mesero', 'mesa']),
        })
        .partial()
        .refine(algo)
        .optional(),
      colores: z.record(id, hexEntrada.nullable()).refine(algo).optional(),
      guardaDias: guardaDiasEntrada.optional(),
    })
    .refine(({ version: _, ...cambio }) => Object.values(cambio).some((valor) => valor !== undefined)),
  ejecutar: async (
    ctx: Contexto,
    { version, guardado, puede = {}, colores = {}, guardaDias },
  ): Promise<PortalDelNegocio> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    // Los aparta: dos personas cambiándolos a la vez van en fila.
    const antes = portalGuardado(await repoAjustes.apartarValores(tx, organizacionId));
    const cambia = sinHuecos(puede);
    const queda = {
      puede: { ...antes.puede, ...cambia },
      aspecto: {
        guardado: guardado ?? antes.aspecto.guardado,
        colores: conColores(antes.aspecto.colores, colores),
      },
      guardaDias: guardaDias ?? antes.guardaDias,
    };
    const partes = [
      ...partesDistintas(antes.puede, cambia),
      ...partesDistintas(antes.aspecto, { guardado: queda.aspecto.guardado }),
      ...partesDistintas(antes, { guardaDias: queda.guardaDias }),
      ...Object.keys(colores)
        .filter((cual) => antes.aspecto.colores[cual] !== queda.aspecto.colores[cual])
        .map((seccion) => `color:${seccion}`),
    ];
    await exigirQueNoChoque(tx, organizacionId, antes.historial, version, partes);
    await exigirPortada(ctx, guardado, antes.aspecto.guardado);
    if (partes.includes('encendido') && queda.puede.encendido) await exigirCarta(ctx);

    const historial =
      partes.length === 0
        ? antes.historial
        : alCambiar(antes.historial, partes, { de: ambito.empleoId, cuando: ahora.toISOString() });
    const enElDocumento = ({ puede: hace, aspecto, guardaDias: dias }: Omit<PortalGuardado, 'historial'>) => ({
      ...hace,
      ...aspecto,
      guardaDias: dias,
    });
    await repoAjustes.guardarAjustes(tx, organizacionId, {
      [CLAVE_PORTAL]: comoAjuste({ ...enElDocumento(queda), cambios: historial }),
    });
    ctx.auditar({
      entidadId: organizacionId,
      payload: {
        partes,
        antes: enElDocumento(antes),
        despues: enElDocumento(queda),
      },
    });
    return enPantalla(ctx, { ...queda, historial });
  },
});

async function exigirCarta({ tx, ambito }: Contexto): Promise<void> {
  if ((await repoPortalCarta.contarSecciones(tx, ambito.organizacionId)).length > 0) return;
  throw new ErrorDominio(
    CODIGOS_ERROR.PORTAL_SIN_CARTA,
    'Todavía no hay platillos a la venta que enseñar. Agrega uno y enciéndelo.',
  );
}
