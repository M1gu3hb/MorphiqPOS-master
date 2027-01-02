import { CODIGOS_ERROR, ErrorDominio, type AparatosDelNegocio } from '@morphiqpos/contracts';
import { repoAparatos, repoCajas, repoCajasDelNegocio, repoDemostracion, repoPareja, repoSesion } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirSuPin } from '../identidad/gerencia.ts';
import { yaCambio } from '../inventario/insumos.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { aparatosEnPantalla } from './ver.ts';

/** Lo que la dueña y gerencia hacen con los aparatos de su sucursal. */

export const COMUN = {
  entidad: 'terminal',
  escribe: true,
  roles: DE_GERENCIA,
  sucursal: { aparatoId: 'terminales' },
} as const;
const cual = { aparatoId: id, version: z.int().min(1) };

export async function apartar(ctx: Contexto, aparatoId: string): Promise<repoAparatos.AparatoApartado> {
  const { tx, ambito } = ctx;
  const suyo = await repoAparatos.apartarAparato(tx, ambito.organizacionId, sucursalDe(ambito), aparatoId);
  if (suyo === null) {
    throw new ErrorDominio(CODIGOS_ERROR.TERMINAL_NO_ENCONTRADA, 'Ese aparato ya no está dado de alta.');
  }
  return suyo;
}

/** Deja libre un nombre, si quien lo tiene ya está olvidado. */
export async function pedirNombre({ tx, ambito, ahora }: Contexto, nombre: string, para: string): Promise<boolean> {
  const otro = await repoAparatos.elQueSeLlama(tx, sucursalDe(ambito), nombre, para);
  if (otro?.activa) return false;
  if (otro !== null) await repoAparatos.soltarNombre(tx, otro.id, ahora);
  return true;
}

/** La caja que se le quiere poner. No, si la tiene abierta otro aparato: ese dinero está en su cajón. */
async function exigirCaja({ tx, ambito }: Contexto, lugar: number, aparatoId: string): Promise<string> {
  const { organizacionId } = ambito;
  const sucursalId = sucursalDe(ambito);
  const cajas = await repoCajasDelNegocio.leerCajasDelNegocio(tx, organizacionId, sucursalId);
  const suya = cajas.find((una) => una.activa && una.lugar === lugar);
  if (suya === undefined) {
    throw new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_CONFLICTO, 'Esa caja ya se quitó.', { lugar });
  }
  const abierta = (await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId)).find((una) => una.lugar === lugar);
  if (abierta !== undefined && abierta.terminalId !== aparatoId) {
    throw new ErrorDominio(
      CODIGOS_ERROR.CONFIGURACION_CONFLICTO,
      `${suya.nombre} está abierta en ${abierta.aparato}.`,
      { aparato: abierta.aparato },
    );
  }
  return suya.nombre;
}

/** Le cambia el nombre, o la caja que le toca. Sólo lo que se diga. */
export const fijarAparato = definirComando({
  ...COMUN,
  nombre: 'aparato.fijar',
  entrada: z.object({
    ...cual,
    nombre: z.string().trim().min(1).max(40).optional(),
    /** El `lugar` de la caja. Nulo: ninguna. */
    lugar: z.int().min(1).max(repoCajasDelNegocio.LUGARES_DE_CAJA).nullable().optional(),
  }),
  ejecutar: async (ctx: Contexto, { aparatoId, version, nombre, lugar }): Promise<AparatosDelNegocio> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    const sucursalId = sucursalDe(ambito);
    // La sucursal primero, como al abrir una caja: dos cambios a la vez van en fila.
    await repoCajasDelNegocio.apartarCajasDelNegocio(tx, organizacionId, sucursalId);
    const antes = await apartar(ctx, aparatoId);
    if (antes.version !== version) throw yaCambio(antes.nombre, antes.version);
    if (nombre !== undefined && !(await pedirNombre(ctx, nombre, aparatoId))) {
      throw new ErrorDominio(CODIGOS_ERROR.TERMINAL_NOMBRE_REPETIDO, `Ya hay un aparato que se llama «${nombre}».`);
    }
    let caja: string | null = null;
    if (typeof lugar === 'number') {
      caja = await exigirCaja(ctx, lugar, aparatoId);
      if (lugar !== antes.lugar) await repoAparatos.soltarLugarDeCaja(tx, organizacionId, sucursalId, lugar);
    }
    await repoAparatos.cambiarAparato(tx, organizacionId, aparatoId, {
      ...(nombre !== undefined && { nombre }),
      ...(lugar !== undefined && { lugar_de_caja: lugar }),
    });
    ctx.auditar({
      entidadId: aparatoId,
      payload: {
        antes: antes.nombre,
        nombre: nombre ?? antes.nombre,
        // Sólo si cambió la caja que le toca.
        ...(lugar !== undefined && lugar !== antes.lugar && { lugarAntes: antes.lugar, lugar, caja }),
      },
    });
    return aparatosEnPantalla(ctx);
  },
});

/** El nombre de la caja que tiene abierta ese aparato, o nulo. */
async function cajaAbiertaEn({ tx, ambito }: Contexto, aparatoId: string): Promise<string | null> {
  const abiertas = await repoCajas.cajasAbiertas(tx, ambito.organizacionId, sucursalDe(ambito));
  return abiertas.find((una) => una.terminalId === aparatoId)?.nombre ?? null;
}

/**
 * Termina la sesión que tenga abierta: en su siguiente petición vuelve a la entrada. Sigue dado de alta, y si tiene una caja
 * abierta se queda abierta: contesta cuál.
 */
export const cerrarSesionDeAparato = definirComando({
  ...COMUN,
  nombre: 'aparato.cerrar_sesion',
  entrada: z.object(cual),
  ejecutar: async (ctx: Contexto, { aparatoId, version }): Promise<{ readonly cajaAbierta: string | null }> => {
    const { tx, ambito, ahora } = ctx;
    await repoDemostracion.apartarPareja(tx, ambito.organizacionId);
    const suyo = await apartar(ctx, aparatoId);
    if (suyo.version !== version) throw yaCambio(suyo.nombre, suyo.version);
    await repoSesion.revocarLasDelAparato(tx, ambito.organizacionId, aparatoId, ahora);
    // En la demostración el mismo aparato puede estar en el otro negocio: ahí también se le cierra.
    const alla = await repoPareja.aparatoDeAlla(tx, ambito.organizacionId, aparatoId);
    if (alla !== null) await repoSesion.revocarLasDelAparato(tx, alla.organizacionId, alla.terminalId, ahora);
    const cajaAbierta = await cajaAbiertaEn(ctx, aparatoId);
    ctx.auditar({ entidadId: aparatoId, payload: { nombre: suyo.nombre, cajaAbierta } });
    return { cajaAbierta };
  },
});

/** Se perdió o se vendió: su llave deja de valer. Lo que se hizo desde él no se borra. */
export const olvidarAparato = definirComando({
  ...COMUN,
  nombre: 'aparato.olvidar',
  pideGerencia: 'el_suyo',
  entrada: z.object(cual),
  ejecutar: async (ctx: Contexto, { aparatoId, version }): Promise<AparatosDelNegocio> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    exigirSuPin(ctx);
    if (aparatoId === ambito.terminalId) {
      throw new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_CONFLICTO, 'Éste es el que estás usando. Olvídalo desde otro.');
    }
    await repoDemostracion.apartarPareja(tx, organizacionId);
    // Que nadie abra una caja ahí mientras se olvida.
    await repoCajasDelNegocio.apartarCajasDelNegocio(tx, organizacionId, sucursalDe(ambito));
    const suyo = await apartar(ctx, aparatoId);
    if (suyo.version !== version) throw yaCambio(suyo.nombre, suyo.version);
    const caja = await cajaAbiertaEn(ctx, aparatoId);
    if (caja !== null) {
      throw new ErrorDominio(
        CODIGOS_ERROR.CONFIGURACION_CONFLICTO,
        `${suyo.nombre} tiene abierta ${caja}. Haz su corte, o tráela a otro aparato.`,
        { caja },
      );
    }
    // En la demostración, su llave también vale en el otro negocio: se olvida en los dos.
    const alla = await repoPareja.aparatoDeAlla(tx, organizacionId, aparatoId);
    for (const uno of [{ organizacionId, terminalId: aparatoId }, ...(alla === null ? [] : [alla])]) {
      await repoSesion.revocarLasDelAparato(tx, uno.organizacionId, uno.terminalId, ahora);
      await repoAparatos.olvidarAparato(tx, uno.organizacionId, uno.terminalId);
    }
    ctx.auditar({ entidadId: aparatoId, payload: { nombre: suyo.nombre } });
    return aparatosEnPantalla(ctx);
  },
});
