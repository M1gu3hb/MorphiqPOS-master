import { describe, expect, it } from 'vitest';

import { alCobrarla, alReintentar, alSoltarla, trasElAviso, trasMoverlo, type PagoAnotado } from './pagos.ts';
import { cuentaDe, type EstadoDePago } from './vida.ts';

const pago = (estado: EstadoDePago, mas: Partial<PagoAnotado> = {}): PagoAnotado => ({
  id: estado, tipo: 'anticipo', pedido: 20_000, centavos: 20_000, falta: null, estado, ...mas,
});
const TODOS: readonly EstadoDePago[] = [
  'abierto', 'cerrado', 'no-paso', 'pagado', 'guardada', 'suelta', 'por-devolver', 'devuelto', 'por-cobrar', 'cobrado', 'raro', 'atorado',
];

describe('lo que dice el proveedor', () => {
  it('pagado por lo que se pidió, queda pagado; por otro monto lo ve una persona', () => {
    expect(trasElAviso(pago('abierto'), { que: 'pagado', centavos: 20_000 })).toBe('pagado');
    expect(trasElAviso(pago('abierto'), { que: 'pagado', centavos: 19_999 })).toBe('raro');
    expect(trasElAviso(pago('abierto'), { que: 'pagado', centavos: 20_001 })).toBe('raro');
  });
  it('de una garantía se espera la tarjeta guardada: si cobraron, algo salió mal', () => {
    const garantia = pago('abierto', { tipo: 'garantia' });
    expect(trasElAviso(garantia, { que: 'guardada', centavos: 20_000 })).toBe('guardada');
    expect(trasElAviso(garantia, { que: 'pagado', centavos: 20_000 })).toBe('raro');
    expect(trasElAviso(pago('abierto'), { que: 'guardada', centavos: 20_000 })).toBe('raro');
  });
  it('si pagan uno que ya se había cerrado o que no pasó la primera vez, cuenta', () => {
    for (const estado of ['cerrado', 'no-paso'] as const) expect(trasElAviso(pago(estado), { que: 'pagado', centavos: 20_000 })).toBe('pagado');
  });
  it('lo que ya se sabía no se cambia: ni un segundo «pagado», ni un «no pasó» que llega tarde', () => {
    const yaDichos = TODOS.filter((uno) => !['abierto', 'cerrado', 'no-paso'].includes(uno));
    for (const estado of yaDichos) expect(trasElAviso(pago(estado), { que: 'pagado', centavos: 20_000 })).toBeNull();
    for (const estado of TODOS) expect(trasElAviso(pago(estado), { que: 'no-paso', centavos: 0 })).toBe(estado === 'abierto' ? 'no-paso' : null);
  });
});

describe('mover el dinero', () => {
  it('al soltarla regresa todo lo que sigue aquí, y nada de lo que ya se fue', () => {
    expect(alSoltarla(TODOS.map((uno) => pago(uno)), false)).toEqual([
      { id: 'abierto', estado: 'cerrado' },
      { id: 'pagado', estado: 'por-devolver' },
      { id: 'guardada', estado: 'suelta' },
      { id: 'raro', estado: 'por-devolver' },
    ]);
  });
  it('si le cuesta, el anticipo se queda y la garantía se cobra', () => {
    expect(alSoltarla([pago('pagado'), pago('guardada', { tipo: 'garantia' })], true)).toEqual([{ id: 'guardada', estado: 'por-cobrar' }]);
  });
  it('una tarjeta guardada por otro monto no se devuelve: no entró nada', () => {
    expect(alSoltarla([pago('raro', { centavos: 0 })], false)).toEqual([{ id: 'raro', estado: 'suelta' }]);
  });
  it('se cobra sólo la garantía guardada, y se vuelve a pedir sólo lo atorado', () => {
    expect(alCobrarla(TODOS.map((uno) => pago(uno)))).toEqual([{ id: 'guardada', estado: 'por-cobrar' }]);
    expect(alReintentar([pago('pagado'), pago('atorado', { falta: 'cobrar' }), pago('atorado', { id: 'b', falta: 'devolver' })], false)).toEqual([
      { id: 'atorado', estado: 'por-cobrar' },
      { id: 'b', estado: 'por-devolver' },
    ]);
  });
  it('de una que se venció regresa lo que se quedó dentro; de una en pie, nada', () => {
    const suyos = [pago('pagado'), pago('guardada', { tipo: 'garantia' }), pago('devuelto'), pago('cerrado')];
    expect(alReintentar(suyos, true)).toEqual([{ id: 'pagado', estado: 'por-devolver' }, { id: 'guardada', estado: 'suelta' }]);
    expect(alReintentar(suyos, false)).toEqual([]);
  });
  it('se dice devuelto o cobrado hasta que el proveedor contesta que sí', () => {
    expect(trasMoverlo('por-devolver', true)).toEqual({ estado: 'devuelto', falta: null });
    expect(trasMoverlo('por-cobrar', true)).toEqual({ estado: 'cobrado', falta: null });
    expect(trasMoverlo('por-devolver', false)).toEqual({ estado: 'atorado', falta: 'devolver' });
    expect(trasMoverlo('por-cobrar', false)).toEqual({ estado: 'atorado', falta: 'cobrar' });
  });
  it('pagado dos veces y devuelto el segundo: el primero sigue cubriendo', () => {
    const cuenta = cuentaDe({ revisa: false, cobro: 'anticipo', total: 20_000, porque: 'siempre' }, [pago('pagado'), pago('devuelto')]);
    expect(cuenta).toMatchObject({ pagado: 40_000, devuelto: 20_000, neto: 20_000, cubierta: true, dinero: 'bien' });
  });
});
