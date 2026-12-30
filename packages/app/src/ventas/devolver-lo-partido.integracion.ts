import { cerrarDb } from '@morphiqpos/data';
import { afterAll, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { moverPlatillos } from '../cocina/mover.ts';
import { verInventario } from '../inventario/ver.ts';
import { unirMesas } from '../mesas/unir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { regresarRenglon } from '../orden/regresar.ts';
import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { atender, laCocina } from '../pruebas/atender.ts';
import { servicioDePrueba } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { devolverVenta } from './devolver.ts';
import { verVenta } from './ver-venta.ts';

afterAll(cerrarDb);

it('lo que se partió al cancelar, se regresó y se juntó con otra mesa también se devuelve al almacén', async () => {
  const s = await servicioDePrueba();
  const caja = s.como('Cajero', { aparato: 'caja', autoriza: 'Gerente' });
  const hay = async () => llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Botella').existencia;
  await caja.hace(abrirCaja, { fondoCentavos: 50_000 });
  await receta(s, 'Agua', [[await insumo(s, 'Botella', { unidad: 'pieza', hay: '100', costoCentavos: 50_000 }), '1']]);
  const { id: una } = await atender(s, 1, [['Agua', 3]]);
  const { id: juntas } = await atender(s, 2, [['Sopa']]);

  // Ya empezada, una de las tres se cancela y se arrepienten: queda en su propio renglón.
  const { comandas } = await laCocina(s.como('Cocinero'));
  const ids = comandas.filter((comanda) => comanda.cuentaId === una).flatMap(({ platillos }) => platillos.map(({ id }) => id));
  await s.como('Cocinero').hace(moverPlatillos, { platillos: [{ cuentaId: una, ids }], hacia: 'en_preparacion' });
  const lineaId = (await caja.hace(verCuenta, { cuentaId: una })).renglones[0]?.id ?? '';
  await s.como('Gerente').hace(cancelarRenglon, { cuentaId: una, lineaId, motivo: 'Se arrepintió', piezas: 1 });
  const partida = (await caja.hace(verCuenta, { cuentaId: una })).renglones.find(({ id }) => id !== lineaId)?.id ?? '';
  await s.como('Gerente').hace(regresarRenglon, { cuentaId: una, lineaId: partida });
  await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(2), s.mesa(1)], juntarCuentas: true });

  const { totalCentavos } = await caja.hace(verCuenta, { cuentaId: juntas });
  await caja.hace(cobrar, { cuentaId: juntas, totalCentavos, pagos: [{ metodo: 'efectivo', montoCentavos: totalCentavos }] });
  expect(await hay()).toBe('97');
  const { version } = await caja.hace(verVenta, { cuentaId: juntas });
  await caja.hace(devolverVenta, {
    cuentaId: juntas, version, todo: false, propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal',
    renglones: [{ renglonId: partida, cantidad: 1, seGuarda: false }],
    seVenden: [{ renglonId: partida, si: true }],
  });
  expect(await hay()).toBe('98');
  expect(await noCuadra(s)).toEqual([]);
});
