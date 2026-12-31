import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { unirMesas } from '../mesas/unir.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { losClientes } from '../pruebas/clientes.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { nombrarCuenta } from '../venta/nombrar.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { borrarCliente } from './cambiar.ts';
import { ponerCliente, ponerClienteNuevo } from './en-la-cuenta.ts';

afterAll(cerrarDb);

/** El cliente de una cuenta: ponerlo, cambiarlo, quitarlo, y que la visita sea suya. */

const SOPA = 9_633;
let s: Servicio;
let c: ReturnType<typeof losClientes>;
let cuentaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  c = losClientes(s);
  ({ id: cuentaId } = await atender(s, 1, [['Sopa']]));
});
const mesera = () => s.como('Mesera');
const pone = (clienteId: string | null, id = cuentaId) => mesera().intenta(ponerCliente, { cuentaId: id, clienteId });
const deQuien = async (id = cuentaId) => (await mesera().hace(verCuenta, { cuentaId: id })).clienteId;

describe('el cliente de la cuenta', () => {
  it('se pone, se cambia y se quita, y no cambia lo que se cobra', async () => {
    const [rosa, luis] = [await c.alta('Rosa', '5527184406'), await c.alta('Luis')];
    expect(await deQuien()).toBeNull();
    expect(await pone(rosa)).toMatchObject({ ok: true, datos: { id: cuentaId, clienteId: rosa, totalCentavos: SOPA } });
    await pone(luis);
    expect(await deQuien()).toBe(luis);
    await pone(null);
    expect(await deQuien()).toBeNull();
  });

  it('la visita y lo que gastó son de quien estaba al cobrarla; ya cobrada no se le cambia', async () => {
    const [rosa, luis] = [await c.alta('Rosa'), await c.alta('Luis')];
    const cobrada = await c.viene(rosa, [['Sopa']], 2);
    expect(await pone(luis, cobrada)).toMatchObject(regla('ORDEN_NO_EDITABLE'));
    expect(await c.ficha(rosa)).toMatchObject({ visitas: 1, gastadoCentavos: SOPA, ultimoPedido: 'Sopa' });
    expect(await c.ficha(luis)).toMatchObject({ visitas: 0, gastadoCentavos: 0 });
  });

  it('uno nuevo se da de alta y queda puesto de una vez, o no pasa nada', async () => {
    const nuevo = (nombre: string, telefono: string) => mesera().intenta(ponerClienteNuevo, { cuentaId, nombre, telefono });
    expect(await nuevo('Rosa', '55 2718 4406')).toMatchObject({ ok: true });
    const [rosa] = await c.lista();
    expect(rosa).toMatchObject({ nombre: 'Rosa', telefono: '5527184406', mesa: 1 });
    expect(await deQuien()).toBe(rosa?.id);
    // Ya es cliente: no se hace otra ficha, y la cuenta se queda como estaba.
    await pone(null);
    expect(await nuevo('Rosa M.', '5527184406')).toMatchObject(regla('CLIENTE_YA_ESTA'));
    expect(await c.lista()).toHaveLength(1);
    expect(await deQuien()).toBeNull();
  });

  it('sigue a la cuenta si cambia de mesa; al juntar mesas se queda el que haya', async () => {
    const [rosa, luis] = [await c.alta('Rosa'), await c.alta('Luis')];
    await pone(rosa);
    await mesera().hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(3) });
    expect(await c.lista('rosa')).toMatchObject([{ mesa: 3 }]);
    // La que ya tenía consumo se queda con la cuenta y no traía a nadie: pasa el de la otra.
    const { id: sinNadie } = await atender(s, 4, [['Agua']]);
    const { cuentaId: juntas } = await mesera().hace(unirMesas, { mesas: [s.mesa(4), s.mesa(3)], juntarCuentas: true });
    expect([juntas, await deQuien(juntas)]).toEqual([sinNadie, rosa]);
    // Si las dos traen, manda el de la cuenta que se queda.
    const { id: conLuis } = await atender(s, 5, [['Agua']]);
    await pone(luis, conLuis);
    await mesera().hace(unirMesas, { mesas: [s.mesa(4), s.mesa(5)], juntarCuentas: true });
    expect(await deQuien(juntas)).toBe(rosa);
    expect(await c.lista('luis')).toMatchObject([{ mesa: null }]);
  });

  it('si se juntó con otra mesa y luego lo borran, su nombre tampoco se queda en la cuenta que se juntó', async () => {
    const rosa = await c.alta('Rosalinda');
    await pone(rosa);
    await mesera().hace(nombrarCuenta, { cuentaId, nombre: 'Rosalinda' });
    await atender(s, 4, [['Agua']]);
    await mesera().hace(unirMesas, { mesas: [s.mesa(4), s.mesa(1)], juntarCuentas: true });
    await s.como('Dueña').hace(borrarCliente, { cliente: rosa });
    const cuentas = await obtenerDb().selectFrom('ordenes').selectAll().where('organizacion_id', '=', s.negocio.organizacionId).execute();
    expect(cuentas.map(({ cliente_nombre, cliente_id }) => [cliente_nombre, cliente_id])).toEqual([[null, null], [null, null]]);
  });

  it('no se le pone a un pedido para llevar, ni a la cuenta de otra sucursal, ni alguien que no está', async () => {
    const rosa = await c.alta('Rosa');
    const { id: pedido } = await mesera().hace(abrirParaLlevar, { nombre: 'Ramón' });
    expect(await pone(rosa, pedido)).toMatchObject(regla('TRANSICION_INVALIDA'));
    expect(await s.como('Dueña', { aparato: 'alla' }).intenta(ponerCliente, { cuentaId, clienteId: rosa })).toMatchObject(regla('ORDEN_NO_ENCONTRADA'));
    expect(await s.como('Cocinero').intenta(ponerCliente, { cuentaId, clienteId: rosa })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    const ajeno = await losClientes(await servicioDePrueba()).alta('Ajeno');
    expect(await pone(ajeno)).toMatchObject(regla('CLIENTE_NO_ENCONTRADO'));
    await s.como('Dueña').hace(borrarCliente, { cliente: rosa });
    expect(await pone(rosa)).toMatchObject(regla('CLIENTE_NO_ENCONTRADO'));
    expect(await deQuien()).toBeNull();
  });

  it('si lo borran mientras se le pone, no queda puesto', async () => {
    const rosa = await c.alta('Rosa');
    for (let vuelta = 0; vuelta < 5; vuelta += 1) {
      const suyo = vuelta === 0 ? rosa : await c.alta('Rosa');
      await Promise.all([pone(suyo), s.como('Dueña').intenta(borrarCliente, { cliente: suyo })]);
      expect(await deQuien()).toBeNull();
    }
  });

  it('en Registros no queda quién era', async () => {
    await mesera().hace(ponerClienteNuevo, { cuentaId, nombre: 'Rosalinda', telefono: '5527184406' });
    const rastros = await obtenerDb().selectFrom('auditoria').select('payload').where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', 'like', 'cuenta.%cliente%').execute();
    expect(rastros).toHaveLength(1);
    expect(JSON.stringify(rastros)).not.toMatch(/Rosalinda|5527184406/);
  });
});
