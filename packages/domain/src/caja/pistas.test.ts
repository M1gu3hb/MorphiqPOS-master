import { describe, expect, it } from 'vitest';

import { pistasDelConteo, type LoDelTurno } from './pistas.ts';

const NADA: LoDelTurno = {
  propinas: [],
  cobros: [],
  movimientos: [],
  fondoCentavos: 50_000n,
  dejadoCentavos: 50_000n,
};
const cobro = (cuentaId: string, metodo: 'efectivo' | 'tarjeta' | 'transferencia', centavos: bigint) => ({
  cuentaId,
  folio: `T-${cuentaId}`,
  metodo,
  centavos,
});
const movimiento = (id: string, motivo: string, montoCentavos: bigint) => ({ id, motivo, montoCentavos });
const pistas = (diferencia: bigint, turno: Partial<LoDelTurno>) =>
  pistasDelConteo(diferencia, { ...NADA, ...turno });

describe('por qué no cuadra el cajón', () => {
  it('si cuadra, o si nada vale eso, no dice nada', () => {
    const turno = { cobros: [cobro('1', 'efectivo', 9_600n)] };
    expect(pistas(0n, turno)).toEqual([]);
    expect(pistas(-49n, turno)).toEqual([]);
    expect(pistas(-12_300n, turno)).toEqual([]);
  });

  it('falta justo la propina de alguien: quizá ya se le dio', () => {
    const suya = { para: 'persona', persona: { id: 'm', nombre: 'Mesera' }, faltaCentavos: 7_000n } as const;
    const cocina = { para: 'cocina', persona: null, faltaCentavos: 3_000n } as const;
    const propinas = [suya, cocina];
    expect(pistas(-7_000n, { propinas })).toEqual([
      { tipo: 'propina', para: 'persona', persona: suya.persona, centavos: 7_000 },
    ]);
    expect(pistas(-3_000n, { propinas })).toMatchObject([{ tipo: 'propina', para: 'cocina' }]);
    // Si sobra, no se ha dado de más.
    expect(pistas(7_000n, { propinas })).toEqual([]);
  });

  it('un cobro con otra forma de pago: el de efectivo si falta, los otros si sobra', () => {
    const cobros = [cobro('1', 'efectivo', 20_000n), cobro('2', 'tarjeta', 20_000n)];
    expect(pistas(-20_000n, { cobros })).toEqual([
      { tipo: 'forma', cuentaId: '1', folio: 'T-1', metodo: 'efectivo', centavos: 20_000 },
    ]);
    expect(pistas(20_000n, { cobros })).toMatchObject([{ tipo: 'forma', cuentaId: '2' }]);
  });

  it('los centavos que no hay en monedas no la esconden', () => {
    const cobros = [cobro('1', 'efectivo', 9_633n)];
    expect(pistas(-9_600n, { cobros })).toHaveLength(1);
    expect(pistas(-9_650n, { cobros })).toHaveLength(1);
    expect(pistas(-9_583n, { cobros })).toEqual([]);
    expect(pistas(-9_683n, { cobros })).toEqual([]);
  });

  it('un movimiento que no pasó: la entrada si falta, la salida si sobra; y dice si está dos veces', () => {
    const movimientos = [
      movimiento('a', 'Hielo', -8_000n),
      movimiento('b', 'Cambio', 8_000n),
      movimiento('c', 'Hielo', -8_000n),
    ];
    expect(pistas(-8_000n, { movimientos })).toEqual([
      { tipo: 'movimiento', movimientoId: 'b', motivo: 'Cambio', dosVeces: false, centavos: 8_000 },
    ]);
    // Los dos iguales son una sola pista: el último.
    expect(pistas(8_000n, { movimientos })).toEqual([
      { tipo: 'movimiento', movimientoId: 'c', motivo: 'Hielo', dosVeces: true, centavos: 8_000 },
    ]);
  });

  it('abrió con otra cantidad de la que quedó', () => {
    const fondo = { fondoCentavos: 50_000n, dejadoCentavos: 40_000n };
    const pista = { tipo: 'fondo', fondoCentavos: 50_000, dejadoCentavos: 40_000, centavos: 10_000 };
    expect(pistas(-10_000n, fondo)).toEqual([pista]);
    expect(pistas(10_000n, fondo)).toEqual([]);
    expect(pistas(10_000n, { fondoCentavos: 40_000n, dejadoCentavos: 50_000n })).toMatchObject([
      { tipo: 'fondo', centavos: 10_000 },
    ]);
    expect(pistas(-50_000n, { dejadoCentavos: null })).toEqual([]);
  });

  it('dos cuando mucho, lo más probable primero', () => {
    const cobros = [1, 2, 3].map((n) => cobro(String(n), 'efectivo', 5_000n));
    const propinas = [{ para: 'cocina', persona: null, faltaCentavos: 5_000n }] as const;
    expect(pistas(-5_000n, { cobros, propinas }).map((p) => p.tipo)).toEqual(['propina', 'forma']);
  });
});
