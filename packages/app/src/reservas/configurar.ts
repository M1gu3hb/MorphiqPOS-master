import type { AjustesDeReservasGuardados, TelefonoBloqueado } from '@morphiqpos/contracts';
import { repoPublico, repoReservasEnLinea } from '@morphiqpos/data';
import { pideDinero } from '@morphiqpos/domain/reservas';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { Rechazo } from '../fallos.ts';
import type { Entorno } from '../entorno.ts';
import { exigirPortada } from '../imagenes/usar.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import type { Proveedores } from '../publico/proveedores.ts';
import { ajustesEntrada } from './ajustes.ts';
import { leerCasa, type Casa } from './casa.ts';
import { noReserva } from './no-se-puede.ts';
import { seComprueba } from './quien.ts';

/** Cómo reserva la gente en esta sucursal, y si su página está abierta. Nada de esto le cambia a quien ya reservó. */

const COMUN = { entidad: 'reservas_ajustes', escribe: true, modulo: 'mesas' } as const;

export const casaDe = ({ tx, ambito, ahora }: Contexto): Promise<Casa> =>
  leerCasa(tx, { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) }, ahora);

/** Dónde se abren las páginas de los clientes. Nulo: todavía en ningún lado. */
export type DondeSeAbre = string | null;
export const dondeSeAbre = ({ reservasAbiertas, origenDeClientes }: Entorno): DondeSeAbre => (reservasAbiertas ? origenDeClientes : null);

export const verAjustesDeReservas = (abre: DondeSeAbre, proveedores: Proveedores) => definirComando({
  nombre: 'reservas.ajustes',
  entidad: 'reservas_ajustes',
  escribe: false,
  roles: DE_GERENCIA,
  modulo: 'mesas',
  entrada: z.object({}),
  ejecutar: async (ctx: Contexto): Promise<AjustesDeReservasGuardados> => {
    const { ajustes, version, estado, donde } = await casaDe(ctx);
    const enlace = await repoPublico.leerEnlace(ctx.tx, donde.organizacionId, donde.sucursalId);
    const direccion = abre === null || enlace === null ? null : `${abre}/r/${enlace}`;
    return { ajustes, version, estado, enlace, direccion, cobra: proveedores.cobrar !== null, comprueba: seComprueba(proveedores) };
  },
});

/** Sobre la versión que se vio. */
export async function guardar({ tx, ambito, ahora }: Contexto, { donde }: Casa, ajustes: Casa['ajustes'], version: number): Promise<number> {
  const queda = await repoReservasEnLinea.guardarAjustes(tx, donde, { ajustes, version, empleadoId: ambito.empleoId, ahora });
  if (queda !== null) return queda;
  throw new Rechazo('CONFLICTO_ESTADO', 'conflicto', {
    codigo: 'CONFLICTO_ESTADO',
    mensaje: 'Alguien más cambió cómo se reserva. Míralo antes de guardar lo tuyo.',
  });
}

/** Las que dependen de con quién se contrató, y de que la página tenga dónde abrirse. */
export const configurarCon = ({ cobrar }: Proveedores, abre: DondeSeAbre) => ({
  guardarAjustes: definirComando({
    ...COMUN,
    nombre: 'reservas.guardar_ajustes',
    roles: DE_LA_DIRECCION,
    entrada: z.object({ ajustes: ajustesEntrada, version: z.number().int().min(0) }),
    ejecutar: async (ctx: Contexto, { ajustes, version }): Promise<{ readonly version: number }> => {
      const casa = await casaDe(ctx);
      if (casa.estado === 'publicada' && pideDinero(ajustes) && cobrar === null) throw noReserva('sin-cobro');
      await exigirPortada(ctx, ajustes.cara, casa.ajustes.cara);
      const queda = await guardar(ctx, casa, ajustes, version);
      const cambio = Object.entries(ajustes).flatMap(([cual, valor]) =>
        JSON.stringify(valor) === JSON.stringify(casa.ajustes[cual as keyof typeof ajustes]) ? [] : [cual],
      );
      ctx.auditar({ entidadId: casa.donde.sucursalId, payload: { version: queda, cambio } });
      return { version: queda };
    },
  }),

  publicar: definirComando({
    ...COMUN,
    nombre: 'reservas.publicar',
    roles: DE_LA_DIRECCION,
    entrada: z.object({ si: z.boolean() }),
    ejecutar: async (ctx: Contexto, { si }): Promise<{ readonly estado: Casa['estado'] }> => {
      const { tx, ambito, ahora } = ctx;
      const casa = await casaDe(ctx);
      const { organizacionId, sucursalId } = casa.donde;
      if (si) {
        if ((await repoPublico.leerEnlace(tx, organizacionId, sucursalId)) === null) throw noReserva('sin-direccion');
        if (abre === null) throw noReserva('sin-pagina');
        if (cobrar === null && pideDinero(casa.ajustes)) throw noReserva('sin-cobro');
        // Se publica lo que está viendo, aunque nunca le haya cambiado nada.
        if (casa.version === 0) await guardar(ctx, casa, casa.ajustes, 0);
      }
      const estado = si ? 'publicada' : 'apagada';
      await repoReservasEnLinea.ponerEstado(tx, casa.donde, { estado, empleadoId: ambito.empleoId, ahora });
      ctx.auditar({ entidadId: sucursalId, payload: { de: casa.estado, a: estado } });
      return { estado };
    },
  }),
});

/** Un toque: deja de aceptar nuevas. Las que ya están siguen, y se pueden ver y cancelar. */
export const pausar = definirComando({
  ...COMUN,
  nombre: 'reservas.pausar',
  roles: DE_GERENCIA,
  entrada: z.object({ si: z.boolean() }),
  ejecutar: async (ctx: Contexto, { si }): Promise<{ readonly estado: Casa['estado'] }> => {
    const casa = await casaDe(ctx);
    if (casa.estado === 'apagada') throw noReserva('ya-no-se-puede');
    const estado = si ? 'pausada' : 'publicada';
    const { empleoId: empleadoId } = ctx.ambito;
    await repoReservasEnLinea.ponerEstado(ctx.tx, casa.donde, { estado, empleadoId, ahora: ctx.ahora });
    ctx.auditar({ entidadId: casa.donde.sucursalId, payload: { de: casa.estado, a: estado } });
    return { estado };
  },
});

// ── A quién no se le reserva ────────────────────────────────────────────────

const DEL_BLOQUEO = { entidad: 'reservas_personas', escribe: true, roles: DE_GERENCIA, modulo: 'mesas' } as const;

/** El teléfono de esa reserva ya no aparta en línea en este negocio. Las que tiene siguen: se cancelan aparte. */
export const bloquear = definirComando({
  ...DEL_BLOQUEO,
  nombre: 'reservas.bloquear',
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: reservaId }): Promise<{ readonly bloqueo: string }> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId: empleadoId } = ambito;
    const reserva = await repoReservasEnLinea.tomarReserva(tx, organizacionId, reservaId);
    const sucursalId = sucursalDe(ambito);
    if (reserva?.sucursalId !== sucursalId) throw noReserva('no-esta');
    const { personaId: bloqueo } = reserva;
    const nuevo = await repoReservasEnLinea.bloquearPersona(tx, organizacionId, bloqueo, { empleadoId, sucursalId, ahora });
    ctx.auditar({ entidadId: bloqueo, payload: { reservaId, nuevo } });
    return { bloqueo };
  },
});

export const desbloquear = definirComando({
  ...DEL_BLOQUEO,
  nombre: 'reservas.desbloquear',
  entrada: z.object({ bloqueo: id }),
  ejecutar: async (ctx: Contexto, { bloqueo }): Promise<{ readonly bloqueo: string }> => {
    const estaba = await repoReservasEnLinea.bloquearPersona(ctx.tx, ctx.ambito.organizacionId, bloqueo, null);
    ctx.auditar({ entidadId: bloqueo, payload: { estaba } });
    return { bloqueo };
  },
});

export const verBloqueados = definirComando({
  nombre: 'reservas.bloqueados',
  entidad: 'reservas_personas',
  escribe: false,
  roles: DE_GERENCIA,
  modulo: 'mesas',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: Contexto): Promise<{ readonly bloqueados: readonly TelefonoBloqueado[] }> => {
    const suyos = await repoReservasEnLinea.bloqueadas(tx, ambito);
    return { bloqueados: suyos.map((uno) => ({ ...uno, desde: uno.desde.toISOString() })) };
  },
});
