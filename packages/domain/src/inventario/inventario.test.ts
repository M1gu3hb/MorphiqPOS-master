import { describe, expect, it } from 'vitest';

import {
  aBase,
  alcanzaPara,
  cabeDentro,
  costoDe,
  costoDeRenglon,
  costoDeUno,
  costoPor,
  costoTrasComprar,
  cuantasComprar,
  daLaVuelta,
  diasQueAlcanza,
  enPalabras,
  entender,
  gastaDe,
  gastaUno,
  losQueUsan,
  margenPb,
  parteDe,
  nivelDe,
  precioParaMargen,
  sinCosto,
  sumaDe,
  valorDe,
  veces,
  type Insumo,
  type Libro,
  type Renglon,
} from './index.ts';

const insumo = (id: string, x: Partial<Insumo> = {}): Insumo => ({
  id,
  nombre: id,
  unidad: 'g',
  existencia: '1000',
  costo: 100_000,
  minimo: null,
  ...x,
});
const r = (id: string, cantidad: string, x: Partial<Renglon> = {}): Renglon => ({
  de: 'insumo',
  id,
  cantidad,
  mermaPb: 0,
  cuando: 'siempre',
  ...x,
});
const libro = (
  insumos: readonly Insumo[],
  recetas: Libro['recetas'] = {},
  preparaciones: Libro['preparaciones'] = [],
): Libro => ({ insumos, recetas, preparaciones });

describe('lo que gasta una pieza como se pidió', () => {
  const l = libro(
    ['carne', 'queso', 'caja', 'chile'].map((id) => insumo(id)),
    { taco: [r('carne', '120', { mermaPb: 2_000 }), r('queso', '30'), r('caja', '1', { cuando: 'llevar' })], salsa: [r('x', '100', { de: 'preparacion' })] },
    [{ id: 'x', nombre: 'x', unidad: 'g', rinde: '300', renglones: [r('chile', '100')] }],
  );
  const pide = { canal: 'aqui', recetaPb: 10_000, peso: null, opciones: [] } as const;
  const gasta = (platillo: string, como: object = {}) => Object.fromEntries(gastaUno(l, platillo, { ...pide, ...como }));

  it('la receta completa, con lo que se pierde al limpiar', () => {
    expect(gasta('taco')).toEqual({ carne: '150', queso: '30' });
    expect(gasta('taco', { canal: 'llevar' })).toEqual({ carne: '150', queso: '30', caja: '1' });
  });
  it('su medida y su peso, con un solo redondeo', () => {
    expect(gasta('taco', { recetaPb: 15_000 })).toEqual({ carne: '225', queso: '45' });
    expect(gasta('taco', { peso: 250 })).toEqual({ carne: '37.5', queso: '7.5' });
    expect(gasta('salsa')).toEqual({ chile: '33.3333' });
    expect(gasta('salsa', { recetaPb: 30_000 })).toEqual({ chile: '100' });
  });
  it('el empaque va entero, pese lo que pese y sea la medida que sea; y así cuesta', () => {
    const aLlevar = (como: object) => ({ ...pide, canal: 'llevar' as const, ...como });
    expect(gasta('taco', aLlevar({ peso: 250 }))).toEqual({ carne: '37.5', queso: '7.5', caja: '1' });
    expect(gasta('taco', aLlevar({ recetaPb: 15_000 }))).toEqual({ carne: '225', queso: '45', caja: '1' });
    // 45 de comida y 1 de caja, a 10 centavos cada uno.
    expect(costoDeUno(l, 'taco', aLlevar({ peso: 250 }))).toBe(460n);
    expect(costoDeUno(l, 'taco', { ...pide, peso: 250 })).toBe(450n);
    expect(costoDeUno(l, 'agua', pide)).toBeNull();
  });
  it('una opción pone o quita, y no devuelve más de lo que llevaba', () => {
    const con = (insumoId: string, cantidad: string) => gasta('taco', { opciones: [{ insumoId, cantidad }] });
    expect(con('queso', '50')).toEqual({ carne: '150', queso: '80' });
    expect(con('queso', '-10')).toEqual({ carne: '150', queso: '20' });
    expect(con('queso', '-30')).toEqual({ carne: '150' });
    expect(con('queso', '-90')).toEqual({ carne: '150' });
    expect(con('chile', '5')).toEqual({ carne: '150', queso: '30', chile: '5' });
  });
  it('sin receta, sólo lo que pongan sus opciones', () => {
    expect(gasta('agua')).toEqual({});
    expect(gasta('agua', { opciones: [{ insumoId: 'chile', cantidad: '2' }] })).toEqual({ chile: '2' });
  });
});

describe('cantidades', () => {
  it.each([
    ['850', 'g', '850 g'],
    ['1500', 'g', '1.5 kg'],
    ['12000', 'ml', '12 L'],
    ['1', 'pieza', '1 pieza'],
    ['0.5', 'pieza', '0.5 piezas'],
    ['-300', 'g', '−300 g'],
    ['1234567', 'g', '1,234.6 kg'],
    ['999.96', 'g', '1 kg'],
  ] as const)('%s %s se dice «%s»', (cantidad, unidad, dice) => {
    expect(enPalabras(cantidad, unidad)).toBe(dice);
  });

  it('se escribe en kilos o litros y se guarda en la unidad base, sin punto flotante', () => {
    expect(aBase('1.1', 'kg')).toBe('1100');
    expect(aBase('0.3', 'L')).toBe('300');
    expect(aBase('250', 'g')).toBe('250');
  });

  it('se suman, se restan y se multiplican exactas', () => {
    expect(sumaDe('0.1', '0.2')).toBe('0.3');
    expect(sumaDe('100', '-250.5')).toBe('-150.5');
    expect(sumaDe()).toBe('0');
    expect(veces('0.35', '3')).toBe('1.05');
    expect(veces('200', '-1')).toBe('-200');
  });

  it('en las partes que sea, lo de cada una suma justo lo que se gastó', () => {
    const [todas, gasto] = ['3', '100'];
    const partes = ['0', '1', '2'].map((ya) => parteDe(gasto, { todas, ya, estas: '1' }));
    expect(partes).toEqual(['33.3333', '33.3334', '33.3333']);
    expect(sumaDe(...partes)).toBe(gasto);
    expect(parteDe(gasto, { todas, ya: '0', estas: todas })).toBe(gasto);
    expect(parteDe('0.25', { todas: '0.5', ya: '0.2', estas: '0.3' })).toBe('0.15');
    expect(parteDe(gasto, { todas, ya: '1', estas: '0' })).toBe('0');
  });
});

describe('costos', () => {
  it('un gramo de sal también cuesta: se redondea una sola vez, al final', () => {
    // $18.00 el kilo son 1.8 centavos el gramo.
    const costo = costoPor(1800n, '1000');
    expect(costo).toBe(18_000);
    expect(valorDe(costo, '3')).toBe(5n);
    expect(valorDe(costo, '-3')).toBe(-5n);
    expect(valorDe(null, '3')).toBeNull();
  });

  it('la compra pone el promedio de lo que hay', () => {
    expect(costoTrasComprar({ existencia: '1000', costo: 100_000 }, '1000', 20_000n)).toBe(150_000);
  });

  it('con existencia en negativo, en cero o sin costo, vale el de la compra', () => {
    expect(costoTrasComprar({ existencia: '-500', costo: 100_000 }, '1000', 20_000n)).toBe(200_000);
    expect(costoTrasComprar({ existencia: '300', costo: null }, '1000', 20_000n)).toBe(200_000);
    expect(costoTrasComprar({ existencia: null, costo: 1 }, '1000', 20_000n)).toBe(200_000);
  });

  it('un regalo cuando no había nada no borra lo que cuesta', () => {
    expect(costoTrasComprar({ existencia: '0', costo: 200_000 }, '100', 0n)).toBe(200_000);
    expect(costoTrasComprar({ existencia: '0', costo: null }, '100', 0n)).toBe(0);
    expect(costoTrasComprar({ existencia: '100', costo: 200_000 }, '100', 0n)).toBe(100_000);
  });

  it('el margen, y el precio que lo conserva cerrado en cinco pesos hacia arriba', () => {
    expect(margenPb(30_000n, 9_000n)).toBe(7000);
    expect(margenPb(30_000n, null)).toBeNull();
    expect(margenPb(0n, 100n)).toBeNull();
    expect(precioParaMargen(9_000n, 7000)).toBe(30_000n);
    expect(precioParaMargen(9_100n, 7000)).toBe(30_500n);
  });
});

describe('recetas', () => {
  it('cuenta lo que se pierde al limpiar: para 800 g en el plato, con 20 % de merma, sale un kilo', () => {
    const l = libro([insumo('papa', { costo: 10_000 })], { p: [r('papa', '800', { mermaPb: 2000 })] });
    expect(gastaDe(l, 'p').get('papa')).toBe('1000');
    expect(costoDeRenglon(l, r('papa', '800', { mermaPb: 2000 }))).toBe(1000n);
  });

  it('sin costo es «sin costo»: no se suma a medias', () => {
    const l = libro([insumo('a'), insumo('b', { costo: null })], { p: [r('a', '10'), r('b', '10')] });
    expect(costoDe(l, 'p')).toBeNull();
    expect(sinCosto(l, 'p')).toEqual(['b']);
    expect(costoDe(l, 'sin-receta')).toBeNull();
  });

  it('una preparación se descuenta por sus insumos, y puede llevar otra adentro', () => {
    const prep = (id: string, cantidad: string) => r(id, cantidad, { de: 'preparacion' });
    const l = libro([insumo('chile'), insumo('aceite')], { p: [prep('salsa', '50')] }, [
      { id: 'salsa', nombre: 'Salsa', unidad: 'g', rinde: '500', renglones: [r('chile', '100'), prep('base', '200')] },
      { id: 'base', nombre: 'Base', unidad: 'g', rinde: '400', renglones: [r('aceite', '400')] },
    ]);
    expect([...gastaDe(l, 'p')]).toEqual([
      ['chile', '10'],
      ['aceite', '20'],
    ]);
    expect(losQueUsan(l, 'aceite')).toEqual(['p']);
  });

  it('un tercio no se redondea en cada paso: tres tercios son uno', () => {
    const l = libro([insumo('a')], { p: [r('s', '1', { de: 'preparacion' }), r('s', '1', { de: 'preparacion' }), r('s', '1', { de: 'preparacion' })] }, [
      { id: 's', nombre: 'S', unidad: 'g', rinde: '3', renglones: [r('a', '1')] },
    ]);
    expect(gastaDe(l, 'p').get('a')).toBe('1');
  });

  it('una preparación no puede llevarse a sí misma, ni dando la vuelta', () => {
    const l = libro([], {}, [
      { id: 'x', nombre: 'X', unidad: 'g', rinde: '1', renglones: [r('y', '1', { de: 'preparacion' })] },
      { id: 'y', nombre: 'Y', unidad: 'g', rinde: '1', renglones: [] },
    ]);
    expect(daLaVuelta(l, 'y', 'x')).toBe(true);
    expect(daLaVuelta(l, 'x', 'x')).toBe(true);
    expect(daLaVuelta(l, 'x', 'y')).toBe(false);
  });

  it('una dentro de otra, sólo hasta donde se alcanza a contar lo que gasta', () => {
    const nombre = (n: number) => `s${String(n)}`;
    const cadena = (cuantas: number) =>
      Array.from({ length: cuantas }, (_, n) => ({
        id: nombre(n),
        nombre: nombre(n),
        unidad: 'g' as const,
        rinde: '1',
        renglones: n === 0 ? [r('chile', '1')] : [r(nombre(n - 1), '1', { de: 'preparacion' })],
      }));
    const llena = libro([insumo('chile')], { p: [r('s7', '1', { de: 'preparacion' })] }, [
      ...cadena(8),
      { id: 'nueva', nombre: 'Nueva', unidad: 'g', rinde: '1', renglones: [r('chile', '1')] },
    ]);
    expect(gastaDe(llena, 'p').get('chile')).toBe('1');
    expect(cabeDentro(llena, 'nueva', 's6')).toBe(true);
    expect(cabeDentro(llena, 'nueva', 's7')).toBe(false);
    // Tampoco por abajo: la de hasta el fondo ya tiene siete encima.
    expect(cabeDentro(llena, 's0', 'nueva')).toBe(false);
    expect(cabeDentro(llena, 's7', 'nueva')).toBe(true);
  });

  it('para cuántos alcanza lo manda el que se acaba primero, y nunca da negativo', () => {
    const l = libro([insumo('carne', { existencia: '2800' }), insumo('queso', { existencia: '5000' })], {
      p: [r('carne', '200'), r('queso', '100')],
      q: [r('carne', '3000')],
    });
    expect(alcanzaPara(l, 'p')).toEqual({ platillos: 14, primero: 'carne' });
    expect(alcanzaPara(l, 'q')).toEqual({ platillos: 0, primero: 'carne' });
    expect(alcanzaPara(libro([insumo('carne', { existencia: '-50' })], { p: [r('carne', '200')] }), 'p')?.platillos).toBe(0);
    expect(alcanzaPara(l, 'sin-receta')).toBeNull();
  });

  it('la sal sin cuenta y el empaque de para llevar no detienen un platillo que se come aquí', () => {
    const l = libro([insumo('sal', { existencia: null }), insumo('caja', { existencia: '0' }), insumo('carne')], {
      p: [r('sal', '5'), r('carne', '100'), r('caja', '1', { cuando: 'llevar' })],
    });
    expect(alcanzaPara(l, 'p')).toEqual({ platillos: 10, primero: 'carne' });
    expect(gastaDe(l, 'p', 'llevar').get('caja')).toBe('1');
  });
});

describe('cuánto hay', () => {
  const ritmo = { gastoDiario: '100', diasParaComprar: 3 };

  it('poco es que no llega a la próxima compra; nada, cero o menos', () => {
    expect(nivelDe(insumo('x', { existencia: '1000' }), ritmo)).toBe('bien');
    expect(nivelDe(insumo('x', { existencia: '250' }), ritmo)).toBe('poco');
    expect(nivelDe(insumo('x', { existencia: '0' }), ritmo)).toBe('nada');
    expect(nivelDe(insumo('x', { existencia: null }), ritmo)).toBe('sin_cuenta');
  });

  it('el mínimo puesto a mano manda sobre el calculado', () => {
    expect(nivelDe(insumo('x', { existencia: '900', minimo: '950' }), ritmo)).toBe('poco');
    expect(nivelDe(insumo('x', { existencia: '250', minimo: '200' }), ritmo)).toBe('bien');
  });

  it('dice para cuántos días alcanza; sin gasto no lo inventa', () => {
    expect(diasQueAlcanza(insumo('x', { existencia: '250' }), ritmo)).toBe(2);
    expect(diasQueAlcanza(insumo('x', { existencia: '250' }), { ...ritmo, gastoDiario: '0' })).toBeNull();
  });

  it('propone comprar presentaciones enteras, hacia arriba, y nada si alcanza', () => {
    expect(cuantasComprar(insumo('x', { existencia: '250' }), { gastoDiario: '100', diasParaComprar: 7 }, '200')).toBe(3);
    expect(cuantasComprar(insumo('x', { existencia: '5000' }), { gastoDiario: '100', diasParaComprar: 7 }, '200')).toBe(0);
    expect(cuantasComprar(insumo('x', { existencia: '-100' }), { gastoDiario: '100', diasParaComprar: 1 }, '100')).toBe(3);
  });
});

describe('entender lo que se escribe', () => {
  const insumos = [
    insumo('arrachera', { nombre: 'Arrachera' }),
    insumo('crema', { nombre: 'Crema ácida', unidad: 'ml' }),
    insumo('huevo', { nombre: 'Huevo', unidad: 'pieza' }),
    insumo('queso', { nombre: 'Queso Oaxaca' }),
  ];

  it.each([
    ['200 g arrachera', '200', 'g', 'arrachera'],
    ['200g arrachera', '200', 'g', 'arrachera'],
    ['1.5 kilos de arrachera', '1500', 'g', 'arrachera'],
    ['1,5 kg arrachera', '1500', 'g', 'arrachera'],
    ['1,500 g arrachera', '1500', 'g', 'arrachera'],
    ['12,000 g arrachera', '12000', 'g', 'arrachera'],
    ['0,125 kg arrachera', '125', 'g', 'arrachera'],
    ['medio litro crema acida', '500', 'ml', 'crema'],
    ['3 huevos', '3', null, 'huevo'],
    ['arrachera 180', '180', null, 'arrachera'],
    ['oaxaca', null, null, 'queso'],
    ['20 epazote', '20', null, null],
  ] as const)('«%s»', (texto, cantidad, unidad, id) => {
    const e = entender(texto, insumos);
    expect([e.cantidad, e.unidad, e.halla[0]?.id ?? null]).toEqual([cantidad, unidad, id]);
  });

  it('lo que no conoce lo devuelve con su nombre, para darlo de alta ahí mismo', () => {
    expect(entender('20 g de hoja santa', insumos)).toMatchObject({ nombre: 'hoja santa', halla: [] });
  });
});
