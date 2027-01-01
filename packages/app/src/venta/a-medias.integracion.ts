import { randomUUID } from 'node:crypto';

import { cerrarDb, type Transaccion } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { verIntento } from '../intento.ts';
import { verInventario } from '../inventario/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from './cobrar.ts';

/** La base suelta lo que se quedó a medias. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  const queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
  await receta(s, 'Tacos', [[queso, '50']]);
});
afterAll(cerrarDb);

const TACOS = 17_201;
const cajero = () => s.como('Cajero', { aparato: 'caja' });
const pedirTacos = (cuentaId: string, cantidad: number) =>
  s.como('Mesera').hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Tacos'), cantidad }] });
const quedaQueso = async () => llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Queso Oaxaca').existencia;

const LIMITE = sql.lit('idle_in_transaction_session_timeout');
/** El límite que ya traía, veinte veces más corto, para no esperarlo entero. Si no traía, sigue sin límite. */
const apurar = (tx: Transaccion) =>
  sql`select set_config(${LIMITE}, (extract(epoch from current_setting(${LIMITE})::interval) * 50)::int::text, true)`.execute(tx);

function aviso() {
  let dar = () => {};
  const llega = new Promise<void>((listo) => void (dar = listo));
  return { dar: () => dar(), llega };
}

it('otro sigue; lo que se quedó a medias contesta que falló, y con su misma clave sí se hace', async () => {
  await cajero().hace(abrirCaja, { fondoCentavos: 100_000 });
  const { cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
  await pedirTacos(cuentaId, 2);
  const { id: paraLlevar } = await cajero().hace(abrirParaLlevar, {});
  await pedirTacos(paraLlevar, 1);

  const clave = randomUUID();
  const seCallo = aviso();
  const despierta = aviso();
  const callada = s
    .como('Mesera', {
      clave,
      antesDeGuardar: async (tx) => {
        await apurar(tx);
        seCallo.dar();
        await despierta.llega;
      },
    })
    .intenta(enviarACocina, { cuentaId });
  await seCallo.llega;

  const pagos = [{ metodo: 'efectivo' as const, montoCentavos: TACOS }];
  const cobro = await cajero().intenta(cobrar, { cuentaId: paraLlevar, totalCentavos: TACOS, pagos });
  despierta.dar();
  const contesto = await callada;
  expect(cobro).toMatchObject({ ok: true });
  // Un corte, no un «no»: la pantalla pregunta con la misma clave antes de ofrecer repetirlo.
  expect(contesto).toMatchObject({ ok: false, error: { codigo: 'ERROR_INTERNO' } });
  expect(await s.como('Mesera').hace(verIntento, { comando: 'orden.enviar', clave })).toEqual({ paso: false });
  expect(await quedaQueso()).toBe('950');

  expect(await s.como('Mesera', { clave }).intenta(enviarACocina, { cuentaId })).toMatchObject({ ok: true, reintento: false });
  expect(await quedaQueso()).toBe('850');
  expect(await noCuadra(s)).toEqual([]);
});
