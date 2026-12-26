import type { repoPortalCarta } from '@morphiqpos/data';
import { describe, expect, it } from 'vitest';

import { apartarMedida, conSusMedidas } from './medida.ts';
import { comoOpciones, cotizar } from './precio.ts';

const CHICA = { id: 'm-ch', nombre: 'Chica', precioCentavos: 9000, recetaPb: 5000 };
const GRANDE = { id: 'm-gr', nombre: 'Grande', precioCentavos: 15000, recetaPb: 10000 };
const HIELO = { grupoId: 'g', grupo: 'Sin', opciones: [{ id: 'o', nombre: 'Hielo', precioCentavos: 0 }] };
const platillo = (medidas: repoPortalCarta.PlatilloDelMenu['medidas']): repoPortalCarta.PlatilloDelMenu => ({
  id: 'p', nombre: 'Agua', descripcion: null, foto: null, precioCentavos: 15000n, costoCentavos: 0n, medidas, area: 'barra',
  agotado: false, seccionId: 's', seccion: 'Bebidas',
  grupos: [{ id: 'g', nombre: 'Sin', tipo: 'multiple', obligatorio: false, minimo: null, maximo: null, opciones: HIELO.opciones }],
});

describe('la medida que se pide desde el teléfono', () => {
  it('cuesta lo suyo, aunque la primera no sea la más barata', () => {
    const agua = conSusMedidas(platillo([GRANDE, CHICA]));
    expect(cotizar(agua, { medida: ['m-ch'] })?.precioCentavos).toBe(9000n);
    expect(cotizar(agua, { medida: ['m-gr'], g: ['o'] })?.precioCentavos).toBe(15000n);
  });

  it('un teléfono que no la dice pide la primera, y no se pueden pedir dos', () => {
    const agua = conSusMedidas(platillo([CHICA, GRANDE]));
    expect(comoOpciones(cotizar(agua, {})?.elegidas ?? [])).toEqual({ medida: ['m-ch'] });
    expect(comoOpciones(cotizar(agua, { medida: ['m-gr', 'm-ch'] })?.elegidas ?? [])).toEqual({ medida: ['m-gr'] });
  });

  it('con una sola medida, o ninguna, no se pregunta', () => {
    expect(conSusMedidas(platillo([])).grupos).toHaveLength(1);
    expect(conSusMedidas(platillo([CHICA])).grupos).toHaveLength(1);
  });

  it('al entrar a la comanda es la medida del renglón, con su receta, y no una opción', () => {
    const elegidas = cotizar(conSusMedidas(platillo([CHICA, GRANDE])), { medida: ['m-gr'], g: ['o'] })?.elegidas ?? [];
    expect(apartarMedida([CHICA, GRANDE], elegidas)).toEqual({ medida: { id: 'm-gr', nombre: 'Grande' }, elegidas: [HIELO], recetaPb: 10000 });
  });

  it('la que quitaron mientras esperaban se queda con su nombre; sin medidas, ninguna', () => {
    const elegidas = cotizar(conSusMedidas(platillo([CHICA, GRANDE])), { medida: ['m-gr'] })?.elegidas ?? [];
    expect(apartarMedida([CHICA], elegidas).medida).toEqual({ id: null, nombre: 'Grande' });
    expect(apartarMedida([], []).medida).toBeNull();
    expect(apartarMedida([CHICA], []).medida).toEqual({ id: 'm-ch', nombre: 'Chica' });
  });
});
