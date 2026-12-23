import { cerrarDb, conTransaccion, obtenerDb } from '@morphiqpos/data';
import { afterAll, describe, expect, it } from 'vitest';

import { leerAjustes } from './ajustes.ts';
import { negocioDePrueba } from './pruebas/negocio.ts';

afterAll(cerrarDb);

async function ajustesCon(valores: unknown) {
  const { organizacionId } = await negocioDePrueba();
  await obtenerDb()
    .insertInto('configuracion')
    .values({ organizacion_id: organizacionId, valores: JSON.stringify(valores) })
    .execute();
  return conTransaccion((tx) => leerAjustes(tx, organizacionId, new Date()));
}

describe('los ajustes del negocio', () => {
  it('lo que puso vale aunque lo demás no lo haya tocado nunca', async () => {
    expect(await ajustesCon({ impuesto: { puntosBase: 800, incluidoEnPrecio: false } })).toMatchObject({
      impuesto: { tasaPuntosBase: 800, incluidoEnPrecio: false },
      prefijo: null,
      retiroConPinDesde: null,
    });
    expect(await ajustesCon({ folios: { prefijo: 'SUR' } })).toMatchObject({
      impuesto: { tasaPuntosBase: 1600, incluidoEnPrecio: true },
      prefijo: 'SUR',
    });
  });

  it('lo dañado vale lo de fábrica, y no se lleva a lo demás', async () => {
    expect(
      await ajustesCon({
        impuesto: { puntosBase: 'mucho' },
        folios: 7,
        retiro_pin_arriba_de_centavos: 50_000,
      }),
    ).toMatchObject({
      impuesto: { tasaPuntosBase: 1600, incluidoEnPrecio: true },
      prefijo: null,
      retiroConPinDesde: 50_000n,
    });
  });

  it('con la cantidad del retiro dañada, el PIN se pide siempre', async () => {
    for (const dañada of ['500', 499.5, -1, {}]) {
      expect(await ajustesCon({ retiro_pin_arriba_de_centavos: dañada })).toMatchObject({ retiroConPinDesde: 0n });
    }
  });
});
