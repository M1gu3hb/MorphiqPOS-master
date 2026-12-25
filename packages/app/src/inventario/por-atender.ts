import { ROLES, type PorAtender } from '@morphiqpos/contracts';
import { esDeGerencia } from '@morphiqpos/domain';
import { diasQueAlcanza, nivelDe } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { leerAlmacen } from './libro.ts';
import { ritmoDe } from './ritmo.ts';

type Insumo = PorAtender['insumos'][number];
/** Con lo que hay, los días completos que alcanza. */
const CUANDO = ['hoy', 'manana'] as const;
const URGE: readonly Insumo['alcanza'][] = ['nada', ...CUANDO];

/** Lo que se acaba a más tardar mañana, con lo mismo que calcula el inventario. */
export const verPorAtender = definirComando({
  nombre: 'negocio.ver_por_atender',
  entidad: 'insumo',
  escribe: false,
  roles: ROLES.filter(esDeGerencia),
  modulo: 'inventario',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<PorAtender> => {
    const { organizacionId } = ambito;
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const almacen = await leerAlmacen(tx, organizacionId, sucursalDe(ambito), ajustes);
    const insumos = almacen.insumos
      .filter(({ activo }) => activo)
      .flatMap((uno): readonly Insumo[] => {
        const ritmo = ritmoDe(almacen.gastoDe(uno.id), 1);
        const suyo = { insumoId: uno.id, nombre: uno.nombre, unidad: uno.unidad };
        // En negativo falta contarlo: no hay.
        if (nivelDe(uno, ritmo) === 'nada') return [{ ...suyo, queda: '0', alcanza: 'nada' }];
        const alcanza = CUANDO[diasQueAlcanza(uno, ritmo) ?? CUANDO.length];
        return uno.existencia === null || alcanza === undefined ? [] : [{ ...suyo, queda: uno.existencia, alcanza }];
      })
      .toSorted((a, b) =>
        URGE.indexOf(a.alcanza) - URGE.indexOf(b.alcanza) || a.nombre.localeCompare(b.nombre, 'es'));
    return { insumos };
  },
});
