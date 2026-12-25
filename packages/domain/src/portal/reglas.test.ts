import { describe, expect, it } from 'vitest';

import {
  confirmaElMesero,
  faseDelPedido,
  llevaSuAlergia,
  nombreCorto,
  notaConAlergia,
  opcionesDelTelefono,
  sillaLibre,
  textoDelTelefono,
} from './index.ts';

describe('dónde se sienta cada teléfono', () => {
  it('primero repartidos y luego en los huecos', () => {
    const llegan: number[] = [];
    for (let i = 0; i < 7; i += 1) llegan.push(sillaLibre(llegan, 6));
    expect(llegan).toEqual([4, 0, 2, 3, 1, 5, -1]);
  });

  it('en una mesa chica no inventa sillas; en una grande las usa todas', () => {
    expect([sillaLibre([], 2), sillaLibre([0], 2), sillaLibre([0, 1], 2)]).toEqual([0, 1, -1]);
    expect(sillaLibre([0, 1, 2, 3, 4, 5], 8)).toBe(6);
  });
});

describe('en qué va un pedido', () => {
  const platillo = (estado: string, enviado = true) => ({ estado, enviado });

  it('avanza con lo que ya se mandó', () => {
    expect(faseDelPedido([platillo('pendiente', false)])).toBe('enviando');
    expect(faseDelPedido([platillo('pendiente'), platillo('pendiente')])).toBe('recibido');
    expect(faseDelPedido([platillo('pendiente'), platillo('en_preparacion')])).toBe('encurso');
    expect(faseDelPedido([platillo('pendiente'), platillo('listo')])).toBe('encurso');
    expect(faseDelPedido([platillo('entregado'), platillo('listo')])).toBe('listo');
  });

  it('si el mesero dejó uno esperando, los demás no se detienen ni se dan por terminados', () => {
    expect(faseDelPedido([platillo('pendiente', false), platillo('pendiente')])).toBe('recibido');
    expect(faseDelPedido([platillo('pendiente', false), platillo('listo')])).toBe('encurso');
  });
});

describe('lo que eligió', () => {
  const grupo = {
    id: 'termino',
    tipo: 'unica',
    obligatorio: true,
    minimo: null,
    maximo: null,
    opciones: [{ id: 'medio' }, { id: 'cocido' }],
  } as const;
  const extras = {
    id: 'extras',
    tipo: 'multiple',
    obligatorio: false,
    minimo: null,
    maximo: 2,
    opciones: [{ id: 'queso' }, { id: 'tocino' }, { id: 'aguacate' }],
  } as const;

  it('lo ajeno se cae y, donde hay que elegir, siempre va una', () => {
    expect(opcionesDelTelefono([grupo, extras], { termino: ['crudo'], otro: ['queso'] })).toEqual(['medio']);
    expect(opcionesDelTelefono([grupo], { termino: ['cocido', 'medio'] })).toEqual(['cocido']);
  });

  it('una opción no cuenta en otro grupo, ni dos veces, ni pasa del máximo', () => {
    expect(opcionesDelTelefono([grupo, extras], { extras: ['cocido'] })).toEqual(['medio']);
    expect(opcionesDelTelefono([extras], { extras: ['queso', 'queso', 'tocino', 'aguacate'] })).toEqual([
      'queso',
      'tocino',
    ]);
  });

  it('completa hasta el mínimo con las primeras', () => {
    expect(opcionesDelTelefono([{ ...extras, minimo: 2 }], { extras: ['aguacate'] })).toEqual([
      'aguacate',
      'queso',
    ]);
  });

  it('un grupo mal puesto, que pide más de lo que deja elegir, se queda en su máximo', () => {
    expect(opcionesDelTelefono([{ ...grupo, minimo: 2 }], {})).toEqual(['medio']);
    expect(opcionesDelTelefono([{ ...extras, minimo: 3 }], {})).toEqual(['queso', 'tocino']);
  });
});

describe('quién confirma lo pedido', () => {
  const chico = { confirma: 'mesa', estrena: false, conDescuento: false, piezas: 20, centavos: 200_000n } as const;

  it('la mesa, si el negocio lo dejó, su gente ya pidió antes y no es mucho', () => {
    expect(confirmaElMesero(chico)).toBe(false);
  });

  it.each([
    ['así lo eligió el negocio', { confirma: 'mesero' }],
    ['es lo primero de alguien', { estrena: true }],
    ['la cuenta trae descuento', { conDescuento: true }],
    ['son muchas piezas', { piezas: 21 }],
    ['es mucho dinero', { centavos: 200_001n }],
  ] as const)('el mesero, si %s', (_, cambia) => {
    expect(confirmaElMesero({ ...chico, ...cambia })).toBe(true);
  });
});

describe('lo que escribe la gente', () => {
  it('queda en un renglón, sin lo que no se ve y cortado a su tope', () => {
    expect(textoDelTelefono('  sin \n cebolla\u202E\u0000 ', 90)).toBe('sin cebolla');
    expect(textoDelTelefono('nuez y cacahuate', 6)).toBe('nuez y');
    expect(textoDelTelefono(' \t ', 90)).toBeNull();
  });

  it('no parte un emoji a la mitad', () => {
    expect(textoDelTelefono('ab🌶️', 3)).toBe('ab🌶');
  });

  it('de quien atiende sólo se dice el primer nombre', () => {
    expect([nombreCorto('Itzel Gómez Ruiz'), nombreCorto(' Ana '), nombreCorto(null)]).toEqual([
      'Itzel',
      'Ana',
      null,
    ]);
  });
});

describe('la alergia va escrita en lo que lee la cocina', () => {
  it('adelante de lo que pidió', () => {
    expect(notaConAlergia('sin prisa', 'nuez')).toBe('Alergia: nuez. sin prisa');
    expect(notaConAlergia(null, 'nuez')).toBe('Alergia: nuez.');
    expect(notaConAlergia('sin prisa', null)).toBe('sin prisa');
    expect(notaConAlergia(null, null)).toBeNull();
  });

  it('al cambiarla se quita la de antes, y nada de lo que escribió el mesero', () => {
    expect(notaConAlergia('Alergia: nu. sin prisa', 'nuez', 'nu')).toBe('Alergia: nuez. sin prisa');
    expect(notaConAlergia('Alergia: nuez.', null, 'nuez')).toBeNull();
    expect(notaConAlergia('Pidió sin sal', 'nuez', 'nu')).toBe('Alergia: nuez. Pidió sin sal');
  });

  it('se sabe si salió con ella', () => {
    expect(llevaSuAlergia('Alergia: nuez. sin prisa', 'nuez')).toBe(true);
    expect(llevaSuAlergia('Alergia: nuez. sin prisa', 'nuez y leche')).toBe(false);
    expect(llevaSuAlergia('sin prisa', 'nuez')).toBe(false);
    expect(llevaSuAlergia(null, 'nuez')).toBe(false);
  });
});
