import { CODIGOS_ERROR, ErrorDominio, type ListaDeEspera } from '@morphiqpos/contracts';
import { repoEspera } from '@morphiqpos/data';
import { exigirMesaDisponible } from '@morphiqpos/domain/sala';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { hoyEnLinea } from '../reservas/estorba.ts';
import { abrirApartada, type MesaAbierta } from './abrir.ts';
import { apartarMesas, comoDeSala, grupoDe, principalDe, type Contexto } from './apartar.ts';
import { sucursalDe } from './donde.ts';
import { DEL_PISO } from './roles.ts';

/** Quien espera mesa en la puerta: anotarlo, sentarlo o quitarlo. */

const COMUN = { entidad: 'lista_espera', roles: DEL_PISO, modulo: 'mesas' } as const;

const enLaPuerta = ({ ambito }: Contexto) => ({
  organizacionId: ambito.organizacionId,
  sucursalId: sucursalDe(ambito),
});

const yaNoEspera = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.GRUPO_YA_NO_ESPERA, mensaje);

export const verEspera = definirComando({
  ...COMUN,
  nombre: 'espera.ver',
  escribe: false,
  entrada: z.object({}),
  ejecutar: async (ctx: Contexto): Promise<ListaDeEspera> => {
    const { tx, ambito, ahora } = ctx;
    const dia = await leerAjustes(tx, ambito.organizacionId, ahora);
    const grupos = await repoEspera.leerEspera(tx, enLaPuerta(ctx), dia);
    return {
      grupos: grupos.map(({ id: grupoId, nombre, personas, llego }) => ({
        id: grupoId,
        nombre,
        personas,
        llego: llego.toISOString(),
      })),
      ahora: ahora.toISOString(),
    };
  },
});

export const anotarEnEspera = definirComando({
  ...COMUN,
  nombre: 'espera.anotar',
  escribe: true,
  entrada: z.object({
    nombre: z.string().trim().min(2).max(40),
    personas: z.number().int().min(1).max(40),
  }),
  ejecutar: async (ctx: Contexto, { nombre, personas }): Promise<{ readonly id: string }> => {
    const { tx, ambito, ahora } = ctx;
    const nuevo = await repoEspera.anotar(tx, {
      ...enLaPuerta(ctx),
      nombre,
      personas,
      empleadoId: ambito.empleoId,
      ahora,
    });
    // Cuántos son, sin el nombre: ése se queda en la lista.
    ctx.auditar({ entidadId: nuevo, payload: { entrada: null, personas } });
    return { id: nuevo };
  },
});

/**
 * Les abre la mesa y los saca de la lista, o no hace nada. No les da una que el equipo apartó: ésa ya es de alguien.
 * `aunqueReservada`: alguien la reservó en línea y se decidió sentarlos, igual que al abrirla.
 */
export const sentarDeEspera = definirComando({
  ...COMUN,
  nombre: 'espera.sentar',
  escribe: true,
  sucursal: { id: 'lista_espera', mesaId: 'mesas' },
  entrada: z.object({ id, mesaId: id, aunqueReservada: z.literal(true).optional() }),
  ejecutar: async (ctx: Contexto, { id: grupoId, mesaId, aunqueReservada }): Promise<MesaAbierta> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const enLinea = aunqueReservada === true ? undefined : await hoyEnLinea(ctx, mesaId);
    const apartado = await apartarMesas(ctx, [mesaId]);
    const { mesas, ajustes } = apartado;
    const principal = principalDe(mesas, mesaId);
    const { sucursalId } = principal;
    const grupo = await repoEspera.apartarGrupo(tx, { organizacionId, sucursalId }, ajustes, grupoId);
    if (grupo === null || grupo.estado === 'abandono') throw yaNoEspera('Ese grupo ya no está en la lista.');
    if (grupo.estado === 'sentado') throw yaNoEspera('A ese grupo ya lo sentaron.');
    for (const mesa of grupoDe(mesas, principal)) {
      if (mesa.reserva !== null) exigirMesaDisponible(comoDeSala(mesa), 0, ajustes.hoy);
    }
    const abierta = await abrirApartada(ctx, apartado, {
      mesaId,
      personas: grupo.personas,
      nombre: grupo.nombre,
      enLinea,
    });
    await repoEspera.sentar(tx, organizacionId, grupoId, {
      mesaId: abierta.mesaId,
      cuentaId: abierta.cuentaId,
      ahora,
    });
    ctx.auditar({
      entidadId: grupoId,
      payload: {
        personas: grupo.personas,
        cuentaId: abierta.cuentaId,
        mesas: abierta.mesas,
        aunqueReservada,
        atiendeId: abierta.atiendeId,
        esperaronMinutos: Math.floor((ahora.getTime() - grupo.llego.getTime()) / 60_000),
      },
    });
    return { cuentaId: abierta.cuentaId, mesaId: abierta.mesaId };
  },
});

/** Se fueron. `regresar` deshace eso, o haberlos sentado si ya se soltó su mesa, y conservan su lugar. */
export const quitarDeEspera = definirComando({
  ...COMUN,
  nombre: 'espera.quitar',
  escribe: true,
  sucursal: { id: 'lista_espera' },
  entrada: z.object({ id, regresar: z.boolean().default(false) }),
  ejecutar: async (ctx: Contexto, { id: grupoId, regresar }): Promise<{ readonly id: string }> => {
    const { tx, ambito, ahora } = ctx;
    const dia = await leerAjustes(tx, ambito.organizacionId, ahora);
    const grupo = await repoEspera.apartarGrupo(tx, enLaPuerta(ctx), dia, grupoId);
    if (grupo === null) throw yaNoEspera('Ese grupo ya no está en la lista.');
    if (grupo.enMesa) throw yaNoEspera('A ese grupo ya lo sentaron.');
    const espera = grupo.estado === 'esperando' || grupo.estado === 'avisado';
    const yaEstaba = regresar === espera;
    if (!yaEstaba) await repoEspera.cambiarEspera(tx, ambito.organizacionId, grupoId, regresar);
    ctx.auditar({
      entidadId: grupoId,
      payload: { personas: grupo.personas, regresar, yaEstaba },
    });
    return { id: grupoId };
  },
});
