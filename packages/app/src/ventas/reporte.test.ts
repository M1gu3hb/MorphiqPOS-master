import { describe, expect, it } from 'vitest';

import { acomodar } from './reporte.ts';

const HOY = '2026-12-24';

describe('los días de un reporte', () => {
  it('al revés se acomodan, y uno solo vale', () => {
    expect(acomodar('2026-12-10', '2026-12-01', HOY)).toEqual({ desde: '2026-12-01', hasta: '2026-12-10' });
    expect(acomodar(HOY, HOY, HOY)).toEqual({ desde: HOY, hasta: HOY });
  });

  it('lo que todavía no pasa no cuenta', () => {
    expect(acomodar('2026-12-20', '2027-02-01', HOY)).toEqual({ desde: '2026-12-20', hasta: HOY });
    expect(acomodar('2027-01-01', '2027-02-01', HOY)).toEqual({ desde: HOY, hasta: HOY });
  });

  it('caben 92 días; de más, quedan los últimos', () => {
    expect(acomodar('2026-09-24', HOY, HOY)).toEqual({ desde: '2026-09-24', hasta: HOY });
    expect(acomodar('2026-09-23', HOY, HOY)).toEqual({ desde: '2026-09-24', hasta: HOY });
    expect(acomodar('2020-01-01', '2026-03-31', HOY)).toEqual({ desde: '2025-12-30', hasta: '2026-03-31' });
  });
});
