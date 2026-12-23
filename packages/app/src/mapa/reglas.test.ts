import type { AcomodoDeMesa, MesaPorGuardar } from '@morphiqpos/contracts';
import { ErrorDominio } from '@morphiqpos/contracts';
import { describe, expect, it } from 'vitest';

import type { SalonLeido } from './acomodo.ts';
import { comoQueda, type Cambios } from './reglas.ts';

const acomodo: AcomodoDeMesa = {
  x: 50,
  y: 20,
  ancho: 11,
  alto: 11,
  giro: 0,
  sillas: [1, 1, 1, 1],
  banco: false,
};
const mesa = (id: string, numero: number, mas: Partial<MesaPorGuardar> = {}): MesaPorGuardar => ({
  id,
  numero,
  nombre: null,
  zonaId: 'salon',
  capacidad: 4,
  forma: 'redonda',
  acomodo,
  ...mas,
});
const deServicio = {
  tamano: 'mediana',
  x: 0,
  y: 0,
  estado: 'libre',
  personas: 0,
  ocupadaDesde: null,
  atiende: null,
  unidaA: null,
  cuentaId: null,
  consumoCentavos: 0,
  cuentaEnMesa: false,
  reserva: null,
  fuera: null,
} as const;
const zona = (id: string, nombre: string, pisoId: string | null = null, orden = 0) => ({
  id,
  nombre,
  orden,
  pisoId,
});
const piso = (id: string, nombre: string, orden: number) => ({ id, nombre, orden });
const salon = (
  mesas: readonly MesaPorGuardar[],
  zonas: SalonLeido['zonas'] = [zona('salon', 'Salón'), zona('terraza', 'Terraza')],
  pisos: SalonLeido['pisos'] = [],
): SalonLeido => ({ pisos, zonas, mesas: mesas.map((una) => ({ ...deServicio, ...una })) });

const conPisos = salon(
  [mesa('a', 1), mesa('b', 2, { zonaId: 'terraza' })],
  [zona('salon', 'Salón', 'p1'), zona('terraza', 'Terraza', 'p2')],
  [piso('p1', 'Piso 1', 0), piso('p2', 'Piso 2', 1)],
);
/** El código y el mensaje con que se niega. */
const seNiega = (actual: SalonLeido, cambios: Cambios) => {
  try {
    comoQueda(actual, cambios);
  } catch (error) {
    if (error instanceof ErrorDominio) return `${error.codigo}: ${error.message}`;
    throw error;
  }
  return null;
};

describe('las mesas', () => {
  const actual = salon([
    mesa('a', 1),
    mesa('b', 2, { nombre: 'Ventana' }),
    mesa('c', 3, { zonaId: 'terraza' }),
  ]);

  it('lo que no se toca se queda, lo nuevo entra y lo quitado sale', () => {
    const queda = comoQueda(actual, {
      mesas: [mesa('b', 2, { zonaId: 'terraza' }), mesa('d', 4)],
      quitar: { mesas: ['a'] },
    });
    expect(queda.mesas.map(({ id, zonaId }) => [id, zonaId])).toEqual([
      ['c', 'terraza'],
      ['b', 'terraza'],
      ['d', 'salon'],
    ]);
  });

  it('no hay dos con el mismo número, y dice dónde está la otra', () => {
    expect(seNiega(actual, { mesas: [mesa('d', 3)] })).toBe(
      'MESA_NUMERO_REPETIDO: La 3 ya está en «Terraza».',
    );
    expect(seNiega(actual, { mesas: [mesa('d', 4), mesa('e', 4)] })).toMatch('MESA_NUMERO_REPETIDO');
    expect(seNiega(salon([mesa('a', 1, { zonaId: null })]), { mesas: [mesa('d', 1)] })).toBe(
      'MESA_NUMERO_REPETIDO: Ya hay una mesa 1.',
    );
    // Dos se lo intercambian, o una nueva toma el de la que se quita.
    expect(seNiega(actual, { mesas: [mesa('a', 3), mesa('c', 1)] })).toBeNull();
    expect(seNiega(actual, { mesas: [mesa('d', 3)], quitar: { mesas: ['c'] } })).toBeNull();
  });

  it('el nombre no es un número ni el de otra; uno que ya estaba así no estorba', () => {
    expect(seNiega(actual, { mesas: [mesa('a', 1, { nombre: '13' })] })).toMatch(
      'CONFIGURACION_INVALIDA',
    );
    expect(seNiega(actual, { mesas: [mesa('a', 1, { nombre: 'VENTANA' })] })).toBe(
      'CONFIGURACION_INVALIDA: Ya hay una mesa que se llama «VENTANA».',
    );
    const deAntes = salon([mesa('a', 1, { nombre: '7' }), mesa('b', 2, { nombre: '7' })]);
    expect(seNiega(deAntes, { mesas: [mesa('a', 1, { nombre: '7' })] })).toBeNull();
    expect(seNiega(deAntes, { mesas: [mesa('c', 3, { nombre: '7' })] })).not.toBeNull();
  });

  it('va en una sección que exista, y no se quita la que no está', () => {
    expect(seNiega(actual, { mesas: [mesa('a', 1, { zonaId: 'otra' })] })).toMatch(
      'ZONA_NO_ENCONTRADA',
    );
    expect(seNiega(actual, { quitar: { mesas: ['z'] } })).toMatch('MESA_NO_ENCONTRADA');
    expect(seNiega(actual, { quitar: { zonas: ['z'] } })).toMatch('ZONA_NO_ENCONTRADA');
    expect(seNiega(actual, { quitar: { pisos: ['z'] } })).toMatch('CONFIGURACION_INVALIDA');
  });
});

describe('las secciones', () => {
  it('se quitan ya sin mesas: quitadas o pasadas en el mismo guardado', () => {
    expect(seNiega(conPisos, { quitar: { zonas: ['terraza'] } })).toBe(
      'ZONA_CON_MESAS_OCUPADAS: «Terraza» todavía tiene mesas. Pásalas a otra sección o quítalas primero.',
    );
    expect(seNiega(conPisos, { mesas: [mesa('b', 2)], quitar: { zonas: ['terraza'] } })).toBeNull();
    expect(seNiega(conPisos, { quitar: { zonas: ['terraza'], mesas: ['b'] } })).toBeNull();
  });

  it('no hay dos iguales en un piso; en pisos distintos, sí', () => {
    expect(seNiega(conPisos, { zonas: [zona('n', 'terraza', 'p2')] })).toMatch(
      'CONFIGURACION_INVALIDA: Ya hay una sección',
    );
    expect(seNiega(conPisos, { zonas: [zona('n', 'Terraza', 'p1')] })).toBeNull();
  });
});

describe('los pisos', () => {
  it('al poner el primero, lo que ya había se queda en él', () => {
    const queda = comoQueda(salon([mesa('a', 1)]), {
      pisos: [piso('p2', 'Balcón', 1), piso('p1', 'Piso 1', 0)],
    });
    expect(queda.zonas.map((una) => una.pisoId)).toEqual(['p1', 'p1']);
  });

  it('ordenarlos no mueve ninguna sección de piso', () => {
    const queda = comoQueda(conPisos, { pisos: [piso('p1', 'Piso 1', 1), piso('p2', 'Piso 2', 0)] });
    expect(queda.pisos.map((uno) => uno.id)).toEqual(['p2', 'p1']);
    expect(queda.zonas.map((una) => una.pisoId)).toEqual(['p1', 'p2']);
  });

  it('uno se quita ya sin secciones, y al quitar todos queda un solo mapa', () => {
    expect(seNiega(conPisos, { quitar: { pisos: ['p2'] } })).toBe(
      'CONFIGURACION_INVALIDA: «Terraza» sigue en «Piso 2». Pásala a otro piso o quítala primero.',
    );
    expect(
      seNiega(conPisos, { zonas: [zona('terraza', 'Terraza', 'p1')], quitar: { pisos: ['p2'] } }),
    ).toBeNull();
    const sinPiso = [zona('salon', 'Salón'), zona('terraza', 'Terraza')];
    expect(seNiega(conPisos, { zonas: sinPiso, quitar: { pisos: ['p1', 'p2'] } })).toBeNull();
    expect(seNiega(conPisos, { quitar: { pisos: ['p1', 'p2'] } })).not.toBeNull();
  });

  it('no hay dos iguales, y una sección va en uno que exista', () => {
    expect(seNiega(conPisos, { pisos: [piso('p3', 'PISO 1', 3)] })).toMatch('Ya hay un piso');
    expect(seNiega(conPisos, { zonas: [zona('n', 'Bar', 'p9')] })).toMatch('CONFIGURACION_INVALIDA');
    expect(seNiega(conPisos, { zonas: [zona('n', 'Bar', null)] })).toMatch('CONFIGURACION_INVALIDA');
    expect(seNiega(salon([]), { zonas: [zona('n', 'Bar', 'p9')] })).toMatch('CONFIGURACION_INVALIDA');
  });
});
