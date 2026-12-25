import { cerrarDb, conTransaccion, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { abrirMesa } from './abrir.ts';
import { verEquipo } from './equipo.ts';
import { cambiarDeMesa, pasarMesa } from './mover.ts';
import { sacarDelGrupo } from './sacar-del-grupo.ts';
import { liberarMesa, mesaPorLimpiar } from './soltar.ts';
import { separarMesas, unirMesas } from './unir.ts';

afterAll(cerrarDb);

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});

const regla = (codigo: string) => ({
  ok: false,
  error: { codigo: 'REGLA_DE_NEGOCIO', datos: { regla: codigo } },
});
const abrir = (numero: number, personas = 2, quien: 'Mesera' | 'Otro mesero' = 'Mesera') =>
  s.como(quien).hace(abrirMesa, { mesaId: s.mesa(numero), personas });
const salon = async () => {
  const { mesas } = await s.como('Mesera').hace(verSalon, {});
  return Object.fromEntries(mesas.map((mesa) => [mesa.numero, mesa]));
};
const cuentas = () =>
  obtenerDb()
    .selectFrom('ordenes')
    .select(['id', 'estado', 'personas', 'mesa_id'])
    .where('organizacion_id', '=', s.negocio.organizacionId)
    .orderBy('created_at')
    .execute();

describe('abrir', () => {
  it('ocupa la mesa, le abre su cuenta y la deja a nombre de quien la abrió', async () => {
    const { cuentaId } = await abrir(1, 3);
    expect((await salon())[1]).toMatchObject({
      estado: 'esperando_orden',
      personas: 3,
      atiende: 'Mesera',
      cuentaId,
      consumoCentavos: 0,
      cuentaEnMesa: false,
    });
  });

  it('dos aparatos a la vez: una gana y la otra se entera de que ya está abierta', async () => {
    const intentos = await Promise.all(
      (['Mesera', 'Otro mesero', 'Cajero', 'Gerente'] as const).map((quien) =>
        s.como(quien).intenta(abrirMesa, { mesaId: s.mesa(1), personas: 2 }),
      ),
    );
    expect(intentos.filter((uno) => uno.ok)).toHaveLength(1);
    const perdidos = intentos.filter((uno) => !uno.ok);
    for (const uno of perdidos) expect(uno).toMatchObject(regla('MESA_YA_ABIERTA'));
    expect(await cuentas()).toHaveLength(1);
  });

  it('a quien llega tarde se le dice de quién es, y a quien la abrió, que ya es suya', async () => {
    await abrir(1);
    const tarde = (quien: 'Mesera' | 'Otro mesero') =>
      s.como(quien).intenta(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    expect(await tarde('Otro mesero')).toMatchObject({
      ok: false,
      error: { mensaje: 'La mesa 1 ya la abrió Mesera.' },
    });
    expect(await tarde('Mesera')).toMatchObject({
      ok: false,
      error: { mensaje: 'La mesa 1 ya está abierta a tu nombre.' },
    });
  });

  it('se abre a nombre de otra persona del piso, no de la cocina', async () => {
    const abrirDe = (quien: 'Cocinero' | 'Otro mesero') =>
      s.como('Gerente').intenta(abrirMesa, { mesaId: s.mesa(1), personas: 2, meseroId: s.empleo(quien) });
    expect(await abrirDe('Cocinero')).toMatchObject(regla('ACCESO_NO_ENCONTRADO'));
    expect((await salon())[1]?.estado).toBe('libre');
    expect(await abrirDe('Otro mesero')).toMatchObject({ ok: true });
    expect((await salon())[1]?.atiende).toBe('Otro mesero');
  });

  it('un doble toque abre una sola vez y contesta lo mismo', async () => {
    const mesera = s.como('Mesera', { clave: 'doble-toque-1' });
    const entrada = { mesaId: s.mesa(1), personas: 2 };
    const [una, otra] = await Promise.all([
      mesera.intenta(abrirMesa, entrada),
      mesera.intenta(abrirMesa, entrada),
    ]);
    const luego = await mesera.intenta(abrirMesa, entrada);
    expect([una, otra].some((r) => r.ok)).toBe(true);
    expect(luego).toMatchObject({ ok: true });
    expect(await cuentas()).toHaveLength(1);
  });

  it('la cocina no abre mesas, y una mesa de otra sucursal no existe', async () => {
    expect(
      await s.como('Cocinero').intenta(abrirMesa, { mesaId: s.mesa(1), personas: 2 }),
    ).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
    for (const quien of ['Mesera', 'Dueña'] as const) {
      expect(
        await s.como(quien).intenta(abrirMesa, { mesaId: s.ajena.mesaId, personas: 2 }),
      ).toMatchObject(regla('MESA_NO_ENCONTRADA'));
    }
    expect(await cuentas()).toEqual([]);
  });
});

describe('liberar y por limpiar', () => {
  it('la que se abrió por error vuelve a quedar libre y su cuenta se cancela', async () => {
    await abrir(1);
    await s.como('Mesera').hace(liberarMesa, { mesaId: s.mesa(1) });
    expect((await salon())[1]).toMatchObject({ estado: 'libre', personas: 0, atiende: null, cuentaId: null });
    expect(await cuentas()).toMatchObject([{ estado: 'cancelada' }]);
    await abrir(1);
  });

  it('por limpiar, limpia, y otra vez libre sin cambiar nada', async () => {
    const mesera = s.como('Mesera');
    await mesera.hace(mesaPorLimpiar, { mesaId: s.mesa(2) });
    expect((await salon())[2]?.estado).toBe('limpieza');
    expect(await mesera.intenta(abrirMesa, { mesaId: s.mesa(2), personas: 2 })).toMatchObject(
      regla('MESA_NO_DISPONIBLE'),
    );
    await mesera.hace(liberarMesa, { mesaId: s.mesa(2) });
    await mesera.hace(liberarMesa, { mesaId: s.mesa(2) });
    expect((await salon())[2]?.estado).toBe('libre');
    const eventos = await obtenerDb()
      .selectFrom('eventos_mesa')
      .select(['estado_anterior', 'estado_nuevo'])
      .where('mesa_id', '=', s.mesa(2))
      .orderBy('ocurrido_en')
      .execute();
    expect(eventos).toEqual([
      { estado_anterior: 'libre', estado_nuevo: 'limpieza' },
      { estado_anterior: 'limpieza', estado_nuevo: 'libre' },
    ]);
  });
});

describe('unir y separar', () => {
  it('una con gente y una libre: la cuenta es la misma y las dos se ven ocupadas', async () => {
    const { cuentaId } = await abrir(2, 3);
    const unidas = await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    expect(unidas).toEqual({ mesaId: s.mesa(2), cuentaId, descuentoQuitado: null });
    const mesas = await salon();
    expect(mesas[2]).toMatchObject({ cuentaId, personas: 3, unidaA: null });
    expect(mesas[1]).toMatchObject({
      cuentaId: null,
      estado: 'esperando_orden',
      atiende: 'Mesera',
      unidaA: s.mesa(2),
    });
  });

  it('dos con gente quedan en una cuenta con todos, y el grupo puede crecer', async () => {
    const una = await abrir(1, 2);
    await abrir(2, 3);
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(3), s.mesa(2)] });
    expect(await cuentas()).toMatchObject([
      { id: una.cuentaId, estado: 'borrador', personas: 5 },
      { estado: 'absorbida' },
    ]);
    const mesas = await salon();
    expect([mesas[2]?.unidaA, mesas[3]?.unidaA]).toEqual([s.mesa(1), s.mesa(1)]);

    await s.como('Mesera').hace(separarMesas, { mesaId: s.mesa(3) });
    const luego = await salon();
    expect(luego[1]).toMatchObject({ cuentaId: una.cuentaId, personas: 5 });
    expect([luego[2]?.estado, luego[3]?.estado]).toEqual(['libre', 'libre']);
    expect([luego[2]?.unidaA, luego[3]?.unidaA]).toEqual([null, null]);
  });

  it('una sale de un grupo de tres y las demás siguen con la cuenta; y puede volver', async () => {
    const mesera = s.como('Mesera');
    const { cuentaId } = await abrir(1, 5);
    await mesera.hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    await mesera.hace(unirMesas, { mesas: [s.mesa(1), s.mesa(3)] });
    await mesera.hace(sacarDelGrupo, { mesaId: s.mesa(2) });
    let mesas = await salon();
    expect(mesas[1]).toMatchObject({ cuentaId, personas: 5 });
    expect([mesas[2]?.estado, mesas[2]?.unidaA, mesas[2]?.atiende]).toEqual(['libre', null, null]);
    expect(mesas[3]).toMatchObject({ estado: 'esperando_orden', unidaA: s.mesa(1) });

    // Libre de verdad: se abre, se cierra y vuelve al mismo grupo.
    await abrir(2);
    await mesera.hace(liberarMesa, { mesaId: s.mesa(2) });
    await mesera.hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    await mesera.hace(separarMesas, { mesaId: s.mesa(1) });
    mesas = await salon();
    expect([mesas[1]?.cuentaId, mesas[2]?.unidaA, mesas[3]?.unidaA]).toEqual([cuentaId, null, null]);
  });

  it('al salir la última, se acaba el grupo; la que lleva la cuenta no sale', async () => {
    const mesera = s.como('Mesera');
    const sacar = (numero: number) => mesera.intenta(sacarDelGrupo, { mesaId: s.mesa(numero) });
    await abrir(1);
    await mesera.hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    expect(await sacar(1)).toMatchObject(regla('UNION_DE_MESAS_INVALIDA'));
    expect(await sacar(2)).toMatchObject({ ok: true });
    expect(await sacar(2)).toMatchObject(regla('UNION_DE_MESAS_INVALIDA'));
    const abiertas = await obtenerDb()
      .selectFrom('uniones_mesa')
      .select('id')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('cerrada_en', 'is', null)
      .execute();
    expect(abiertas).toEqual([]);
    await mesera.hace(unirMesas, { mesas: [s.mesa(1), s.mesa(3)] });
    expect(await mesera.intenta(sacarDelGrupo, { mesaId: s.ajena.mesaId })).toMatchObject(regla('MESA_NO_ENCONTRADA'));
  });

  it('dos libres no se unen: primero se abre una; al liberarla se separan', async () => {
    const mesera = s.como('Mesera');
    const juntas = { mesas: [s.mesa(1), s.mesa(2)] };
    expect(await mesera.intenta(unirMesas, juntas)).toMatchObject(regla('UNION_DE_MESAS_INVALIDA'));
    await abrir(1, 6);
    await mesera.hace(unirMesas, juntas);
    const mesas = await salon();
    expect([mesas[1]?.estado, mesas[2]?.estado]).toEqual(['esperando_orden', 'esperando_orden']);
    await mesera.hace(liberarMesa, { mesaId: s.mesa(2) });
    const luego = await salon();
    expect([luego[1]?.estado, luego[2]?.estado, luego[2]?.unidaA]).toEqual(['libre', 'libre', null]);
  });

  it('dos que ya pidieron no se juntan sin que alguien diga que sí', async () => {
    const mesera = s.como('Mesera');
    const una = await atender(s, 1, [['Sopa']]);
    const otra = await atender(s, 2, [['Agua']]);
    // Lo invitado también es una cuenta.
    await s.como('Gerente').hace(ponerCortesia, {
      cuentaId: otra.id, lineaId: otra.renglones[0]?.id ?? '', cortesia: { motivo: 'Cumpleaños' },
    });
    const mesas = [s.mesa(1), s.mesa(2)];
    expect(await mesera.intenta(unirMesas, { mesas })).toMatchObject({
      error: { datos: { regla: 'UNION_DE_MESAS_INVALIDA', queda: s.mesa(1), suma: s.mesa(2) } },
    });
    expect((await cuentas()).map((c) => c.estado)).toEqual(['confirmada', 'confirmada']);
    expect(await mesera.hace(unirMesas, { mesas, juntarCuentas: true })).toMatchObject({ cuentaId: una.id });
    expect((await cuentas()).map((c) => c.estado)).toEqual(['confirmada', 'absorbida']);
  });

  it('no une dos grupos, ni una por limpiar, ni una de otra sucursal', async () => {
    const mesera = s.como('Mesera');
    await abrir(1);
    await abrir(3);
    await mesera.hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    await mesera.hace(unirMesas, { mesas: [s.mesa(3), s.mesa(4)] });
    const unir = (...mesas: string[]) => mesera.intenta(unirMesas, { mesas });
    expect(await unir(s.mesa(2), s.mesa(4))).toMatchObject(regla('UNION_DE_MESAS_INVALIDA'));
    expect(await unir(s.mesa(1), s.mesa(2))).toMatchObject(regla('UNION_DE_MESAS_INVALIDA'));
    await mesera.hace(mesaPorLimpiar, { mesaId: s.mesa(5) });
    expect(await unir(s.mesa(1), s.mesa(5))).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await unir(s.mesa(1), s.ajena.mesaId)).toMatchObject(regla('MESA_NO_ENCONTRADA'));
  });

  it('el dueño sin aparato ve las dos sucursales, y aun así no las mezcla', async () => {
    const dueno = s.como('Dueña', { aparato: null });
    const { cuentaId } = await dueno.hace(abrirMesa, { mesaId: s.ajena.mesaId, personas: 1 });
    const [cuenta] = await obtenerDb()
      .selectFrom('ordenes')
      .select('sucursal_id')
      .where('id', '=', cuentaId)
      .execute();
    expect(cuenta?.sucursal_id).toBe(s.ajena.sucursalId);
    expect(await dueno.intenta(unirMesas, { mesas: [s.mesa(1), s.ajena.mesaId] })).toMatchObject(
      regla('UNION_DE_MESAS_INVALIDA'),
    );
    expect(await dueno.intenta(cambiarDeMesa, { cuentaId, mesaId: s.mesa(1) })).toMatchObject(
      regla('MESA_NO_ENCONTRADA'),
    );
  });

  it('dos aparatos uniendo cruzado: no se traban ni dejan una mesa en dos grupos', async () => {
    await abrir(1);
    await abrir(2);
    const intentos = await Promise.all([
      s.como('Mesera').intenta(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] }),
      s.como('Otro mesero').intenta(unirMesas, { mesas: [s.mesa(2), s.mesa(1)] }),
    ]);
    expect(intentos.filter((uno) => uno.ok)).toHaveLength(1);
    expect(intentos.find((uno) => !uno.ok)).toMatchObject(regla('UNION_DE_MESAS_INVALIDA'));
    expect((await cuentas()).map((c) => c.estado).sort()).toEqual(['absorbida', 'borrador']);
  });

  it('si abren una mesa justo mientras se une, su cuenta también se junta', async () => {
    await abrir(1, 2);
    let unir: Promise<unknown> = Promise.resolve();
    await conTransaccion(async (tx) => {
      // Otro aparato tiene la mesa 2 y todavía no termina: quien une ya la vio libre y espera.
      await tx.selectFrom('mesas').select('id').where('id', '=', s.mesa(2)).forUpdate().execute();
      unir = s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
      await new Promise((listo) => setTimeout(listo, 400));
      const { id } = await tx
        .insertInto('ordenes')
        .values({
          organizacion_id: s.negocio.organizacionId,
          sucursal_id: s.negocio.sucursalId,
          mesa_id: s.mesa(2),
          personas: 3,
          estrategia_captura: 'mesa',
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await tx
        .updateTable('mesas')
        .set({ estado: 'esperando_orden', orden_activa_id: id, personas_actuales: 3 })
        .where('id', '=', s.mesa(2))
        .execute();
    });
    await unir;
    expect((await cuentas()).map((c) => [c.estado, c.personas]).sort()).toEqual([
      ['absorbida', 3],
      ['borrador', 5],
    ]);
  });
});

describe('cambiar de mesa y pasarla', () => {
  it('la gente se va con su cuenta y la mesa que dejan queda por limpiar', async () => {
    const { cuentaId } = await abrir(1, 3);
    await s.como('Mesera').hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(4) });
    const mesas = await salon();
    expect(mesas[1]).toMatchObject({ estado: 'limpieza', cuentaId: null, personas: 0 });
    expect(mesas[4]).toMatchObject({ estado: 'esperando_orden', cuentaId, personas: 3, atiende: 'Mesera' });
    expect(await cuentas()).toMatchObject([{ mesa_id: s.mesa(4) }]);
  });

  it('se deshace mientras nadie haya limpiado la que dejaron, y sólo hacia ésa', async () => {
    const mesera = s.como('Mesera');
    const { cuentaId } = await abrir(1, 3);
    await mesera.hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(4) });
    await mesera.hace(mesaPorLimpiar, { mesaId: s.mesa(5) });
    const regresar = (numero: number) =>
      mesera.intenta(cambiarDeMesa, { cuentaId, mesaId: s.mesa(numero), deshacer: true });
    expect(await regresar(5)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await regresar(1)).toMatchObject({ ok: true });
    const mesas = await salon();
    // La que probaron nadie la usó: queda libre, no por limpiar.
    expect(mesas[4]).toMatchObject({ estado: 'libre', cuentaId: null });
    expect(mesas[1]).toMatchObject({ estado: 'esperando_orden', cuentaId, personas: 3 });

    await mesera.hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(2) });
    await mesera.hace(liberarMesa, { mesaId: s.mesa(1) });
    expect(await regresar(1)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect((await salon())[2]?.cuentaId).toBe(cuentaId);
  });

  it('no a una ocupada, ni a una de otra sucursal, ni desde mesas unidas', async () => {
    const { cuentaId } = await abrir(1);
    await abrir(2);
    const cambiar = (mesaId: string) => s.como('Mesera').intenta(cambiarDeMesa, { cuentaId, mesaId });
    expect(await cambiar(s.mesa(2))).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await cambiar(s.ajena.mesaId)).toMatchObject(regla('MESA_NO_ENCONTRADA'));
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(3)] });
    expect(await cambiar(s.mesa(5))).toMatchObject(regla('UNION_DE_MESAS_INVALIDA'));
  });

  it('dos cuentas hacia la misma mesa libre: sólo cabe una', async () => {
    const [una, otra] = [await abrir(1), await abrir(2)];
    const intentos = await Promise.all(
      [una, otra].map(({ cuentaId }) =>
        s.como('Mesera').intenta(cambiarDeMesa, { cuentaId, mesaId: s.mesa(3) }),
      ),
    );
    expect(intentos.filter((uno) => uno.ok)).toHaveLength(1);
    expect(intentos.find((uno) => !uno.ok)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
  });

  it('dos cuentas que se cruzan no se traban: cada una encuentra ocupada la otra', async () => {
    const [una, otra] = [await abrir(1), await abrir(2)];
    const intentos = await Promise.all([
      s.como('Mesera').intenta(cambiarDeMesa, { cuentaId: una.cuentaId, mesaId: s.mesa(2) }),
      s.como('Mesera').intenta(cambiarDeMesa, { cuentaId: otra.cuentaId, mesaId: s.mesa(1) }),
    ]);
    for (const uno of intentos) expect(uno).toMatchObject(regla('MESA_NO_DISPONIBLE'));
  });

  it('cuatro personas mueven a la misma gente: quien no pudo sabe que otra la movió', async () => {
    const { cuentaId } = await abrir(1);
    const intentos = await Promise.all(
      [2, 3, 4, 5].map((numero) =>
        s.como('Mesera').intenta(cambiarDeMesa, { cuentaId, mesaId: s.mesa(numero) }),
      ),
    );
    const movidas = intentos.filter((uno) => uno.ok).length;
    expect(movidas).toBeGreaterThan(0);
    for (const uno of intentos.filter((otro) => !otro.ok)) {
      expect(uno).toMatchObject({
        error: { codigo: 'CONFLICTO_ESTADO', mensaje: 'Alguien más movió esa mesa. Vuelve a intentarlo.' },
      });
    }
    // La cuenta está en una sola mesa, y cada una que dejó quedó por limpiar.
    const mesas = Object.values(await salon());
    expect(mesas.filter((una) => una?.cuentaId === cuentaId)).toHaveLength(1);
    expect(mesas.filter((una) => una?.estado === 'limpieza')).toHaveLength(movidas);
  });

  it('pasa la mesa a otra persona del piso, con todo su grupo, y lo deja escrito', async () => {
    const { cuentaId } = await abrir(1);
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    const pasar = (meseroId: string) => s.como('Mesera').intenta(pasarMesa, { cuentaId, meseroId });
    expect(await pasar(s.empleo('Cocinero'))).toMatchObject(regla('ACCESO_NO_ENCONTRADO'));
    expect(await pasar(s.empleo('Otro mesero'))).toMatchObject({ ok: true });
    expect(await pasar(s.empleo('Otro mesero'))).toMatchObject({ ok: true });
    expect(await pasar(s.empleo('Cajero'))).toMatchObject({ ok: true });
    const mesas = await salon();
    expect([mesas[1]?.atiende, mesas[2]?.atiende]).toEqual(['Cajero', 'Cajero']);
    const tramos = await obtenerDb()
      .selectFrom('relevos_atencion')
      .select(['empleado_id', 'hasta'])
      .where('orden_id', '=', cuentaId)
      .execute();
    expect(tramos).toHaveLength(3);
    expect(tramos.filter((tramo) => tramo.hasta === null)).toEqual([
      { empleado_id: s.empleo('Cajero'), hasta: null },
    ]);
  });

  it('el equipo del piso, sin la cocina, y dice quién eres', async () => {
    const { equipo } = await s.como('Mesera').hace(verEquipo, {});
    expect(equipo.map((uno) => [uno.nombre, uno.eresTu])).toEqual([
      ['Cajero', false],
      ['Dueña', false],
      ['Gerente', false],
      ['Mesera', true],
      ['Otro mesero', false],
    ]);
  });
});
