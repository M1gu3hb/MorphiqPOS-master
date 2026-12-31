import { randomUUID } from 'node:crypto';

import { ErrorDominio, type Rol } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb, type Transaccion } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { definirComando, type ContextoComando } from './definicion.ts';
import { comando } from './produccion.ts';
import { negocioDePrueba, type NegocioDePrueba } from './pruebas/negocio.ts';

/** El envoltorio contra Postgres de verdad: lo que un doble no puede asegurar. */

const PIMIENTA = 'p'.repeat(32);
let negocio: NegocioDePrueba;
beforeAll(async () => {
  negocio = await negocioDePrueba();
});
afterAll(cerrarDb);

const entrada = z.object({
  zona: z.string(),
  falla: z.boolean().default(false),
  /** Segundos que tarda, con la clave ya apartada. */
  tarda: z.number().default(0),
  mesaId: z.uuid().optional(),
});

/** Agrega una zona: algo real, fácil de contar. */
const agregarZona = definirComando({
  nombre: 'prueba.agregar_zona',
  entidad: 'zona',
  escribe: true,
  roles: ['dueno', 'cajero'] satisfies Rol[],
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas' },
  entrada,
  ejecutar: async ({ tx, ambito, auditar }: ContextoComando<Transaccion>, datos) => {
    const { id } = await tx
      .insertInto('zonas')
      .values({ organizacion_id: ambito.organizacionId, nombre: datos.zona })
      .returning('id')
      .executeTakeFirstOrThrow();
    auditar({ entidadId: id, payload: {} });
    if (datos.falla) throw new ErrorDominio('MESA_YA_ABIERTA', 'No se puede.');
    await sql`select pg_sleep(${datos.tarda})`.execute(tx);
    if (datos.mesaId === undefined) return { id, mesa: null };
    const mesa = await tx
      .selectFrom('mesas')
      .select('numero')
      .where('organizacion_id', '=', ambito.organizacionId)
      .where('id', '=', datos.mesaId)
      .executeTakeFirst();
    return { id, mesa: mesa?.numero ?? null };
  },
});

const correr = (datos: Partial<z.input<typeof entrada>>, clave: string, rol: Rol = 'cajero') =>
  comando(agregarZona, {
    entrada: { zona: 'Zona', ...datos },
    ambito: negocio.ambito(rol),
    idempotencyKey: clave,
    pimienta: PIMIENTA,
  });

const zonasLlamadas = async (nombre: string) =>
  (
    await obtenerDb()
      .selectFrom('zonas')
      .select('id')
      .where('organizacion_id', '=', negocio.organizacionId)
      .where('nombre', '=', nombre)
      .execute()
  ).length;

const rastros = (correlationId: string) =>
  obtenerDb()
    .selectFrom('auditoria')
    .select(['accion', 'entidad_id', 'payload', 'identidad_id'])
    .where('correlation_id', '=', correlationId)
    .execute();

describe('todo o nada', () => {
  it('si falla después de escribir, no queda la fila ni su rastro, y la clave queda libre', async () => {
    const clave = randomUUID();
    const mal = await correr({ zona: 'A medias', falla: true }, clave);
    expect(mal).toMatchObject({ ok: false, error: { codigo: 'REGLA_DE_NEGOCIO' } });
    expect(await zonasLlamadas('A medias')).toBe(0);
    expect(await rastros(mal.correlationId)).toEqual([]);

    expect(await correr({ zona: 'A medias' }, clave)).toMatchObject({ ok: true, reintento: false });
    expect(await zonasLlamadas('A medias')).toBe(1);
  });

  it('lo hecho y su rastro se confirman juntos', async () => {
    const r = await correr({ zona: 'Con rastro' }, randomUUID());
    const [fila, ...mas] = await rastros(r.correlationId);
    expect(mas).toEqual([]);
    expect(fila).toMatchObject({
      accion: 'prueba.agregar_zona',
      identidad_id: negocio.ambito('cajero').identidadId,
      payload: { resultado: 'ok', rol: 'cajero' },
    });
  });

  it('un rechazo por permiso queda anotado aunque no haya transacción', async () => {
    const r = await correr({}, randomUUID(), 'mesero');
    expect(r).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
    expect(await rastros(r.correlationId)).toMatchObject([{ payload: { resultado: 'denegado' } }]);
  });
});

describe('repetido y a la vez', () => {
  it('la misma clave, diez veces a la vez: una sola escritura y la misma respuesta', async () => {
    const clave = randomUUID();
    const todas = await Promise.all(
      Array.from({ length: 10 }, () => correr({ zona: 'Carrera' }, clave)),
    );
    expect(todas.every((r) => r.ok)).toBe(true);
    expect(todas.filter((r) => r.ok && !r.reintento)).toHaveLength(1);
    expect(new Set(todas.map((r) => (r.ok ? r.datos.id : null))).size).toBe(1);
    expect(await zonasLlamadas('Carrera')).toBe(1);
  });

  it('si la primera sigue corriendo, la segunda la espera y contesta lo mismo', async () => {
    const clave = randomUUID();
    const dos = await Promise.all([
      correr({ zona: 'Espera', tarda: 0.5 }, clave),
      correr({ zona: 'Espera', tarda: 0.5 }, clave),
    ]);
    expect(dos.map((r) => r.ok && r.reintento).sort()).toEqual([false, true]);
    expect(await zonasLlamadas('Espera')).toBe(1);
  });

  it('si la primera no termina en tres segundos, la segunda no se queda colgada', async () => {
    const clave = randomUUID();
    const dos = await Promise.all([
      correr({ zona: 'Atorada', tarda: 5 }, clave),
      correr({ zona: 'Atorada', tarda: 5 }, clave),
    ]);
    expect(dos.map((r) => (r.ok ? 'ok' : r.error.codigo)).sort()).toEqual(['COMANDO_EN_CURSO', 'ok']);
    expect(await zonasLlamadas('Atorada')).toBe(1);
  });

  it('la misma clave con otros datos es un conflicto y no escribe', async () => {
    const clave = randomUUID();
    await correr({ zona: 'Primera' }, clave);
    const r = await correr({ zona: 'Segunda' }, clave);
    expect(r).toMatchObject({ ok: false, error: { codigo: 'IDEMPOTENCIA_CONFLICTO' } });
    expect(await zonasLlamadas('Segunda')).toBe(0);
  });
});

describe('el negocio y la sucursal', () => {
  const primeraMesa = (organizacionId: string) =>
    obtenerDb()
      .selectFrom('mesas')
      .select('id')
      .where('organizacion_id', '=', organizacionId)
      .executeTakeFirstOrThrow();

  it('la mesa de su sucursal la ve; la de otra es como si no existiera, también para el dueño', async () => {
    const { id: mesaId } = await primeraMesa(negocio.organizacionId);
    expect(await correr({ mesaId }, randomUUID())).toMatchObject({ datos: { mesa: 2 } });

    const otra = await obtenerDb()
      .insertInto('sucursales')
      .values({ organizacion_id: negocio.organizacionId, nombre: 'Otra' })
      .returning('id')
      .executeTakeFirstOrThrow();
    for (const rol of ['cajero', 'dueno'] as const) {
      const r = await comando(agregarZona, {
        entrada: { zona: 'Desde la otra', mesaId },
        ambito: negocio.ambito(rol, { sucursalId: otra.id }),
        idempotencyKey: randomUUID(),
        pimienta: PIMIENTA,
      });
      expect(r).toMatchObject({ ok: true, datos: { mesa: null } });
    }
  });

  it('con el módulo apagado, otro giro o el negocio de baja, no corre', async () => {
    const otro = await negocioDePrueba();
    const probar = () =>
      comando(agregarZona, {
        entrada: { zona: 'No' },
        ambito: otro.ambito('cajero'),
        idempotencyKey: randomUUID(),
        pimienta: PIMIENTA,
      });
    const cambiar = (cambio: { giro: string; paquete: string } | { activa: boolean }) =>
      obtenerDb()
        .updateTable('organizaciones')
        .set(cambio)
        .where('id', '=', otro.organizacionId)
        .execute();
    const cerrado = { ok: false, error: { codigo: 'PAQUETE_NO_INCLUYE' } };

    await obtenerDb()
      .insertInto('organizacion_modulos')
      .values({ organizacion_id: otro.organizacionId, modulo: 'mesas', activo: false })
      .execute();
    expect(await probar()).toMatchObject(cerrado);
    await sql`delete from organizacion_modulos where organizacion_id = ${otro.organizacionId}`.execute(
      obtenerDb(),
    );
    expect(await probar()).toMatchObject({ ok: true });

    await cambiar({ giro: 'tienda', paquete: 'tienda' });
    expect(await probar()).toMatchObject(cerrado);
    await cambiar({ giro: 'restaurante', paquete: 'restaurante' });
    await cambiar({ activa: false });
    expect(await probar()).toMatchObject(cerrado);
  });
});
