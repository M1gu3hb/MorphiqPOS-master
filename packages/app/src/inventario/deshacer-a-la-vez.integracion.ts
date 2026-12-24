import { cerrarDb, type Transaccion } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { insumo, llamado, noCuadra } from '../pruebas/almacen.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { anotarConteo, explicarDiferencia } from './contar.ts';
import { deshacerOperacion } from './deshacer.ts';
import { registrarConsumo, registrarMerma } from './mermar.ts';
import { verInventario } from './ver.ts';

/**
 * Deshacer un conteo mientras se guarda algo de antes de él. Lo que llega tarde escribe su parte en ese conteo:
 * queda lo mismo que si fuera una cosa después de la otra, en cualquier orden.
 */

let s: Servicio;
let queso: string;
/** Había 1,000 y se contaron. */
beforeEach(async () => {
  s = await servicioDePrueba();
  queso = await insumo(s, 'Queso', { hay: '1000', costoCentavos: 20_000, contado: true, desde: a(0) });
});
afterAll(cerrarDb);

const a = (minutos: number) => new Date(Date.parse('2026-03-10T18:00:00Z') + minutos * 60_000);
interface Senas {
  readonly antesDeGuardar?: (tx: Transaccion) => Promise<void>;
}
const como = (quien: Quien, minuto: number, senas: Senas) => s.como(quien, { ahora: a(minuto), ...senas });
const contar = (cuantas: string, minuto: number, llega: number, senas: Senas = {}) =>
  como('Cocinero', llega, senas).hace(anotarConteo, {
    insumoId: queso,
    partes: [{ presentacionId: null, cuantas }],
    hechoEn: a(minuto).toISOString(),
  });
const sale = (cantidad: string) => ({
  que: { tipo: 'insumo' as const, id: queso },
  cantidad,
  nota: null,
  hechoEn: a(10).toISOString(),
});
const mermar = (senas: Senas) =>
  como('Cocinero', 40, senas).hace(registrarMerma, { ...sale('200'), motivoId: 'caducado' });
const hay = async () => llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Queso').existencia;

/** Lo que se cuenta en el minuto 20, lo que llega en el 40 y lo que debe quedar al deshacer ese conteo. */
const CASOS: readonly (readonly [string, string, (conteo: string, senas: Senas) => Promise<unknown>, string])[] = [
  ['una merma', '700', (_, senas) => mermar(senas), '800'],
  ['una merma, si el conteo salió igual', '1000', (_, senas) => mermar(senas), '800'],
  [
    'un consumo',
    '700',
    (_, senas) => como('Gerente', 40, senas).hace(registrarConsumo, { ...sale('100'), para: 'personal' }),
    '900',
  ],
  ['otro conteo de antes', '700', (_, senas) => contar('900', 10, 40, senas), '900'],
  [
    'lo que explica su diferencia',
    '700',
    (operacionId, senas) =>
      como('Cocinero', 40, senas).hace(explicarDiferencia, { operacionId, motivoId: 'caducado' }),
    '700',
  ],
];

describe('deshacer un conteo mientras se guarda', () => {
  it.each(CASOS)('%s', async (_, conto, llega, queda) => {
    const { operacionId } = await contar(conto, 20, 20);
    await mientrasGuarda(
      (antesDeGuardar) => llega(operacionId, { antesDeGuardar }),
      () => como('Dueña', 41, {}).hace(deshacerOperacion, { operacionId }),
    );
    expect(await hay()).toBe(queda);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('y al revés: la merma que llega mientras se deshace', async () => {
    const { operacionId } = await contar('1000', 20, 20);
    await mientrasGuarda(
      (antesDeGuardar) => como('Dueña', 41, { antesDeGuardar }).hace(deshacerOperacion, { operacionId }),
      () => mermar({}),
    );
    expect(await hay()).toBe('800');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('dos veces a la vez, con el id escrito distinto: es la misma', async () => {
    const { operacionId } = await contar('700', 20, 20);
    const [, otra] = await mientrasGuarda(
      (antesDeGuardar) => como('Dueña', 41, { antesDeGuardar }).hace(deshacerOperacion, { operacionId }),
      () => como('Gerente', 41, {}).intenta(deshacerOperacion, { operacionId: operacionId.toUpperCase() }),
    );
    expect(otra).toMatchObject({ error: { mensaje: 'Eso ya se deshizo.' } });
    expect(await hay()).toBe('1000');
  });
});
