import { cerrarDb, conTransaccion, type Transaccion } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { regla } from '../pruebas/atender.ts';
import { alguienEspera, mientrasGuarda, miConexion } from '../pruebas/cruce.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { anotarConteo } from './contar.ts';
import { registrarMerma } from './mermar.ts';
import { unirInsumos } from './unir.ts';
import { verInventario } from './ver.ts';

/** Vender, contar o mermar mientras alguien junta ese insumo con otro: nada se queda en el que se fue. */

let s: Servicio;
let cuentaId: string;
let queso: string;
let quesillo: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 }));
  queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
  quesillo = await insumo(s, 'Quesillo', { hay: '500', costoCentavos: 9_000 });
  await receta(s, 'Tacos', [[queso, '50']]);
});
afterAll(cerrarDb);

interface Senas {
  readonly antesDeGuardar?: (tx: Transaccion) => Promise<void>;
}
const pedir = async (cual = cuentaId, cantidad = 2) => {
  const agregar = [{ productoId: s.platillo('Tacos'), cantidad }];
  return (await s.como('Mesera').hace(guardarRenglones, { cuentaId: cual, agregar })).cuenta.renglones.at(-1)?.id ?? '';
};
const enviar = (senas: Senas = {}) => s.como('Mesera', senas).hace(enviarACocina, { cuentaId });
const unir = (senas: Senas = {}) => s.como('Gerente', senas).hace(unirInsumos, { seQueda: quesillo, seVa: queso });
const hay = async () => llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Quesillo').existencia;
const enElQueSeFue = async () => {
  const { rows } = await conTransaccion((tx) =>
    sql<{ hay: string }>`select trim_scale(cantidad)::text as hay from existencias where insumo_id = ${queso}`.execute(tx),
  );
  return rows.map((uno) => uno.hay);
};

/** Lo que se hace a la vez, y lo que debe quedar en el que se queda. */
const CASOS: readonly (readonly [string, () => Promise<(senas?: Senas) => Promise<unknown>>, string])[] = [
  ['mandar a cocina', async () => (await pedir(), enviar), '1400'],
  [
    'cancelar lo mandado',
    async () => {
      const lineaId = await pedir();
      await enviar();
      return (senas = {}) => s.como('Gerente', senas).hace(cancelarRenglon, { cuentaId, lineaId, motivo: 'Se arrepintió' });
    },
    '1500',
  ],
  [
    'mermar un platillo',
    () =>
      Promise.resolve((senas = {}) =>
        s.como('Cocinero', senas).hace(registrarMerma, {
          que: { tipo: 'platillo', id: s.platillo('Tacos') },
          cantidad: '2',
          motivoId: 'caducado',
          nota: null,
          hechoEn: new Date().toISOString(),
        }),
      ),
    '1400',
  ],
];

describe('juntar dos insumos a la vez', () => {
  it.each(CASOS)('que %s: primero eso y luego se juntan', async (_, preparar, queda) => {
    const hacer = await preparar();
    await mientrasGuarda((antesDeGuardar) => hacer({ antesDeGuardar }), () => unir());
    expect(await hay()).toBe(queda);
    expect(await enElQueSeFue()).toEqual(['0']);
    expect(await noCuadra(s)).toEqual([]);
  });

  it.each(CASOS)('que %s: primero se juntan y luego eso', async (_, preparar, queda) => {
    const hacer = await preparar();
    await mientrasGuarda((antesDeGuardar) => unir({ antesDeGuardar }), () => hacer());
    expect(await hay()).toBe(queda);
    expect(await enElQueSeFue()).toEqual(['0']);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('contar el que se está yendo: ya no está', async () => {
    const contar = () =>
      s.como('Cocinero').intenta(anotarConteo, {
        insumoId: queso,
        partes: [{ presentacionId: null, cuantas: '800' }],
        hechoEn: new Date().toISOString(),
      });
    const [, conto] = await mientrasGuarda((antesDeGuardar) => unir({ antesDeGuardar }), contar);
    expect(conto).toMatchObject(regla('INVENTARIO_INVALIDO'));
    expect(await hay()).toBe('1500');
    expect(await enElQueSeFue()).toEqual(['0']);
  });
});

it('para llevar pide la caja antes que el almacén, como una compra: no se detienen una a la otra', async () => {
  const cajero = s.como('Cajero', { aparato: 'caja' });
  await cajero.hace(abrirCaja, { fondoCentavos: 0 });
  const { id } = await cajero.hace(abrirParaLlevar, {});
  await pedir(id, 1);
  let cobro: Promise<unknown> = Promise.resolve();
  await conTransaccion(async (tx) => {
    const { organizacionId } = s.negocio;
    await sql`select id from sesiones_caja where organizacion_id = ${organizacionId} for update`.execute(tx);
    cobro = cajero.hace(cobrar, {
      cuentaId: id,
      totalCentavos: 17_201,
      pagos: [{ metodo: 'efectivo', montoCentavos: 17_201 }],
    });
    await alguienEspera(await miConexion(tx));
    const { rows } = await sql`select 1 from existencias where insumo_id = ${queso} for update skip locked`.execute(tx);
    expect(rows).toHaveLength(1);
  });
  await cobro;
});
