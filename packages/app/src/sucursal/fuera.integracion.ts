import { cerrarDb, conTransaccion } from '@morphiqpos/data';
import { afterAll, expect, it } from 'vitest';

import { FRONTERA_DE_TABLAS, type TablaDeSucursal } from './frontera.ts';
import { fueraDeLaSucursal } from './fuera.ts';

afterAll(cerrarDb);

const UNO = '11111111-1111-4111-8111-111111111111';

it.each(Object.keys(FRONTERA_DE_TABLAS) as TablaDeSucursal[])(
  'la consulta de «%s» existe en la base de verdad',
  async (tabla) => {
    for (const sucursal of [UNO, null]) {
      const fuera = await conTransaccion((tx) => fueraDeLaSucursal(tx, UNO, sucursal, tabla, [UNO]));
      expect(fuera.size).toBe(0);
    }
  },
);
