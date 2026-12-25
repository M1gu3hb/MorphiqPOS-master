import { describe, expect, it } from 'vitest';

import { entenderBusqueda, loQueLleva } from './buscar.ts';

const pedazos = (escrito: string) => entenderBusqueda(escrito).pedazos;
const texto = (uno: string) => ({ que: 'texto', texto: uno });

describe('lo que se teclea para encontrar una venta', () => {
  it('un número suelto puede ser un folio, una mesa, un monto o un teléfono', () => {
    expect(pedazos('1042')).toEqual([
      { que: 'numero', digitos: '1042', monto: { desde: 104_200n, hasta: 104_299n }, soloMonto: false },
    ]);
  });

  it.each([
    ['$1,280.50', '1280', 128_050n, 128_050n],
    ['1280.5', '1280', 128_050n, 128_050n],
    ['$450', '450', 45_000n, 45_099n],
  ])('%s sólo es un monto', (escrito, digitos, desde, hasta) => {
    expect(pedazos(escrito)).toEqual([{ que: 'numero', digitos, monto: { desde, hasta }, soloMonto: true }]);
  });

  it('un teléfono, aunque se escriba a pedazos, es uno solo y no es un monto', () => {
    const uno = [{ que: 'numero', digitos: '9931234567', monto: null, soloMonto: false }];
    for (const escrito of ['9931234567', '993 123 4567', '993-123-4567', '99 3123 4567']) {
      expect(pedazos(escrito)).toEqual(uno);
    }
  });

  it('con sus letras es un folio, con guion o sin él', () => {
    for (const escrito of ['MP-1042', 'mp1042', 'MP-C-1042']) {
      expect(pedazos(escrito)).toEqual([{ que: 'folio', digitos: '1042' }]);
    }
  });

  it('«mesa 7» es una mesa, y «bolsa 12», un pedido', () => {
    expect(entenderBusqueda('Mesa 7')).toEqual({ dia: null, lugar: { que: 'mesa', numero: 7 }, pedazos: [] });
    expect(entenderBusqueda('bolsa #12 tarjeta')).toEqual({
      dia: null,
      lugar: { que: 'pedido', numero: 12 },
      pedazos: [texto('tarjeta')],
    });
    // Sin número todavía se está escribiendo.
    expect(entenderBusqueda('mesa')).toEqual({ dia: null, lugar: null, pedazos: [texto('mesa')] });
    expect(entenderBusqueda('sobremesa 7').lugar).toBeNull();
  });

  it('«ayer» y «hoy» son el día, no una palabra', () => {
    expect(entenderBusqueda('arrachera de ayer')).toEqual({ dia: 'ayer', lugar: null, pedazos: [texto('arrachera')] });
    expect(entenderBusqueda('HOY').dia).toBe('hoy');
    expect(entenderBusqueda('ayerdi')).toMatchObject({ dia: null, pedazos: [texto('ayerdi')] });
  });

  it('sin acentos, sin mayúsculas y sin signos', () => {
    expect(pedazos('  José   PIÑA ')).toEqual([texto('jose'), texto('pina')]);
    expect(pedazos("%  _  o'farrill \\")).toEqual([texto('ofarrill')]);
    expect(pedazos('coca-cola 7-up')).toEqual([texto('coca'), texto('cola'), texto('up')]);
  });

  it('vacío no pide nada, y de lo muy largo sólo cuenta el principio', () => {
    expect(entenderBusqueda('  ')).toEqual({ dia: null, lugar: null, pedazos: [] });
    expect(pedazos('uno dos tres cuatro cinco seis siete')).toHaveLength(6);
  });
});

describe('lo que lleva una venta', () => {
  const uno = (nombre: string, cantidad = 1) => ({ nombre, cantidad });

  it('los tres primeros y cuántos más', () => {
    expect(loQueLleva([uno('Arrachera'), uno('Agua', 2), uno('Sopa'), uno('Flan', 2), uno('Café')])).toBe(
      'Arrachera, 2 Agua, Sopa y 3 más',
    );
    expect(loQueLleva([uno('Arrachera')])).toBe('Arrachera');
    expect(loQueLleva([])).toBe('');
  });

  it('lo mismo pedido dos veces se junta', () => {
    expect(loQueLleva([uno('Agua'), uno('Sopa'), uno('Agua', 2)])).toBe('3 Agua, Sopa');
  });
});
