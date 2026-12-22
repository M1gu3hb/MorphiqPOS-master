import { describe, expect, it } from 'vitest';

import { esRol, ROLES, veConsolidado } from './ambito.ts';
import { CODIGOS_COMANDO, ESTADO_HTTP } from './resultado.ts';

describe('puestos', () => {
  it('sólo reconoce los siete de la base', () => {
    expect(ROLES.every(esRol)).toBe(true);
    for (const malo of ['DUENO', 'root', '', null, 7]) expect(esRol(malo)).toBe(false);
  });

  it('sólo el dueño y el administrador ven todas las sucursales', () => {
    expect(ROLES.filter(veConsolidado)).toEqual(['dueno', 'administrador']);
  });
});

describe('códigos de una acción', () => {
  it('todos tienen un estado HTTP de error', () => {
    for (const codigo of Object.values(CODIGOS_COMANDO)) {
      expect(ESTADO_HTTP[codigo], codigo).toBeGreaterThanOrEqual(400);
    }
  });
});
