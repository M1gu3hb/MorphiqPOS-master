import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { sacarDatos } from './sacar.ts';

/** Lo que se descarga: qué trae cada tabla, quién se lo puede llevar, y que quede dicho. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const sacar = (que: readonly string[], clave = randomUUID()) => s.como('Dueña', { clave }).hace(sacarDatos, { que } as never);
const cliente = (nombre: string, telefono: string, organizacionId = s.negocio.organizacionId) =>
  obtenerDb().insertInto('clientes').values({ organizacion_id: organizacionId, nombre, telefono }).execute();
const guardado = async (clave: string) => {
  const { rows } = await sql<{ todo: string }>`
    select to_jsonb(c)::text as todo from comandos_ejecutados c where to_jsonb(c)::text like ${`%${clave}%`}`.execute(obtenerDb());
  return rows.map(({ todo }) => todo).join();
};

describe('sacar datos', () => {
  it('la carta trae cada platillo con su sección y su precio en pesos', async () => {
    const { carta, ventas, clientes } = await sacar(['carta']);
    expect(carta?.[0]).toEqual(['Nombre', 'Sección', 'Precio', 'Descripción']);
    expect(carta?.find(([nombre]) => nombre === 'Sopa')?.[2]).toBe('96.33');
    expect([ventas, clientes]).toEqual([undefined, undefined]);
  });

  it('cada venta es un renglón, con su propina aparte; la abierta todavía no es venta', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const { id } = await atender(s, 1, [['Sopa']]);
    await cajero.hace(cobrar, {
      cuentaId: id, totalCentavos: 9_633, pagos: [{ metodo: 'efectivo', montoCentavos: 9_633, propinaCentavos: 505 }],
    });
    await atender(s, 2, [['Agua']]);
    const { ventas = [] } = await sacar(['ventas']);
    expect(ventas).toHaveLength(2);
    const [titulos = [], fila = []] = ventas;
    const suya = Object.fromEntries(titulos.map((titulo, lugar) => [titulo, fila[lugar]]));
    expect(suya).toMatchObject({
      Ticket: '1', Dónde: 'Mesa 1', 'Cómo se pagó': 'efectivo', Total: '96.33', Propina: '5.05', Devuelto: '0.00',
      'Cómo quedó': 'Cobrada', Atendió: 'Mesera', Cobró: 'Cajero',
    });
    expect(suya['Día']).toMatch(/^\d{4}-\d\d-\d\d$/);
  });

  it('los clientes son los de este negocio, y sus teléfonos no se quedan en ninguna otra tabla', async () => {
    const otro = await servicioDePrueba();
    await cliente('Rosa', '4771234567');
    await cliente('Ajeno', '4770000000', otro.negocio.organizacionId);
    const clave = randomUUID();
    const { clientes } = await sacar(['clientes'], clave);
    expect(clientes?.slice(1)).toEqual([['Rosa', '4771234567', '', 0, '0.00']]);
    expect(await guardado(clave)).not.toContain('4771234567');
    // Quien reintenta con la misma clave no recibe un archivo a medias: recibe nada, y lo vuelve a pedir.
    expect(await sacar(['clientes'], clave)).toEqual({});
  });

  it('queda dicho quién sacó qué, sin decir de quiénes', async () => {
    await cliente('Rosa', '4771234567');
    await sacar(['clientes', 'carta', 'clientes']);
    const anotado = await obtenerDb()
      .selectFrom('auditoria').select('payload').where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'datos.sacar').executeTakeFirstOrThrow();
    expect(anotado.payload).toMatchObject({ cuantos: { clientes: 1 } });
    expect(JSON.stringify(anotado.payload)).not.toMatch(/Rosa|4771234567/);
  });

  it('gerencia no se los puede llevar', async () => {
    for (const quien of ['Gerente', 'Cajero', 'Mesera'] as const) {
      expect(await s.como(quien).intenta(sacarDatos, { que: ['clientes'] })).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
    }
  });

  it('si no caben, lo dice en vez de entregar una parte', async () => {
    await sql`insert into clientes (organizacion_id, nombre)
              select ${s.negocio.organizacionId}, 'Cliente ' || n from generate_series(1, 20001) n`.execute(obtenerDb());
    expect(await s.como('Dueña').intenta(sacarDatos, { que: ['clientes'] })).toMatchObject(regla('CONFIGURACION_CONFLICTO'));
  });
});
