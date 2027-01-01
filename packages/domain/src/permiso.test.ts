import { ROLES } from '@morphiqpos/contracts';
import { describe, expect, it } from 'vitest';

import { atiendeElPiso, seQuedaConLaMesa } from './permiso.ts';

describe('quién se queda con una mesa que no era de nadie', () => {
  it('sólo quien tiene puesto de mesero', () => {
    expect(ROLES.filter(seQuedaConLaMesa)).toEqual(['mesero']);
  });

  it('los demás del piso la pueden ayudar, pero no se la quedan', () => {
    expect(ROLES.filter((rol) => atiendeElPiso(rol) && !seQuedaConLaMesa(rol)).sort()).toEqual(['administrador', 'cajero', 'dueno', 'gerente']);
  });
});
