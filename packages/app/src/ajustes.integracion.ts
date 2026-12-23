import { cerrarDb, conTransaccion, obtenerDb } from '@morphiqpos/data';
import { afterAll, describe, expect, it } from 'vitest';

import { leerAjustes } from './ajustes.ts';
import { negocioDePrueba } from './pruebas/negocio.ts';

afterAll(cerrarDb);

const SIN_IVA = { tasaPuntosBase: 0, incluidoEnPrecio: true };
const DEL_VIEJO = { tasaPuntosBase: 1600, incluidoEnPrecio: true };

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
      reglas: { retiroCentavos: 50_000, pagan: 'ambos' },
    });
    expect(await ajustesCon({ folios: { prefijo: 'SUR' } })).toMatchObject({
      impuesto: SIN_IVA,
      prefijo: 'SUR',
    });
  });

  it('el IVA empieza apagado; lo que no lo trae escrito es del viejo, que supone 16 % incluido', async () => {
    expect(await ajustesCon({})).toMatchObject({ impuesto: SIN_IVA, impuestoSinAnotar: DEL_VIEJO });
    const ocho = { tasaPuntosBase: 800, incluidoEnPrecio: true };
    expect(await ajustesCon({ impuesto: { puntosBase: 800, incluidoEnPrecio: true } })).toMatchObject({
      impuesto: ocho,
      impuestoSinAnotar: ocho,
    });
    // Guardado a medias, se completa como el viejo: si no, los dos cobrarían distinto.
    const aparte = { tasaPuntosBase: 1600, incluidoEnPrecio: false };
    expect(await ajustesCon({ impuesto: { incluidoEnPrecio: false } })).toMatchObject({
      impuesto: aparte,
      impuestoSinAnotar: aparte,
    });
  });

  it('lo dañado vale lo de fábrica, y no se lleva a lo demás', async () => {
    expect(
      await ajustesCon({
        impuesto: { puntosBase: 'mucho' },
        folios: 7,
        retiro_pin_arriba_de_centavos: 70_000,
      }),
    ).toMatchObject({
      impuesto: SIN_IVA,
      impuestoSinAnotar: DEL_VIEJO,
      prefijo: null,
      reglas: { retiroCentavos: 70_000 },
    });
  });

  it('con la cantidad del retiro dañada, el PIN se pide siempre', async () => {
    for (const dañada of ['500', 499.5, -1, {}]) {
      expect(await ajustesCon({ retiro_pin_arriba_de_centavos: dañada })).toMatchObject({
        reglas: { retiroCentavos: 0 },
      });
    }
  });
});
