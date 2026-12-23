import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { abrirCaja } from './abrir.ts';
import {
  agregarCaja,
  cambiarCaja,
  fijarFondo,
  ordenarCajas,
  quitarCaja,
  verCajasDelNegocio,
} from './cajas-del-negocio.ts';
import { cerrarCaja, reabrirCaja } from './cerrar.ts';
import { verCaja } from './ver.ts';

/** Las cajas en la configuración del negocio, y lo que cambia al abrir y al ver los cortes. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const duena = (senas = {}) => s.como('Dueña', senas);
const cajero = (senas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const ver = () => duena().hace(verCajasDelNegocio, {});
const nombres = async () => (await ver()).cajas.map((una) => una.nombre);
const libres = async () =>
  (await cajero().hace(verCaja, {})).libres.map((una) => [una.lugar, una.nombre, una.color]);
/** Abre y corta una caja; devuelve su corte. */
const turno = async (lugar: number) => {
  const { cajaId } = await cajero().hace(abrirCaja, { fondoCentavos: 1_000, lugar });
  await cajero().hace(cerrarCaja, { cajaId, contadoCentavos: 1_000, fondoDeMananaCentavos: 700 });
  return cajaId;
};
const paraElViejo = async () => {
  const { organizacionId, sucursalId } = s.negocio;
  const { cajas_simultaneas: cupo } = await obtenerDb()
    .selectFrom('sucursales')
    .select('cajas_simultaneas')
    .where('id', '=', sucursalId)
    .executeTakeFirstOrThrow();
  const fila = await obtenerDb()
    .selectFrom('configuracion')
    .select(['valores', 'version'])
    .where('organizacion_id', '=', organizacionId)
    .executeTakeFirst();
  return { cupo, valores: fila?.valores ?? null, version: fila?.version ?? null };
};
const deUnaSucursal = () =>
  obtenerDb()
    .updateTable('sucursales')
    .set({ activa: false })
    .where('id', '=', s.ajena.sucursalId)
    .execute();

describe('las cajas del negocio', () => {
  it('se agregan, se nombran, se pintan y se ordenan; y así salen al abrir', async () => {
    expect(await ver()).toEqual({
      cajas: [{ lugar: 1, nombre: 'Caja 1', color: null, abierta: false }],
      quitadas: [],
      tope: 4,
      fondoFijoCentavos: null,
    });
    await duena().hace(cambiarCaja, { lugar: 1, nombre: ' Barra ', color: 'verde' });
    await duena().hace(agregarCaja, { nombre: 'Salón', color: 'coral' });
    expect(await duena().hace(agregarCaja, {})).toMatchObject({
      cajas: [{ nombre: 'Barra' }, { nombre: 'Salón' }, { lugar: 3, nombre: 'Caja 3', color: null }],
    });
    await duena().hace(ordenarCajas, { lugares: [3, 1, 2] });
    // El color y el nombre se cambian cada uno por su lado.
    await duena().hace(cambiarCaja, { lugar: 2, color: 'azul' });
    await duena().hace(cambiarCaja, { lugar: 1, color: null });
    expect(await libres()).toEqual([
      [3, 'Caja 3', null],
      [1, 'Barra', null],
      [2, 'Salón', 'azul'],
    ]);
    // Sin decir cuál, abre la primera que se ve.
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    expect(await cajero().hace(verCaja, {})).toMatchObject({
      abiertas: [{ lugar: 3, nombre: 'Caja 3', color: null }],
      libres: [{ lugar: 1 }, { lugar: 2, color: 'azul' }],
    });
    // Una nueva va al final, después de ordenarlas.
    await duena().hace(agregarCaja, { nombre: 'Terraza' });
    expect(await nombres()).toEqual(['Caja 3', 'Barra', 'Salón', 'Terraza']);
    expect(await duena().intenta(agregarCaja, {})).toMatchObject(regla('CONFIGURACION_INVALIDA'));
  });

  it('no hay dos con el mismo nombre, ni se ordena lo que ya cambió', async () => {
    await duena().hace(agregarCaja, { nombre: 'Salón' });
    for (const nombre of ['SALON', 'caja 1']) {
      expect(await duena().intenta(agregarCaja, { nombre })).toMatchObject(
        regla('CONFIGURACION_INVALIDA'),
      );
    }
    expect(await duena().intenta(cambiarCaja, { lugar: 1, nombre: 'salón' })).toMatchObject(
      regla('CONFIGURACION_INVALIDA'),
    );
    await duena().hace(cambiarCaja, { lugar: 2, nombre: 'SALÓN' });
    // «Caja 3» ya la usa otra: la nueva toma el número que sigue.
    await duena().hace(cambiarCaja, { lugar: 1, nombre: 'Caja 3' });
    await duena().hace(agregarCaja, {});
    expect(await nombres()).toEqual(['Caja 3', 'SALÓN', 'Caja 4']);
    for (const lugares of [[1, 2], [1, 2, 2], [1, 2, 4]]) {
      expect(await duena().intenta(ordenarCajas, { lugares })).toMatchObject(
        regla('CONFIGURACION_CONFLICTO'),
      );
    }
    for (const entrada of [{ lugar: 1 }, { lugar: 5, nombre: 'X' }, { lugar: 1, color: '#fff;' }]) {
      expect(await duena().intenta(cambiarCaja, entrada)).toMatchObject({
        error: { codigo: 'ENTRADA_INVALIDA' },
      });
    }
  });

  it.each(['caja 2', 'CAJA 2', 'Cája 2'])('junto a «%s», otra sin nombre es la 3', async (nombre) => {
    await duena().hace(cambiarCaja, { lugar: 1, nombre });
    await duena().hace(agregarCaja, {});
    expect(await nombres()).toEqual([nombre, 'Caja 3']);
  });

  it('sólo la dueña y la administración, y sólo en su sucursal', async () => {
    for (const quien of ['Gerente', 'Cajero', 'Mesera', 'Cocinero'] as const) {
      const ella = s.como(quien);
      const intentos = await Promise.all([
        ella.intenta(verCajasDelNegocio, {}),
        ella.intenta(agregarCaja, {}),
        ella.intenta(cambiarCaja, { lugar: 1, nombre: 'X' }),
        ella.intenta(ordenarCajas, { lugares: [1] }),
        ella.intenta(quitarCaja, { lugar: 1 }),
        ella.intenta(fijarFondo, { fondoFijoCentavos: 0 }),
      ]);
      for (const uno of intentos) expect(uno).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
    expect(await duena({ aparato: null }).intenta(agregarCaja, {})).toMatchObject({
      error: { codigo: 'CONFLICTO_ESTADO' },
    });
    await duena().hace(agregarCaja, { nombre: 'Salón' });
    const otra = await obtenerDb()
      .selectFrom('sucursales')
      .select('cajas_simultaneas as cupo')
      .where('id', '=', s.ajena.sucursalId)
      .executeTakeFirstOrThrow();
    expect(otra.cupo).toBe(1);
    // Con otra sucursal, los nombres no se le pasan al motor viejo: cambiaría los de las dos.
    expect(await paraElViejo()).toEqual({ cupo: 2, valores: null, version: null });
  });

  it('el mismo toque dos veces agrega una; dos personas a la vez, una cada quien', async () => {
    const clave = crypto.randomUUID();
    await duena({ clave }).hace(agregarCaja, {});
    await duena({ clave }).hace(agregarCaja, {});
    expect(await nombres()).toEqual(['Caja 1', 'Caja 2']);
    await Promise.all([1, 2].map(() => duena().hace(agregarCaja, {})));
    expect(await nombres()).toEqual(['Caja 1', 'Caja 2', 'Caja 3', 'Caja 4']);
    const { payload } = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'caja.agregar')
      .orderBy('created_at')
      .limit(1)
      .executeTakeFirstOrThrow();
    expect(payload).toMatchObject({ lugar: 2, nombre: 'Caja 2' });
  });
});

describe('quitar una caja', () => {
  it('no se borra: ya no se abre, sus cortes siguen y puede volver igual', async () => {
    await duena().hace(agregarCaja, { nombre: 'Salón', color: 'coral' });
    await duena().hace(agregarCaja, { nombre: 'Terraza' });
    const corte = await turno(2);
    expect(await duena().hace(quitarCaja, { lugar: 2 })).toMatchObject({
      cajas: [{ lugar: 1 }, { lugar: 3, nombre: 'Terraza' }],
      quitadas: [{ lugar: 2, nombre: 'Salón', color: 'coral' }],
    });
    expect((await libres()).map(([lugar]) => lugar)).toEqual([1, 3]);
    expect(await cajero().intenta(abrirCaja, { fondoCentavos: 0, lugar: 2 })).toMatchObject(
      regla('CAJA_YA_ABIERTA'),
    );
    expect((await cajero().hace(verCaja, { cajaId: corte })).caja?.nombre).toBe('Salón');
    const reabrir = { cajaId: corte, motivo: 'Se contó mal' };
    const conPin = () => s.como('Gerente', { autoriza: 'Dueña' }).intenta(reabrirCaja, reabrir);
    expect(await conPin()).toMatchObject(regla('TRANSICION_INVALIDA'));
    for (const intento of [
      await duena().intenta(quitarCaja, { lugar: 2 }),
      await duena().intenta(cambiarCaja, { lugar: 2, nombre: 'X' }),
      await duena().intenta(agregarCaja, { lugar: 1 }),
      await duena().intenta(agregarCaja, { lugar: 4 }),
    ]) {
      expect(intento).toMatchObject(regla('CONFIGURACION_CONFLICTO'));
    }

    expect(await duena().hace(agregarCaja, { lugar: 2 })).toMatchObject({
      cajas: [{ lugar: 1 }, { lugar: 3 }, { lugar: 2, nombre: 'Salón', color: 'coral' }],
      quitadas: [],
    });
    // Y con lo que había dejado.
    const { libres: hay } = await cajero().hace(verCaja, {});
    expect(hay.find((una) => una.lugar === 2)?.dejadoCentavos).toBe(700);
    expect(await conPin()).toMatchObject({ ok: true });
  });

  it('no si está abierta, ni si es la única', async () => {
    expect(await duena().intenta(quitarCaja, { lugar: 1 })).toMatchObject(
      regla('CONFIGURACION_INVALIDA'),
    );
    await duena().hace(agregarCaja, {});
    await cajero().hace(abrirCaja, { fondoCentavos: 0, lugar: 2 });
    const intento = await duena().intenta(quitarCaja, { lugar: 2 });
    expect(intento).toMatchObject(regla('CAJA_YA_ABIERTA'));
    expect(intento).toMatchObject({
      error: { mensaje: '«Caja 2» está abierta. Haz su corte y después quítala.' },
    });
    await duena().hace(quitarCaja, { lugar: 1 });
    // La que queda está en el lugar 2 y sigue siendo la única.
    expect(await ver()).toMatchObject({ cajas: [{ lugar: 2, abierta: true }] });
    expect(await libres()).toEqual([]);
  });

  it('abrirla y quitarla al mismo tiempo: gana uno, nunca queda abierta una quitada', async () => {
    await duena().hace(agregarCaja, {});
    const [abrio, quito] = await Promise.all([
      cajero().intenta(abrirCaja, { fondoCentavos: 0, lugar: 2 }),
      duena().intenta(quitarCaja, { lugar: 2 }),
    ]);
    expect([abrio.ok, quito.ok].filter(Boolean)).toHaveLength(1);
  });

  it('una abierta que no dice su lugar puede ser cualquiera: primero su corte', async () => {
    await duena().hace(agregarCaja, {});
    const abrir = () => cajero().hace(abrirCaja, { fondoCentavos: 0, lugar: 1 });
    const { cajaId } = await abrir();
    await obtenerDb()
      .updateTable('sesiones_caja')
      .set({ lugar: null })
      .where('id', '=', cajaId)
      .execute();
    expect((await libres()).map(([lugar]) => lugar)).toEqual([1]);
    await s.como('Gerente').hace(abrirCaja, { fondoCentavos: 0, lugar: 1 });
    expect(await duena().intenta(quitarCaja, { lugar: 2 })).toMatchObject(regla('CAJA_YA_ABIERTA'));
  });

  it('cuando los cuatro lugares ya tuvieron caja, la nueva no se queda con los cortes de la otra', async () => {
    for (const nombre of ['Salón', 'Terraza', 'Evento']) await duena().hace(agregarCaja, { nombre });
    const corte = await turno(4);
    await duena().hace(quitarCaja, { lugar: 4 });
    expect(await duena().hace(agregarCaja, { nombre: 'Para llevar', color: 'azul' })).toMatchObject({
      cajas: [{ lugar: 1 }, { lugar: 2 }, { lugar: 3 }, { lugar: 4, nombre: 'Para llevar' }],
      quitadas: [],
    });
    expect((await cajero().hace(verCaja, { cajaId: corte })).caja?.nombre).toBe('Evento');
    expect((await cajero().hace(verCaja, {})).libres.at(-1)).toEqual({
      lugar: 4,
      nombre: 'Para llevar',
      color: 'azul',
      dejadoCentavos: null,
    });
    expect(
      await s
        .como('Gerente', { autoriza: 'Dueña' })
        .intenta(reabrirCaja, { cajaId: corte, motivo: 'Se contó mal' }),
    ).toMatchObject(regla('TRANSICION_INVALIDA'));
  });
});

describe('junto al motor viejo', () => {
  it('su cupo y sus nombres quedan al día, sin tocar lo demás de su configuración', async () => {
    await deUnaSucursal();
    await obtenerDb()
      .insertInto('configuracion')
      .values({
        organizacion_id: s.negocio.organizacionId,
        valores: JSON.stringify({ nombres_de_cajas: ['Principal'], otra_cosa: { a: 1 } }),
      })
      .execute();
    expect(await nombres()).toEqual(['Principal']);
    await duena().hace(agregarCaja, { nombre: 'Salón' });
    await duena().hace(agregarCaja, {});
    await duena().hace(cambiarCaja, { lugar: 1, nombre: 'Barra' });
    await duena().hace(quitarCaja, { lugar: 2 });
    // Va por lugar: la última sigue siendo la tercera.
    expect(await paraElViejo()).toMatchObject({
      cupo: 3,
      valores: { nombres_de_cajas: ['Barra', 'Salón', 'Caja 3'], otra_cosa: { a: 1 } },
    });
    await duena().hace(quitarCaja, { lugar: 3 });
    expect(await paraElViejo()).toMatchObject({ cupo: 1, valores: { nombres_de_cajas: ['Barra'] } });
  });

  it('si allá se baja o se sube el cupo, aquí se ve', async () => {
    const cupo = (cajas_simultaneas: number) =>
      obtenerDb()
        .updateTable('sucursales')
        .set({ cajas_simultaneas })
        .where('id', '=', s.negocio.sucursalId)
        .execute();
    await cupo(3);
    expect(await nombres()).toEqual(['Caja 1', 'Caja 2', 'Caja 3']);
    await duena().hace(ordenarCajas, { lugares: [3, 2, 1] });
    await cupo(1);
    expect(await nombres()).toEqual(['Caja 1']);
    // Y agregar una no resucita la que allá se bajó.
    await duena().hace(agregarCaja, { nombre: 'Nueva' });
    expect(await nombres()).toEqual(['Caja 1', 'Nueva']);
  });
});

it('con cuánto abren siempre: se fija una vez, se cambia y se quita', async () => {
  const fijo = (fondoFijoCentavos: number | null) => duena().hace(fijarFondo, { fondoFijoCentavos });
  await fijo(200_000);
  expect((await ver()).fondoFijoCentavos).toBe(200_000);
  expect((await cajero().hace(verCaja, {})).fondoFijoCentavos).toBe(200_000);
  await fijo(0);
  expect((await ver()).fondoFijoCentavos).toBe(0);
  await fijo(null);
  expect((await ver()).fondoFijoCentavos).toBeNull();
  expect(await paraElViejo()).toMatchObject({ valores: {}, version: 3 });
  for (const fondoFijoCentavos of [-1, 0.5, '200', 1_000_000_001]) {
    expect(await duena().intenta(fijarFondo, { fondoFijoCentavos })).toMatchObject({
      error: { codigo: 'ENTRADA_INVALIDA' },
    });
  }
});
