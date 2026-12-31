import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, expect, it } from 'vitest';

import { comando } from '../produccion.ts';
import { negocioDePrueba } from '../pruebas/negocio.ts';
import { verSalon } from './ver-salon.ts';

afterAll(cerrarDb);

const db = obtenerDb;

it('sólo las mesas activas de su sucursal, con quién las atiende y desde cuándo', async () => {
  const negocio = await negocioDePrueba();
  const { organizacionId } = negocio;
  const otra = await db()
    .insertInto('sucursales')
    .values({ organizacion_id: organizacionId, nombre: 'Otra' })
    .returning('id')
    .executeTakeFirstOrThrow();
  await db()
    .insertInto('mesas')
    .values({ organizacion_id: organizacionId, sucursal_id: otra.id, numero: 50 })
    .execute();
  const cambiar = (numero: number, cambio: Record<string, unknown>) =>
    db()
      .updateTable('mesas')
      .set(cambio)
      .where('organizacion_id', '=', organizacionId)
      .where('numero', '=', numero)
      .execute();
  await cambiar(2, { activa: false });
  await cambiar(1, {
    estado: 'ocupada',
    personas_actuales: 3,
    ocupada_desde: new Date('2026-06-10T18:30:00.250Z'),
    empleado_atiende_id: negocio.ambito('mesero').empleoId,
  });
  await db()
    .updateTable('zonas')
    .set({ activa: false })
    .where('organizacion_id', '=', organizacionId)
    .where('nombre', '=', 'Terraza')
    .execute();

  const ver = (sucursalId: string | null) =>
    comando(verSalon, { entrada: {}, ambito: negocio.ambito('dueno', { sucursalId }), pimienta: 'p'.repeat(32) });

  const aqui = await ver(negocio.sucursalId);
  if (!aqui.ok) throw new Error(aqui.error.codigo);
  // La que no tiene mesas también llega: es el mismo plano que ve quien lo edita. La apagada, no.
  expect(aqui.datos.zonas.map((zona) => zona.nombre)).toEqual(['Salón', 'Sin mesas']);
  expect(aqui.datos.mesas).toMatchObject([
    {
      numero: 1,
      zonaId: aqui.datos.zonas[0]?.id,
      estado: 'ocupada',
      personas: 3,
      ocupadaDesde: '2026-06-10T18:30:00.250Z',
      atiende: 'Mesera',
      unidaA: null,
    },
    { numero: 3, zonaId: null, atiende: null },
  ]);

  expect(await ver(otra.id)).toMatchObject({ datos: { zonas: [], mesas: [{ numero: 50 }] } });
  expect(await ver(null)).toMatchObject({ ok: false, error: { codigo: 'CONFLICTO_ESTADO' } });
});
