import { describe, expect, it } from 'vitest';

import { loQueSePuede, portalGuardado } from './ajustes-guardados.ts';

const propina = { activa: true, sugeridas: [10, 15], puesta: null, elige: 'todos' } as const;

const PUEDE = {
  encendido: false,
  pide: true,
  llamar: true,
  cuenta: true,
  propina: true,
  confirma: 'mesero',
};
const DE_FABRICA = {
  puede: PUEDE,
  aspecto: { guardado: { diseno: 'color', cambios: {} }, colores: {} },
  guardaDias: 90,
  historial: { version: 0, desde: {}, ultimo: null },
};

describe('el portal guardado', () => {
  it.each([undefined, null, 7, {}, { portal_comensal: null }, { portal_comensal: 'si' }, []])(
    'sin nada guardado, o dañado, está apagado: %j',
    (valores) => {
      expect(portalGuardado(valores)).toEqual(DE_FABRICA);
    },
  );

  it('lo dañado de un campo no se lleva a los demás', () => {
    const portal_comensal = {
      encendido: true,
      pide: 'no',
      llamar: false,
      confirma: 'nadie',
      guardado: { diseno: 'barra', cambios: { letra: 'inventada' } },
      colores: { x: 'rojo' },
      guardaDias: 5000,
    };
    expect(portalGuardado({ portal_comensal })).toEqual({
      ...DE_FABRICA,
      puede: { ...PUEDE, encendido: true, llamar: false },
    });
  });

  it('la propina necesita las dos: la del portal y la de «Ventas y cobro»', () => {
    const { puede } = portalGuardado({});
    expect(loQueSePuede(puede, propina)).toMatchObject({ propina: true, porcentajes: [10, 15] });
    expect(loQueSePuede(puede, { ...propina, activa: false }).propina).toBe(false);
    expect(loQueSePuede(puede, { ...propina, elige: 'caja' }).propina).toBe(false);
    expect(loQueSePuede({ ...puede, propina: false }, propina).propina).toBe(false);
  });
});
