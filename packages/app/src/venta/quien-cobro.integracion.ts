import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { verCaja } from '../caja/ver.ts';
import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from './cancelar-cobro.ts';
import { cobrar } from './cobrar.ts';
import { dividirCuenta } from './dividir.ts';

/** Una cuenta pagada en partes: cada quien queda con lo que cobró, y la cuenta con quien la terminó. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const cajero = () => s.como('Cajero', { aparato: 'caja' });
const abrir = () => cajero().hace(abrirCaja, { fondoCentavos: 0 });
const corte = async () => (await cajero().hace(verCaja, {})).caja?.corte;
/** Nombre, cuentas, venta y propina. */
const personas = async () =>
  (await corte())?.personas.map((p) => [p.nombre, p.cuentas, p.ventaCentavos, p.propinaCobradaCentavos]);

/** Tres partes, cada una cobrada por otra persona. La Mesera, al último. */
async function enTres() {
  const { id: cuentaId } = await atender(s, 1, [['Sopa'], ['Agua']]);
  const { partes } = await s.como('Mesera').hace(dividirCuenta, { cuentaId, personas: 3 });
  const [uno = 0, dos = 0, tres = 0] = partes.map((parte) => parte.totalCentavos);
  const cobra = (quien: Quien, parte: number, totalCentavos: number, propinaCentavos: number) =>
    s.como(quien, { aparato: quien === 'Cajero' ? 'caja' : 'piso' }).hace(cobrar, {
      cuentaId,
      parte,
      totalCentavos,
      pagos: [{ metodo: 'efectivo', montoCentavos: totalCentavos, propinaCentavos }],
    });
  await cobra('Otro mesero', 1, uno, 500);
  await cobra('Cajero', 2, dos, 0);
  const { cuenta } = await cobra('Mesera', 3, tres, 700);
  return { cuentaId, cuenta, uno, dos, tres };
}

describe('quién cobró cada parte', () => {
  it('cada pago dice el suyo; la cuenta, quien cobró la última; y el corte, lo de cada quien', async () => {
    await abrir();
    const { cuentaId, cuenta, uno, dos, tres } = await enTres();
    expect(cuenta.pagos.map((p) => [p.parte, p.cobro])).toEqual([
      [1, 'Otro mesero'],
      [2, 'Cajero'],
      [3, 'Mesera'],
    ]);
    const { empleado_cobra_id: deLaCuenta } = await obtenerDb()
      .selectFrom('ordenes')
      .select('empleado_cobra_id')
      .where('id', '=', cuentaId)
      .executeTakeFirstOrThrow();
    expect(deLaCuenta).toBe(s.empleo('Mesera'));

    const suyo = await personas();
    expect(suyo).toHaveLength(3);
    expect(suyo).toEqual(
      expect.arrayContaining([
        ['Otro mesero', 1, uno, 500],
        ['Cajero', 1, dos, 0],
        ['Mesera', 1, tres, 700],
      ]),
    );
    const { ventaCentavos, propinaCentavos } = (await corte()) ?? {};
    const suma = (cual: 2 | 3) => suyo?.reduce((total, fila) => total + Number(fila[cual]), 0);
    expect([suma(2), suma(3)]).toEqual([ventaCentavos, propinaCentavos]);
  });

  it('al cancelar, se le resta a quien lo cobró y no a quien lo canceló, también en otra caja', async () => {
    await abrir();
    const { cuentaId, uno, dos, tres } = await enTres();
    const total = uno + dos + tres + 1_200;
    await cajero().hace(cerrarCaja, { contadoCentavos: total, fondoDeMananaCentavos: total });
    await cajero().hace(abrirCaja, { fondoCentavos: total });
    await s.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId, motivo: 'Se cobró mal' });
    expect(await personas()).toEqual(
      expect.arrayContaining([
        ['Otro mesero', 0, -uno, -500],
        ['Cajero', 0, -dos, 0],
        ['Mesera', 0, -tres, -700],
      ]),
    );
    expect(await personas()).toHaveLength(3);
  });

  it('lo que cobró el motor viejo no lo trae: vale el de su cuenta, y si tampoco, va sin nombre', async () => {
    await abrir();
    const { cuentaId, uno, dos, tres } = await enTres();
    await obtenerDb()
      .updateTable('pagos')
      .set({ empleado_cobra_id: null })
      .where('orden_id', '=', cuentaId)
      .execute();
    expect(await personas()).toEqual([['Mesera', 1, uno + dos + tres, 1_200]]);
    await obtenerDb()
      .updateTable('ordenes')
      .set({ empleado_cobra_id: null })
      .where('id', '=', cuentaId)
      .execute();
    expect(await personas()).toEqual([[null, 1, uno + dos + tres, 1_200]]);
  });
});
