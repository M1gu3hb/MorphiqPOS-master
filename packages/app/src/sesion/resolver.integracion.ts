import type { Rol } from '@morphiqpos/contracts';
import { cerrarDb, conTransaccion, obtenerDb, repoSesion } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { negocioDePrueba, type NegocioDePrueba } from '../pruebas/negocio.ts';
import { politicaDeSesion } from './politica.ts';
import { cerrarSesion, resolverSesion } from './resolver.ts';
import { firmarSesion, nuevoIdDeSesion } from './token.ts';

const SECRETO = 's'.repeat(32);
/** En el futuro: otras pruebas, al entrar, borran de la base las sesiones que ya vencieron. */
const AHORA = new Date('2036-06-10T18:00:00Z');
const en = (minutos: number) => new Date(AHORA.getTime() + minutos * 60_000);

let negocio: NegocioDePrueba;
beforeEach(async () => {
  negocio = await negocioDePrueba();
});
afterAll(cerrarDb);

async function abrir(rol: Rol, terminalId: string | null = null): Promise<string> {
  const { organizacionId, empleoId, identidadId } = negocio.ambito(rol);
  const { vigenciaSegundos, topeSegundos } = politicaDeSesion(rol);
  const sid = nuevoIdDeSesion();
  await conTransaccion((tx) =>
    repoSesion.crearSesion(tx, {
      sid,
      organizacionId,
      empleoId,
      terminalId,
      creadaEn: AHORA,
      expiraEn: en(vigenciaSegundos / 60),
    }),
  );
  const exp = AHORA.getTime() / 1000 + topeSegundos;
  return firmarSesion({ sid, identidadId, empleoId, terminalId, exp }, SECRETO);
}

const ver = (token: string, minutos: number) => resolverSesion(token, SECRETO, en(minutos));

describe('la sesión', () => {
  it('da el ámbito y con qué saludar, todo leído de la base', async () => {
    expect(await ver(await abrir('mesero'), 1)).toEqual({
      ok: true,
      ambito: negocio.ambito('mesero'),
      pantalla: {
        id: negocio.ambito('mesero').empleoId,
        nombre: 'Mesera',
        rol: 'mesero',
        negocio: 'Restaurante de prueba',
        sucursal: 'Matriz',
        demostracion: null,
      },
    });
  });

  it('vence en el servidor aunque la cookie siga bien, y dice que venció, no que le quitaron el acceso', async () => {
    const token = await abrir('dueno');
    expect(await ver(token, 29)).toMatchObject({ ok: true });
    // Se renovó a los 29: llega hasta el 59.
    expect(await ver(token, 58)).toMatchObject({ ok: true });
    expect(await ver(token, 90)).toEqual({ ok: false, motivo: 'expirada' });
  });

  it('lo que la pantalla pregunta sola no la alarga: a la media hora sin tocarla, vence', async () => {
    const token = await abrir('dueno');
    for (const minuto of [5, 10, 20, 29]) {
      expect(await resolverSesion(token, SECRETO, en(minuto), false)).toMatchObject({ ok: true });
    }
    expect(await resolverSesion(token, SECRETO, en(30), false)).toEqual({ ok: false, motivo: 'expirada' });
    // Y ya vencida, tocarla tampoco la revive.
    expect(await ver(token, 30)).toEqual({ ok: false, motivo: 'expirada' });
  });

  it('la del cajero no se renueva: su jornada son 12 horas desde el PIN', async () => {
    const token = await abrir('cajero');
    expect(await ver(token, 11 * 60)).toMatchObject({ ok: true });
    expect(await ver(token, 12 * 60)).toEqual({ ok: false, motivo: 'expirada' });
  });

  it('cerrarla la mata en el servidor; repetirlo o mandar basura no rompe nada', async () => {
    const token = await abrir('cajero');
    await cerrarSesion(token, SECRETO, en(1));
    await cerrarSesion(token, SECRETO, en(2));
    await cerrarSesion('basura', SECRETO, en(2));
    expect(await ver(token, 3)).toEqual({ ok: false, motivo: 'revocada' });
  });

  it('a quien se le quita el puesto se queda fuera en su siguiente petición', async () => {
    const token = await abrir('cajero');
    const { empleoId } = negocio.ambito('cajero');
    await obtenerDb().updateTable('empleos').set({ activo: false }).where('id', '=', empleoId).execute();
    expect(await ver(token, 1)).toEqual({ ok: false, motivo: 'revocada' });
  });

  it('el último día se cuenta con la hora del negocio, no con la del servidor', async () => {
    const token = await abrir('mesero');
    await obtenerDb()
      .updateTable('empleos')
      .set({ vigente_desde: '2036-01-01', vigente_hasta: '2036-06-10' })
      .where('id', '=', negocio.ambito('mesero').empleoId)
      .execute();
    // 19:00 del día 10 en México: en el servidor ya es el 11.
    expect(await ver(token, 7 * 60)).toMatchObject({ ok: true });
    // 00:30 del 11 en México.
    expect(await ver(token, 12.5 * 60)).toEqual({ ok: false, motivo: 'revocada' });
  });

  it('que el aparato sigue ahí se anota una vez por minuto, también si la pantalla pregunta sola', async () => {
    const { id: terminalId } = await obtenerDb()
      .insertInto('terminales')
      .values({
        organizacion_id: negocio.organizacionId,
        sucursal_id: negocio.sucursalId,
        nombre: 'Barra',
        enrolada_en: AHORA,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const token = await abrir('mesero', terminalId);
    const visto = async () =>
      (await obtenerDb().selectFrom('terminales').select('ultima_actividad').where('id', '=', terminalId).executeTakeFirstOrThrow())
        .ultima_actividad;
    const preguntaSola = (minutos: number) => resolverSesion(token, SECRETO, en(minutos), false);
    await preguntaSola(1);
    expect(await visto()).toEqual(en(1));
    await ver(token, 1.9);
    expect(await visto()).toEqual(en(1));
    await preguntaSola(2);
    expect(await visto()).toEqual(en(2));
  });

  it('un aparato dado de baja deja de servir', async () => {
    const { id } = await obtenerDb()
      .insertInto('terminales')
      .values({
        organizacion_id: negocio.organizacionId,
        sucursal_id: negocio.sucursalId,
        nombre: 'Caja',
        enrolada_en: AHORA,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const token = await abrir('cajero', id);
    expect(await ver(token, 1)).toMatchObject({ ok: true, ambito: { terminalId: id } });
    await obtenerDb().updateTable('terminales').set({ activa: false }).where('id', '=', id).execute();
    expect(await ver(token, 2)).toEqual({ ok: false, motivo: 'revocada' });
  });
});
