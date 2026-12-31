import { expect, it } from 'vitest';

import { configuracionDe } from './cliente.ts';

// La función de Vercel se queda encendida hasta que se cierra la última conexión sin uso, y ese rato se cobra entero.
it('una conexión sin uso se suelta en menos de un segundo, y no tan pronto que dos consultas de una misma vuelta abran dos', () => {
  const { idleTimeoutMillis } = configuracionDe('postgresql://postgres@127.0.0.1/x');
  expect(idleTimeoutMillis).toBeGreaterThanOrEqual(500);
  expect(idleTimeoutMillis).toBeLessThanOrEqual(1000);
});
