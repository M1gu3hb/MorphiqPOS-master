import type { AnticipoPorResolver } from '@morphiqpos/contracts';
import { repoAnticipos } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { folioVisible } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { noReserva } from './no-se-puede.ts';

/** Lo que sobró de un anticipo. No se regresa solo: aquí se ve, y gerencia anota cómo quedó. No mueve dinero. */

const COMUN = { entidad: 'reserva_en_linea', roles: DEL_PISO, modulo: 'mesas' } as const;

export const verAnticiposPorResolver = definirComando({
  ...COMUN,
  nombre: 'reservas.anticipos_por_resolver',
  escribe: false,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<{ readonly anticipos: readonly AnticipoPorResolver[] }> => {
    const { organizacionId } = ambito;
    const { prefijo } = await leerAjustes(tx, organizacionId, ahora);
    const sobran = await repoAnticipos.porResolver(tx, { organizacionId, sucursalId: sucursalDe(ambito) });
    return {
      anticipos: sobran.map(({ reservaId, serie, folioDeLaCuenta, cerradoEn, ...uno }) => ({
        ...uno,
        id: reservaId,
        nombre: uno.nombre ?? '',
        sobraCentavos: uno.centavos - uno.usadoCentavos,
        cuenta: folioDeLaCuenta === null ? null : folioVisible(serie, folioDeLaCuenta, prefijo),
        desde: cerradoEn.toISOString(),
      })),
    };
  },
});

export const resolverAnticipo = definirComando({
  ...COMUN,
  nombre: 'reservas.resolver_anticipo',
  escribe: true,
  pideGerencia: true,
  /** La nota dice qué se hizo: se le regresó, se le guardó para otra visita. */
  entrada: z.object({ id, nota: z.string().trim().min(4).max(200) }),
  ejecutar: async (ctx: Contexto, { id: reservaId, nota }): Promise<{ readonly sobraCentavos: number }> => {
    const { tx, ambito, ahora } = ctx;
    const empleoId = exigirPermiso(ctx, esDeGerencia(ambito.rol) ? 'libre' : 'con_pin');
    const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
    const sobraCentavos = await repoAnticipos.resolverAnticipo(tx, donde, { reservaId, nota, empleoId, ahora });
    if (sobraCentavos === null) throw noReserva('ya-no-se-puede');
    ctx.auditar({ entidadId: reservaId, payload: { sobraCentavos, nota, autoriza: empleoId } });
    return { sobraCentavos };
  },
});
