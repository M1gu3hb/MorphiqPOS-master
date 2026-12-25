import {
  CODIGOS_ERROR,
  ErrorDominio,
  ROLES,
  type CodigoParaTelefono,
  type TelefonoDeCocina,
} from '@morphiqpos/contracts';
import { repoEstaciones, repoTelefonosDeCocina as repoTelefonos } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { Rechazo } from '../fallos.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { nuevaLlave } from '../portal/llave.ts';

/** Conectar el teléfono de alguien como pantalla de una estación. Lo que ese teléfono puede hacer está en `telefono.ts`. */

const CINCO_MINUTOS_MS = 5 * 60_000;

const comun = {
  entidad: 'telefono_de_cocina',
  /** Gerencia, o quien cocina en esa estación. */
  roles: ROLES.filter((rol) => rol === 'cocina' || esDeGerencia(rol)),
  modulo: 'cocina',
} as const;

async function exigirSuEstacion({ tx, ambito }: Contexto, estacionId: string): Promise<void> {
  if (ambito.rol !== 'cocina') return;
  const suya = await repoTelefonos.estacionDeQuienCocina(tx, ambito.organizacionId, ambito.empleoId);
  if (suya === null || suya === estacionId) return;
  throw new ErrorDominio(CODIGOS_ERROR.ESTACION_AJENA, 'Sólo puedes conectar un teléfono a tu estación.');
}

async function conectados({ tx, ambito, ahora }: Contexto): Promise<readonly TelefonoDeCocina[]> {
  const { hoy } = await leerAjustes(tx, ambito.organizacionId, ahora);
  return repoTelefonos.leerConectados(tx, ambito.organizacionId, sucursalDe(ambito), hoy);
}

export const verTelefonos = definirComando({
  ...comun,
  nombre: 'cocina.ver_telefonos',
  escribe: false,
  entrada: z.object({}),
  ejecutar: async (ctx: Contexto) => ({ conectados: await conectados(ctx) }),
});

/** Un código de un solo uso, para pintarlo. Conectar otro no saca al que ya estaba. */
export const conectarTelefono = definirComando({
  ...comun,
  nombre: 'cocina.conectar_telefono',
  escribe: true,
  entrada: z.object({ estacionId: id }),
  ejecutar: async (ctx: Contexto, { estacionId }): Promise<CodigoParaTelefono> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId: empleadoId } = ambito;
    const estaciones = await repoEstaciones.leerEstaciones(tx, organizacionId);
    if (!estaciones.some((una) => una.id === estacionId)) {
      throw new ErrorDominio(CODIGOS_ERROR.ESTACION_NO_ENCONTRADA, 'Esa estación ya no está.');
    }
    await exigirSuEstacion(ctx, estacionId);
    const { llave, huella } = nuevaLlave();
    const venceEn = new Date(ahora.getTime() + CINCO_MINUTOS_MS);
    const telefonoId = await repoTelefonos.guardarCodigo(tx, {
      organizacionId,
      sucursalId: sucursalDe(ambito),
      estacionId,
      huella,
      venceEn,
      empleadoId,
      ahora,
    });
    ctx.auditar({ entidadId: telefonoId, payload: { estacionId } });
    return { llave, venceEn: venceEn.toISOString(), conectados: await conectados(ctx) };
  },
});

/** Deja de ver en su siguiente consulta. Repetirlo no hace nada. */
export const desconectarTelefono = definirComando({
  ...comun,
  nombre: 'cocina.desconectar_telefono',
  escribe: true,
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: telefonoId }) => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const estacionId = await repoTelefonos.estacionDelTelefono(tx, organizacionId, sucursalId, telefonoId);
    if (estacionId === null) throw new Rechazo('NO_ENCONTRADO', null);
    await exigirSuEstacion(ctx, estacionId);
    await repoTelefonos.desconectar(tx, organizacionId, sucursalId, telefonoId, ahora);
    ctx.auditar({ entidadId: telefonoId, payload: { estacionId } });
    return { conectados: await conectados(ctx) };
  },
});
