import { cerrarDb, conTransaccion, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { COOKIE_APARATO, COOKIE_SESION } from '../http/cookies.ts';
import { crearPuerta } from '../http/puerta.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { negocioDePrueba, type NegocioDePrueba } from '../pruebas/negocio.ts';
import { RUTAS } from '../rutas.ts';
import { asignarPin } from './asignar-pin.ts';

/** La dueña de un negocio con dos sucursales, en un aparato que nadie ha usado. */

let negocio: NegocioDePrueba;
let norte: string;
const nuevo = () =>
  navegadorEn(
    crearPuerta(RUTAS, () => entornoDe(negocio.slug)),
    crypto.randomUUID(),
  );
const aparatos = () =>
  obtenerDb()
    .selectFrom('terminales')
    .select(['id', 'sucursal_id'])
    .where('organizacion_id', '=', negocio.organizacionId)
    .execute();

beforeEach(async () => {
  negocio = await negocioDePrueba();
  const { organizacionId } = negocio;
  ({ id: norte } = await obtenerDb()
    .insertInto('sucursales')
    .values({ organizacion_id: organizacionId, nombre: 'Norte' })
    .returning('id')
    .executeTakeFirstOrThrow());
  await obtenerDb()
    .updateTable('empleos')
    .set({ sucursal_id: null })
    .where('id', '=', negocio.ambito('dueno').empleoId)
    .execute();
  for (const [rol, pin] of [
    ['dueno', '4071'],
    ['mesero', '6293'],
  ] as const) {
    const { identidadId } = negocio.ambito(rol);
    await asignarPin({ organizacionId, identidadId, pin }, entornoDe(negocio.slug).pimienta);
  }
});
afterAll(cerrarDb);

describe('elegir sucursal', () => {
  it('entra sin sucursal, elige, y desde ahí el aparato ya es de ella para todos', async () => {
    const tableta = nuevo();
    expect(await tableta.entrar('4071')).toMatchObject({ cuerpo: { datos: { sucursal: null } } });
    expect(await tableta.pedir('mesas')).toMatchObject({
      cuerpo: { error: { codigo: 'CONFLICTO_ESTADO' } },
    });
    expect(await tableta.pedir('sucursales')).toMatchObject({
      cuerpo: { datos: { sucursales: [{ nombre: 'Matriz' }, { id: norte, nombre: 'Norte' }] } },
    });
    const eligio = await tableta.pedir('elegir-sucursal', { sucursal: norte });
    expect(eligio).toMatchObject({ estado: 200, cuerpo: { datos: { sucursal: 'Norte' } } });
    const aparato = tableta.frasco.get(COOKIE_APARATO) ?? '';
    expect(JSON.stringify(eligio.cuerpo)).not.toContain(aparato);
    expect(await tableta.pedir('mesas')).toMatchObject({ estado: 200, cuerpo: { datos: { mesas: [] } } });
    // Sale y entra otra persona: el aparato sigue siendo de Norte.
    await tableta.pedir('salir');
    expect(await tableta.entrar('6293')).toMatchObject({ cuerpo: { datos: { sucursal: 'Norte' } } });
    expect(await aparatos()).toMatchObject([{ sucursal_id: norte }]);
    // Y ya no se cambia desde aquí.
    await tableta.entrar('4071');
    expect(await tableta.pedir('elegir-sucursal', { sucursal: negocio.sucursalId })).toMatchObject({
      cuerpo: { error: { codigo: 'CONFLICTO_ESTADO' } },
    });
  });

  it('dos toques a la vez dan de alta un solo aparato; si elige dos distintas, vale la primera', async () => {
    const tableta = nuevo();
    await tableta.entrar('4071');
    const antes = new Map(tableta.frasco);
    // Alguien tiene apartado el primer nombre un momento: así los dos toques sí se enciman.
    const enEspera = new Error('se deshace');
    let toques: Promise<readonly { readonly estado: number }[]> = Promise.resolve([]);
    await conTransaccion(async (tx) => {
      await tx
        .insertInto('terminales')
        .values({
          organizacion_id: negocio.organizacionId,
          sucursal_id: norte,
          nombre: 'Aparato 1',
        })
        .execute();
      toques = Promise.all(
        [1, 2].map(() => tableta.pedir('elegir-sucursal', { sucursal: norte })),
      );
      await new Promise((listo) => setTimeout(listo, 500));
      throw enEspera;
    }).catch((error: unknown) => {
      if (error !== enEspera) throw error;
    });
    expect((await toques).map((una) => una.estado)).toEqual([200, 200]);
    expect(await aparatos()).toHaveLength(1);
    // La misma cookie de antes, tocando la otra.
    tableta.frasco.set(COOKIE_SESION, antes.get(COOKIE_SESION) ?? '');
    expect(await tableta.pedir('elegir-sucursal', { sucursal: negocio.sucursalId })).toMatchObject({
      cuerpo: { error: { codigo: 'CONFLICTO_ESTADO' } },
    });
    expect(await aparatos()).toMatchObject([{ sucursal_id: norte }]);
  });

  it('sólo la dueña o quien administra, con sesión, y una sucursal suya y abierta', async () => {
    const tableta = nuevo();
    expect(await tableta.pedir('elegir-sucursal', { sucursal: norte })).toMatchObject({ estado: 401 });
    const otro = await negocioDePrueba();
    await tableta.entrar('4071');
    for (const sucursal of [otro.sucursalId, crypto.randomUUID()]) {
      expect(await tableta.pedir('elegir-sucursal', { sucursal })).toMatchObject({ estado: 404 });
    }
    await obtenerDb().updateTable('sucursales').set({ activa: false }).where('id', '=', norte).execute();
    expect(await tableta.pedir('elegir-sucursal', { sucursal: norte })).toMatchObject({ estado: 404 });
    expect(await aparatos()).toEqual([]);

    const delMesero = nuevo();
    await delMesero.entrar('6293');
    for (const accion of ['sucursales', 'elegir-sucursal']) {
      expect(await delMesero.pedir(accion, { sucursal: norte })).toMatchObject({ estado: 403 });
    }
  });
});
