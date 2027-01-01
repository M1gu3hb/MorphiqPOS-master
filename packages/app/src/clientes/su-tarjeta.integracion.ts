import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { canjear } from '../fidelidad/canjear.ts';
import { ponerDelEquipo } from '../fidelidad/de-quien-es.ts';
import { deshacerDeTarjeta } from '../fidelidad/deshacer.ts';
import { usarPremioEnCuenta } from '../fidelidad/premio-en-cuenta.ts';
import { sumar, sumarAMano } from '../fidelidad/sumar.ts';
import { verTarjeta } from '../fidelidad/ver.ts';
import { atender } from '../pruebas/atender.ts';
import { losClientes } from '../pruebas/clientes.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { cobrada, encender, noPorque, ponerTarjeta } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { anadirCliente, borrarCliente, corregirCliente, unirClientes } from './cambiar.ts';

afterAll(cerrarDb);

/** Una sola persona: lo que se le hace a la ficha le pasa a su tarjeta. Los teléfonos son inventados. */

const [ROSA, OTRO, NUEVO] = ['5527184421', '5527184422', '5527184423'];

let s: Servicio;
let c: ReturnType<typeof losClientes>;
beforeEach(async () => {
  s = await servicioDePrueba();
  c = losClientes(s);
  await encender(s, { topes: { porDia: 5 } });
});
const gerente = () => s.como('Gerente');
/** Las que tienen dueño, con lo que dicen de él. */
const tarjetas = () =>
  obtenerDb().selectFrom('fidelidad_tarjetas').select(['id', 'nombre', 'telefono'])
    .where('organizacion_id', '=', s.negocio.organizacionId).where('borrada_en', 'is', null).orderBy('telefono').execute();
const lleva = async (tarjeta: string) => (await s.como('Mesera').hace(verTarjeta, { tarjeta })).avance;
const mano = (tarjeta: string, cuanto: number) =>
  gerente().hace(sumarAMano, { tarjeta, cuanto, motivo: 'Tarjeta de papel' });
const con = async (telefono: string, nombre: string, cuantas: number) => {
  const { id } = await ponerTarjeta(s, { nombre, telefono });
  for (let van = 0; van < cuantas; van += 3) await mano(id, Math.min(3, cuantas - van));
  return id;
};
const unir = (queda: string, seVa: string) => gerente().hace(unirClientes, { queda, seVa });
/** Nada de esas personas quedó en la tarjeta, el rastro ni las respuestas guardadas. */
const donde = async (texto: string) => {
  const { rows } = await sql<{ n: number }>`
    select (select count(*) from fidelidad_tarjetas t where t.organizacion_id = ${s.negocio.organizacionId} and to_jsonb(t)::text like ${`%${texto}%`})
         + (select count(*) from fidelidad_movimientos m where m.organizacion_id = ${s.negocio.organizacionId} and to_jsonb(m)::text like ${`%${texto}%`})
         + (select count(*) from auditoria a where a.organizacion_id = ${s.negocio.organizacionId} and a.payload::text like ${`%${texto}%`})
         + (select count(*) from comandos_ejecutados e where e.organizacion_id = ${s.negocio.organizacionId} and to_jsonb(e)::text like ${`%${texto}%`}) as n
  `.execute(obtenerDb());
  return Number(rows[0]?.n);
};

describe('al unir dos fichas', () => {
  it('los sellos se suman en la que queda, y si entre las dos llegan a un premio, se gana', async () => {
    const [rosa, otra] = [await c.alta('Rosa Medina', ROSA), await c.alta('Rosita', OTRO)];
    const [queda, seVa] = [await con(ROSA, 'Rosa', 3), await con(OTRO, 'Rosita', 2)];
    await unir(rosa, otra);
    expect(await tarjetas()).toEqual([{ id: queda, nombre: 'Rosa Medina', telefono: ROSA }]);
    expect(await lleva(queda)).toMatchObject({ saldo: 5, ganados: [{ premio: { id: 'cafe' } }] });
    expect(await s.como('Mesera').intenta(verTarjeta, { tarjeta: seVa })).toMatchObject(noPorque('sin-tarjeta'));
    expect(await donde(OTRO)).toBe(0);
  });

  it('un premio sin usar pasa con ella y se usa una sola vez', async () => {
    const [rosa, otra] = [await c.alta('Rosa', ROSA), await c.alta('Rosita', OTRO)];
    const [queda] = [await con(ROSA, 'Rosa', 1), await con(OTRO, 'Rosita', 5)];
    await unir(rosa, otra);
    const { saldo, ganados } = await lleva(queda);
    expect([saldo, ganados.length]).toEqual([6, 1]);
    const usar = { tarjeta: queda, premio: ganados[0]?.id ?? '', vio: { saldo: 0, en: 0 } };
    expect(await gerente().intenta(canjear, usar)).toMatchObject({ ok: true });
    expect(await gerente().intenta(canjear, usar)).toMatchObject(noPorque('ya-canjeado'));
  });

  it('lo que sumó una cuenta suya se sigue quitando al cancelarla', async () => {
    const [rosa, otra] = [await c.alta('Rosa', ROSA), await c.alta('Rosita', OTRO)];
    await c.viene(rosa, [['Sopa', 1]]);
    const cuentaId = await c.viene(otra, [['Agua', 1]], 2);
    await unir(rosa, otra);
    const [{ id: queda = '' } = { id: '' }] = await tarjetas();
    expect((await lleva(queda)).saldo).toBe(2);
    await s.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId, motivo: 'Se cobró de más' });
    expect((await lleva(queda)).saldo).toBe(1);
  });

  it('si sólo una tenía tarjeta, o la que queda está vacía, se queda la que lleva algo, con sus datos de ahora', async () => {
    const [rosa, otra] = [await c.alta('Rosa', ROSA), await c.alta('Rosita', OTRO)];
    const suya = await con(OTRO, 'Rosita', 2);
    await unir(rosa, otra);
    expect(await tarjetas()).toEqual([{ id: suya, nombre: 'Rosa', telefono: ROSA }]);

    const tercera = await c.alta('Rous', NUEVO);
    await con(NUEVO, 'Rous', 0);
    await unir(tercera, rosa);
    expect(await tarjetas()).toEqual([{ id: suya, nombre: 'Rous', telefono: NUEVO }]);
    expect((await lleva(suya)).saldo).toBe(2);
  });

  it('con el mismo teléfono ya era la misma; y la que hereda el teléfono hereda la tarjeta', async () => {
    const suya = await con(ROSA, 'Rosa', 2);
    const [sin, otra] = [await c.alta('Rosa Medina'), await c.alta('Rosita', ROSA)];
    await unir(sin, otra);
    expect(await tarjetas()).toEqual([{ id: suya, nombre: 'Rosa Medina', telefono: ROSA }]);
    expect((await lleva(suya)).saldo).toBe(2);
  });

  it('lo que ya venció no revive, y lo que en una valía sigue valiendo en la otra', async () => {
    const [rosa, otra, tercera] = [await c.alta('Rosa', ROSA), await c.alta('Rosita', OTRO), await c.alta('Rous', NUEVO)];
    const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000);
    const entonces = (tarjeta: string, cuanto: number, dias: number) =>
      s.como('Gerente', { ahora: hace(dias) }).hace(sumarAMano, { tarjeta, cuanto, motivo: 'Tarjeta de papel' });
    const [deRosa, vencida, conPremio] = [await con(ROSA, 'Rosa', 0), await con(OTRO, 'Rosita', 0), await con(NUEVO, 'Rous', 5)];
    await entonces(vencida, 3, 500);
    await entonces(deRosa, 3, 500);
    // Vuelve: lo de antes venció, y eso queda escrito después del premio de la tercera.
    await mano(deRosa, 1);
    await unir(rosa, otra);
    expect((await lleva(deRosa)).saldo).toBe(1);
    await unir(rosa, tercera);
    expect(await lleva(deRosa)).toMatchObject({ saldo: 6, ganados: [{ premio: { id: 'cafe' } }] });
    expect(await tarjetas()).toEqual([{ id: deRosa, nombre: 'Rosa', telefono: ROSA }]);
    expect(conPremio).not.toBe(deRosa);
  });

  it('si una era de alguien del equipo, la que queda también pide a gerencia', async () => {
    const [rosa, otra] = [await c.alta('Rosa', ROSA), await c.alta('Rosita', OTRO)];
    const [queda, seVa] = [await con(ROSA, 'Rosa', 1), await con(OTRO, 'Rosita', 1)];
    await s.como('Dueña').hace(ponerDelEquipo, { tarjeta: seVa, empleadoId: s.empleo('Mesera') });
    await unir(rosa, otra);
    expect((await s.como('Otro mesero').hace(verTarjeta, { tarjeta: queda })).delEquipo).toBe(true);
  });
});

describe('al borrar la ficha', () => {
  it('se van también de la tarjeta su nombre y su teléfono; lo que pasó queda sin nadie', async () => {
    const rosa = await c.alta('Rosa Medina', ROSA);
    await c.viene(rosa, [['Sopa', 1]]);
    const [{ id = '' } = { id: '' }] = await tarjetas();
    await s.como('Dueña').hace(borrarCliente, { cliente: rosa });
    expect(await tarjetas()).toEqual([]);
    expect([await donde(ROSA), await donde('Rosa Medina')]).toEqual([0, 0]);
    expect(await s.como('Mesera').intenta(verTarjeta, { tarjeta: id })).toMatchObject(noPorque('sin-tarjeta'));
    // Si vuelve con el mismo teléfono, empieza de cero.
    await c.viene(await c.alta('Rosa', ROSA), [['Sopa', 1]], 2);
    const [nueva] = await tarjetas();
    expect(nueva?.id).not.toBe(id);
    expect((await lleva(nueva?.id ?? '')).saldo).toBe(1);
  });

  it('si otra ficha tiene ese teléfono, la tarjeta se queda con ella y dice su nombre; con el programa apagado, igual', async () => {
    const [una, otra] = [await c.alta('Rosa Medina', ROSA), (
      await gerente().hace(anadirCliente, { nombre: 'Beto Medina', telefono: ROSA, aunqueYaEste: true })
    ).cliente];
    const suya = await con(ROSA, 'Rosa Medina', 2);
    await encender(s, { encendido: false });
    await s.como('Dueña').hace(borrarCliente, { cliente: una });
    expect(await tarjetas()).toEqual([{ id: suya, nombre: 'Beto Medina', telefono: ROSA }]);
    await s.como('Dueña').hace(borrarCliente, { cliente: otra });
    expect(await tarjetas()).toEqual([]);
  });
});

describe('al corregir la ficha', () => {
  it('su tarjeta dice el nombre y el teléfono nuevos, y lleva lo mismo', async () => {
    const rosa = await c.alta('Rosa', ROSA);
    const suya = await con(ROSA, 'Rosa', 2);
    await gerente().hace(corregirCliente, { cliente: rosa, nombre: 'Rosa Medina' });
    expect(await tarjetas()).toEqual([{ id: suya, nombre: 'Rosa Medina', telefono: ROSA }]);
    await gerente().hace(corregirCliente, { cliente: rosa, telefono: NUEVO });
    expect(await tarjetas()).toEqual([{ id: suya, nombre: 'Rosa Medina', telefono: NUEVO }]);
    expect((await lleva(suya)).saldo).toBe(2);
    expect(await donde(ROSA)).toBe(0);
  });

  it('si el teléfono nuevo ya tenía tarjeta, se juntan', async () => {
    const rosa = await c.alta('Rosa', ROSA);
    const [, alla] = [await con(ROSA, 'Rosa', 2), await con(NUEVO, 'La de papel', 1)];
    await gerente().hace(corregirCliente, { cliente: rosa, telefono: NUEVO });
    expect(await tarjetas()).toEqual([{ id: alla, nombre: 'Rosa', telefono: NUEVO }]);
    expect((await lleva(alla)).saldo).toBe(3);
  });

  it('quitarle el teléfono con algo juntado se detiene y no cambia nada; sin nada, la tarjeta se borra', async () => {
    const rosa = await c.alta('Rosa', ROSA);
    const suya = await con(ROSA, 'Rosa', 1);
    const quitar = () => gerente().intenta(corregirCliente, { cliente: rosa, telefono: null });
    expect(await quitar()).toMatchObject({ ok: false });
    expect((await c.ficha(rosa)).telefono).toBe(ROSA);
    expect(await tarjetas()).toHaveLength(1);
    const [{ id: movimiento = '' } = { id: '' }] = await obtenerDb()
      .selectFrom('fidelidad_movimientos').select('id').where('tarjeta_id', '=', suya).execute();
    await gerente().hace(deshacerDeTarjeta, { movimiento });
    expect(await quitar()).toMatchObject({ ok: true });
    expect(await tarjetas()).toEqual([]);
  });
});

describe('de quién acaba siendo lo juntado', () => {
  const GERENTE = '5527184424';
  let [rosa, suya] = ['', ''];
  beforeEach(async () => {
    [rosa, suya] = [await c.alta('Rosa', ROSA), await con(ROSA, 'Rosa', 5)];
  });
  const esDe = (tarjeta: string, quien: 'Gerente' | 'Dueña') =>
    s.como('Dueña').hace(ponerDelEquipo, { tarjeta, empleadoId: s.empleo(quien) });
  const rastro = async (accion: string) =>
    (await obtenerDb().selectFrom('auditoria').select('payload').where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', accion).orderBy('created_at', 'desc').executeTakeFirst())?.payload;

  it('lo de otra persona no pasa a la tarjeta de quien lo hace, ni al corregir ni al unir; que sea alguien más', async () => {
    const ficha = await c.alta('Gerente', GERENTE);
    await esDe(await con(GERENTE, 'Gerente', 0), 'Gerente');
    const antes = await tarjetas();
    const corregir = { cliente: rosa, telefono: GERENTE, aunqueYaEste: true };
    expect(await gerente().intenta(corregirCliente, corregir)).toMatchObject(noPorque('es-tuya'));
    expect(await gerente().intenta(unirClientes, { queda: ficha, seVa: rosa })).toMatchObject(noPorque('es-tuya'));
    expect(await gerente().intenta(unirClientes, { queda: rosa, seVa: ficha })).toMatchObject(noPorque('es-tuya'));
    expect(await tarjetas()).toEqual(antes);
    expect((await c.ficha(rosa)).telefono).toBe(ROSA);
    expect(await s.como('Dueña').intenta(unirClientes, { queda: ficha, seVa: rosa })).toMatchObject({ ok: true });
  });

  it('tampoco si es suya sólo por su teléfono, y todavía no tenía', async () => {
    await sql`update personas p set telefono = ${GERENTE} from empleos e
               where e.persona_id = p.id and e.id = ${s.empleo('Gerente')}`.execute(obtenerDb());
    expect(await gerente().intenta(corregirCliente, { cliente: rosa, telefono: GERENTE })).toMatchObject(noPorque('es-tuya'));
    expect(await s.como('Dueña').intenta(corregirCliente, { cliente: rosa, telefono: GERENTE })).toMatchObject({ ok: true });
  });

  it('la que ya era suya cambia de número, y una sin nada se une con la suya', async () => {
    await esDe(suya, 'Gerente');
    expect(await gerente().intenta(corregirCliente, { cliente: rosa, telefono: GERENTE })).toMatchObject({ ok: true });
    const vacia = await c.alta('Rosita', OTRO);
    await con(OTRO, 'Rosita', 0);
    expect(await gerente().intenta(unirClientes, { queda: rosa, seVa: vacia })).toMatchObject({ ok: true });
    expect((await lleva(suya)).saldo).toBe(5);
  });

  it('la dueña, si no hay nadie más de gerencia, sí', async () => {
    const ficha = await c.alta('Dueña', GERENTE);
    await esDe(await con(GERENTE, 'Dueña', 1), 'Dueña');
    const une = () => s.como('Dueña').intenta(unirClientes, { queda: ficha, seVa: rosa });
    expect(await une()).toMatchObject(noPorque('es-tuya'));
    await obtenerDb().updateTable('empleos').set({ activo: false }).where('id', '=', s.empleo('Gerente')).execute();
    expect(await une()).toMatchObject({ ok: true });
  });

  it('en el rastro queda cuánto pasó, y nunca de quién', async () => {
    await gerente().hace(corregirCliente, { cliente: rosa, telefono: NUEVO });
    expect(await rastro('cliente.corregir')).toMatchObject({ cambio: ['telefono'], tarjeta: { saldo: 5, premios: 1 } });
    await unir(await c.alta('Rosita', OTRO), rosa);
    expect(await rastro('cliente.unir')).toMatchObject({ cuentas: 0, tarjeta: { saldo: 5, premios: 1 } });
    expect([await donde(NUEVO), await donde(ROSA)]).toEqual([0, 0]);
  });
});

describe('unir sus fichas y lo que falta por regresar', () => {
  const caja = () => s.como('Cajero', { aparato: 'caja' });
  const dos = async (cuantasLaQueSeVa: number) => {
    const [rosa, otra] = [await c.alta('Rosa', ROSA), await c.alta('Rosita', OTRO)];
    const [queda, seVa] = [await con(ROSA, 'Rosa', 1), await con(OTRO, 'Rosita', cuantasLaQueSeVa)];
    return { queda, seVa, une: { queda: rosa, seVa: otra } };
  };
  /** Un premio ya puesto en una cuenta que sigue abierta. Contesta cómo quitarlo. */
  const usado = async (tarjeta: string) => {
    const { id: cuentaId } = await atender(s, 1, [['Agua']]);
    const [renglon] = (await s.como('Mesera').hace(verCuenta, { cuentaId })).renglones;
    const { ganados } = await lleva(tarjeta);
    const { renglonId } = await gerente().hace(usarPremioEnCuenta, {
      cuentaId, lineaId: renglon?.id ?? '', tarjeta, premio: ganados.at(-1)?.id ?? '', vio: { saldo: 0, en: 0 },
    });
    return () => gerente().intenta(ponerCortesia, { cuentaId, lineaId: renglonId, cortesia: null });
  };

  it('el premio usado en una cuenta abierta vuelve a la que quedó, aunque la otra ya no llevara nada', async () => {
    const { queda, seVa, une } = await dos(8);
    for (const { id: premio } of (await lleva(seVa)).ganados.slice(0, 1)) {
      await gerente().hace(canjear, { tarjeta: seVa, premio, vio: { saldo: 0, en: 0 } });
    }
    const quitar = await usado(seVa);
    expect(await lleva(seVa)).toMatchObject({ saldo: 0, ganados: [] });
    await unir(une.queda, une.seVa);
    expect(await lleva(queda)).toMatchObject({ saldo: 1, ganados: [] });
    expect(await quitar()).toMatchObject({ ok: true });
    expect(await lleva(queda)).toMatchObject({ saldo: 1, ganados: [{ premio: { id: 'postre' } }] });
  });

  it('quitar el premio mientras se unen: lo busca donde quedó', async () => {
    const { queda, seVa, une } = await dos(4);
    const quitar = await usado(seVa);
    const [u, q] = await mientrasGuarda((antesDeGuardar) => s.como('Gerente', { antesDeGuardar }).intenta(unirClientes, une), quitar);
    expect([u.ok, q.ok]).toEqual([true, true]);
    expect((await lleva(queda)).ganados).toHaveLength(1);
  });

  /** Una cuenta que sumó en la que se va, y lo que se le hace mientras se unen. Contesta lo que lleva la que quedó. */
  const mientrasSeUnen = async (que: (cuentaId: string) => Promise<{ readonly ok: boolean }>) => {
    await caja().hace(abrirCaja, { fondoCentavos: 0 });
    const { queda, seVa, une } = await dos(1);
    const cuentaId = await cobrada(s, 1, [['Sopa', 1]]);
    await caja().hace(sumar, { tarjeta: seVa, cuentaId });
    const [u, q] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Gerente', { antesDeGuardar }).intenta(unirClientes, une),
      () => que(cuentaId),
    );
    expect([u.ok, q.ok]).toEqual([true, true]);
    return (await lleva(queda)).saldo;
  };

  it('cancelar el cobro mientras se unen: lo que sumó se quita', async () => {
    const cancela = (cuentaId: string) =>
      s.como('Gerente', { aparato: 'caja' }).intenta(cancelarCobro, { cuentaId, motivo: 'Se cobró de más' });
    expect(await mientrasSeUnen(cancela)).toBe(2);
  });

  it('devolver la venta mientras se unen: también', async () => {
    const devuelve = async (cuentaId: string) => {
      const { version } = await gerente().hace(verVenta, { cuentaId });
      return s.como('Cajero', { aparato: 'caja', autoriza: 'Gerente' }).intenta(devolverVenta, {
        cuentaId, version, todo: true, renglones: [], propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal',
      });
    };
    expect(await mientrasSeUnen(devuelve)).toBe(2);
  });
});
