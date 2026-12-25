import {
  MEDIDAS_DE_CODIGO,
  type CodigosDeMesas,
  type DisenoDeCodigo,
  type TandaDeCodigos,
} from '@morphiqpos/contracts';
import { repoAjustes, repoCodigos } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { Rechazo } from '../fallos.ts';
import { apartarMesas, type Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import {
  alCambiar,
  comoAjuste,
  historialGuardado,
  partesDistintas,
  sinHuecos,
  type Historial,
} from '../por-partes.ts';
import { exigirQueNoChoque } from '../quien-cambio.ts';
import { hexEntrada } from './aspecto.ts';
import { FORMA_DEL_CODIGO } from './entrada.ts';
import { sacarDeLaMesa } from './sacar.ts';

/**
 * Los códigos de las mesas. El código no dice qué mesa es: lleva su llave, y por eso renombrarla o moverla no rompe lo
 * impreso. La llave no da permisos: sólo dice en qué mesa se está.
 */

const CLAVE_CODIGOS = 'codigos_de_mesas';

const disenoEntrada = z.strictObject({
  color: hexEntrada,
  punto: z.enum(['cuadro', 'redondo']),
  logo: z.boolean(),
  negocio: z.boolean(),
  escanea: z.boolean(),
  mide: z.literal(MEDIDAS_DE_CODIGO),
});
const DE_FABRICA: DisenoDeCodigo = {
  color: '#15141d',
  punto: 'cuadro',
  logo: false,
  negocio: true,
  escanea: true,
  mide: 6,
};
const guardado = z.object({
  [CLAVE_CODIGOS]: z.object({ diseno: disenoEntrada.catch(DE_FABRICA), cambios: historialGuardado }),
});

function disenoGuardado(valores: unknown): { readonly diseno: DisenoDeCodigo; readonly historial: Historial } {
  const leido = guardado.safeParse(valores);
  if (!leido.success) return { diseno: DE_FABRICA, historial: historialGuardado.parse(undefined) };
  const { diseno, cambios } = leido.data[CLAVE_CODIGOS];
  return { diseno, historial: cambios };
}

const donde = ({ ambito }: Contexto): repoCodigos.Donde => ({
  organizacionId: ambito.organizacionId,
  sucursalId: sucursalDe(ambito),
});

async function enPantalla(ctx: Contexto): Promise<CodigosDeMesas> {
  const valores = await repoAjustes.verValores(ctx.tx, ctx.ambito.organizacionId);
  const { diseno, historial } = disenoGuardado(valores);
  return { ...(await repoCodigos.leerCodigos(ctx.tx, donde(ctx))), diseno, version: historial.version };
}

const comun = { roles: DE_LA_DIRECCION, modulo: 'portal_qr' } as const;

export const verCodigos = definirComando({
  ...comun,
  nombre: 'portal.ver_codigos',
  entidad: 'mesa',
  escribe: false,
  entrada: z.object({}),
  ejecutar: enPantalla,
});

/** Por campo, como el portal. Un color claro no se rechaza: al pintarlo se oscurece hasta que se lea. */
export const fijarDisenoDeCodigos = definirComando({
  ...comun,
  nombre: 'portal.fijar_diseno_de_codigos',
  entidad: 'configuracion',
  escribe: true,
  entrada: z.strictObject({
    version: z.number().int().min(0),
    diseno: disenoEntrada.partial().refine((cambio) => Object.keys(cambio).length > 0),
  }),
  ejecutar: async (ctx: Contexto, { version, diseno: cambia }): Promise<CodigosDeMesas> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { diseno: antes, historial } = disenoGuardado(await repoAjustes.apartarValores(tx, organizacionId));
    const queda = { ...antes, ...sinHuecos(cambia) };
    const partes = partesDistintas(antes, cambia);
    await exigirQueNoChoque(tx, organizacionId, historial, version, partes);
    if (partes.length > 0) {
      const cambios = alCambiar(historial, partes, { de: ambito.empleoId, cuando: ahora.toISOString() });
      await repoAjustes.guardarAjustes(tx, organizacionId, {
        [CLAVE_CODIGOS]: comoAjuste({ diseno: queda, cambios }),
      });
    }
    ctx.auditar({ entidadId: organizacionId, payload: { partes, antes, despues: queda } });
    return enPantalla(ctx);
  },
});

const noSePudo = (mensaje: string) =>
  new Rechazo('CONFLICTO_ESTADO', 'conflicto', { codigo: 'CONFLICTO_ESTADO', mensaje });

const deUnaMesa = {
  ...comun,
  entidad: 'mesa',
  escribe: true,
  sucursal: { mesaId: 'mesas' },
  /** `llave` es la que se vio. */
  entrada: z.object({ mesaId: id, llave: z.string().max(64) }),
} as const;

/**
 * Otra llave. La de antes deja de abrir en ese instante y los teléfonos salen de la mesa, como en `sacarTelefonos`: quien esté
 * ahí lee el código nuevo.
 */
export const cambiarCodigo = definirComando({
  ...deUnaMesa,
  nombre: 'portal.cambiar_codigo',
  ejecutar: async (ctx: Contexto, { mesaId, llave }): Promise<CodigosDeMesas> => {
    const { tx, ambito } = ctx;
    const apartado = await apartarMesas(ctx, [mesaId]);
    if (!(await repoCodigos.cambiarLlave(tx, ambito.organizacionId, mesaId, llave))) {
      throw noSePudo('El código de esa mesa ya cambió. Míralo como quedó.');
    }
    const salieron = await sacarDeLaMesa(ctx, apartado, mesaId);
    ctx.auditar({ entidadId: mesaId, payload: { salieron } });
    return enPantalla(ctx);
  },
});

/** Deshacer el cambio, mientras el nuevo no se haya impreso ni usado: si no, dejaría de abrir el papel de alguien. */
export const regresarCodigo = definirComando({
  ...deUnaMesa,
  nombre: 'portal.regresar_codigo',
  ejecutar: async (ctx: Contexto, { mesaId, llave }): Promise<CodigosDeMesas> => {
    const { tx, ambito } = ctx;
    if (!(await repoCodigos.regresarLlave(tx, ambito.organizacionId, mesaId, llave))) {
      throw noSePudo('El código nuevo ya se imprimió o ya lo usaron, así que se queda.');
    }
    ctx.auditar({ entidadId: mesaId, payload: {} });
    return enPantalla(ctx);
  },
});

/** Salieron de la impresora, con lo que decía cada papel: entre que se mandó y salió, alguien pudo cambiarlo. */
export const anotarImpresos = definirComando({
  ...comun,
  nombre: 'portal.anotar_impresos',
  entidad: 'mesa',
  escribe: true,
  sucursal: { 'papeles[].mesaId': 'mesas' },
  entrada: z.object({
    papeles: z
      .array(
        z.strictObject({
          mesaId: id,
          llave: z.string().regex(FORMA_DEL_CODIGO),
          nombre: z.string().trim().min(1).max(60),
        }),
      )
      .min(1)
      .max(500)
      .refine((papeles) => new Set(papeles.map(({ mesaId }) => mesaId)).size === papeles.length),
    diseno: disenoEntrada,
  }),
  ejecutar: async (ctx: Contexto, { papeles, diseno }): Promise<TandaDeCodigos> => {
    const { tx, ambito } = ctx;
    const tanda = await repoCodigos.anotarTanda(tx, donde(ctx), ambito.empleoId, papeles, diseno);
    if (tanda === null) throw new Rechazo('NO_ENCONTRADO', 'rechazado');
    ctx.auditar({ entidadId: tanda, payload: { mesas: papeles.map(({ mesaId }) => mesaId), diseno } });
    return { tanda, codigos: await enPantalla(ctx) };
  },
});

/** Al final no salieron: vuelve a valer lo que estaba impreso antes. */
export const noSalieron = definirComando({
  ...comun,
  nombre: 'portal.no_salieron',
  entidad: 'mesa',
  escribe: true,
  entrada: z.object({ tanda: id }),
  ejecutar: async (ctx: Contexto, { tanda }): Promise<CodigosDeMesas> => {
    if (!(await repoCodigos.anularTanda(ctx.tx, donde(ctx), tanda, ctx.ahora))) {
      throw new Rechazo('NO_ENCONTRADO', 'rechazado');
    }
    ctx.auditar({ entidadId: tanda, payload: {} });
    return enPantalla(ctx);
  },
});
