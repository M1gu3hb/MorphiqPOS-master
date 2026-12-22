import { describe, expect, it } from 'vitest';

import { esInstanteIso, fechaYHoraDelNegocio } from './fecha-del-negocio.ts';

describe('la hora del negocio', () => {
  it('no es la de Londres', () => {
    expect(fechaYHoraDelNegocio('2026-11-08T18:06:13.000Z')).toBe('2026-11-08 12:06:13');
    expect(fechaYHoraDelNegocio(new Date('2026-11-09T05:59:00Z'))).toBe('2026-11-08 23:59:00');
    expect(fechaYHoraDelNegocio('2026-11-08T18:06:13Z', 'America/Tijuana')).toBe('2026-11-08 10:06:13');
  });

  it('un día sin hora no se mueve de zona', () => {
    expect(fechaYHoraDelNegocio('2026-11-08')).toBe('2026-11-08');
  });

  it.each([null, undefined, '', 'ayer'])('%j sale vacío', (valor) => {
    expect(fechaYHoraDelNegocio(valor)).toBe('');
  });

  it('distingue una hora con zona de lo que no lo es', () => {
    expect(esInstanteIso('2026-11-08T18:06:13.000Z')).toBe(true);
    expect(esInstanteIso('2026-11-08T12:06:13-06:00')).toBe(true);
    expect(esInstanteIso('2026-11-08T12:06:13')).toBe(false);
    expect(esInstanteIso('2026-11-08')).toBe(false);
  });
});
