import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from './cobrar.ts';
import { nombrarCuenta } from './nombrar.ts';
import { verCuenta } from './ver-cuenta.ts';

afterAll(cerrarDb);

/** El nombre de una cuenta, que nunca hace falta. */

const SOPA = 9_633;
let s: Servicio;
let cuentaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ id: cuentaId } = await atender(s, 1, [['Sopa']]));
});

const mesera = () => s.como('Mesera');
const nombrar = (nombre: string | null, id = cuentaId) => mesera().intenta(nombrarCuenta, { cuentaId: id, nombre });
const suNombre = async () => (await mesera().hace(verCuenta, { cuentaId })).nombre;

describe('el nombre en la cuenta', () => {
  it('se pone, se cambia y se quita; en blanco es sin nombre', async () => {
    expect(await suNombre()).toBeNull();
    expect(await nombrar('  Lola Ruiz ')).toMatchObject({ ok: true, datos: { id: cuentaId, nombre: 'Lola Ruiz' } });
    await nombrar('Lola');
    expect(await suNombre()).toBe('Lola');
    await nombrar('   ');
    expect(await suNombre()).toBeNull();
    await nombrar('Lola');
    await nombrar(null);
    expect(await suNombre()).toBeNull();
    expect(await nombrar('x'.repeat(61))).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
  });

  it('no cambia lo que se cobra, y ya cobrada no se le cambia', async () => {
    await nombrar('Lola');
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    await cajero.hace(cobrar, { cuentaId, totalCentavos: SOPA, pagos: [{ metodo: 'efectivo', montoCentavos: SOPA }] });
    expect(await nombrar('Paz')).toMatchObject(regla('ORDEN_NO_EDITABLE'));
    expect(await suNombre()).toBe('Lola');
  });

  it('el de un pedido para llevar se cambia en el pedido', async () => {
    const { id } = await mesera().hace(abrirParaLlevar, { nombre: 'Ramón' });
    expect(await nombrar('Lola', id)).toMatchObject(regla('TRANSICION_INVALIDA'));
  });

  it('lo pone quien atiende el piso de esa sucursal, y el nombre no queda en Registros', async () => {
    const quiere = { cuentaId, nombre: 'Lola' };
    expect(await s.como('Cocinero').intenta(nombrarCuenta, quiere)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    expect(await s.como('Dueña', { aparato: 'alla' }).intenta(nombrarCuenta, quiere)).toMatchObject(regla('ORDEN_NO_ENCONTRADA'));
    await nombrar('Lola');
    const rastros = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'cuenta.nombrar')
      .execute();
    expect(rastros.length).toBeGreaterThan(0);
    expect(JSON.stringify(rastros)).not.toContain('Lola');
  });
});
