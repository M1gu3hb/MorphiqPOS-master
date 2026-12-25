import { describe, expect, it } from 'vitest';

import {
  autorizaEnLaCaja,
  permisoEnLaCaja,
  permisoParaCorregirPago,
  permisoParaDevolverPago,
  permisoParaDeshacer,
  permisoParaMover,
  sacadoSinPin,
  type QuienPaga,
} from './quien-puede.ts';

const GERENCIA = ['gerente', 'administrador', 'dueno'];
const SIN_CAJA = ['cocina', 'almacen', 'contador', ''];

describe('permisoParaDevolverPago', () => {
  const efectivo = { metodo: 'efectivo', enSuCaja: true, propinaEntregadaCentavos: 0n };

  it('el efectivo que sigue en su caja, de un toque; lo demás lo autoriza gerencia', () => {
    for (const rol of ['mesero', 'cajero', ...GERENCIA]) {
      expect(permisoParaDevolverPago(rol, efectivo)).toBe('libre');
    }
    const otros = [
      { ...efectivo, metodo: 'tarjeta' },
      { ...efectivo, metodo: 'transferencia' },
      { ...efectivo, enSuCaja: false },
      { ...efectivo, propinaEntregadaCentavos: 1n },
    ];
    for (const uno of otros) {
      for (const rol of ['mesero', 'cajero']) expect(permisoParaDevolverPago(rol, uno)).toBe('con_pin');
      for (const rol of GERENCIA) expect(permisoParaDevolverPago(rol, uno)).toBe('libre');
    }
    for (const rol of SIN_CAJA) {
      expect(permisoParaDevolverPago(rol, efectivo)).toBe('no');
      expect(permisoParaDevolverPago(rol, { ...efectivo, metodo: 'tarjeta' })).toBe('no');
    }
  });
});

describe('permisoParaCorregirPago', () => {
  const MINUTO = 60_000;
  const recien = { esSuyo: true, hace: 10 * MINUTO };

  it('quien lo cobró, diez minutos sin PIN; después o si fue otro, con el de gerencia', () => {
    for (const rol of ['mesero', 'cajero']) {
      expect(permisoParaCorregirPago(rol, recien)).toBe('libre');
      expect(permisoParaCorregirPago(rol, { ...recien, hace: 10 * MINUTO + 1 })).toBe('con_pin');
      expect(permisoParaCorregirPago(rol, { ...recien, esSuyo: false })).toBe('con_pin');
    }
    for (const rol of GERENCIA) {
      expect(permisoParaCorregirPago(rol, { esSuyo: false, hace: 600 * MINUTO })).toBe('libre');
    }
    for (const rol of SIN_CAJA) expect(permisoParaCorregirPago(rol, recien)).toBe('no');
  });
});

describe('permisoEnLaCaja', () => {
  it('abren y cierran la caja y gerencia; el mesero abre con PIN y no cierra', () => {
    for (const rol of ['cajero', ...GERENCIA]) {
      expect(permisoEnLaCaja(rol, 'abrir')).toBe('libre');
      expect(permisoEnLaCaja(rol, 'cerrar')).toBe('libre');
    }
    expect(permisoEnLaCaja('mesero', 'abrir')).toBe('con_pin');
    expect(permisoEnLaCaja('mesero', 'cerrar')).toBe('no');
  });

  it('reabrir lleva siempre el PIN de la dueña, y sólo el suyo sirve', () => {
    for (const rol of ['cajero', ...GERENCIA]) expect(permisoEnLaCaja(rol, 'reabrir')).toBe('con_pin');
    expect(permisoEnLaCaja('mesero', 'reabrir')).toBe('no');
    expect(autorizaEnLaCaja('dueno', 'reabrir')).toBe(true);
    for (const rol of ['gerente', 'administrador', 'cajero']) expect(autorizaEnLaCaja(rol, 'reabrir')).toBe(false);
  });

  it('cancelar un cobro: gerencia sola; mesero y caja con PIN de gerencia', () => {
    for (const rol of GERENCIA) {
      expect(permisoEnLaCaja(rol, 'cancelar_un_cobro')).toBe('libre');
      expect(autorizaEnLaCaja(rol, 'cancelar_un_cobro')).toBe(true);
    }
    for (const rol of ['mesero', 'cajero']) {
      expect(permisoEnLaCaja(rol, 'cancelar_un_cobro')).toBe('con_pin');
      expect(autorizaEnLaCaja(rol, 'cancelar_un_cobro')).toBe(false);
    }
  });

  it.each(SIN_CAJA)('«%s» no toca la caja', (rol) => {
    for (const accion of ['abrir', 'cerrar', 'reabrir', 'cancelar_un_cobro'] as const) {
      expect(permisoEnLaCaja(rol, accion)).toBe('no');
    }
    expect(permisoParaMover(rol, 'retiro', 100n)).toBe('no');
  });
});

describe('permisoParaMover', () => {
  it('la cajera hace sola su retiro y mete dinero; lo demás, con PIN', () => {
    expect(permisoParaMover('cajero', 'retiro', -900_000n)).toBe('libre');
    for (const entra of ['entrada_cambio', 'deposito'] as const) {
      expect(permisoParaMover('cajero', entra, 900_000n)).toBe('libre');
    }
    for (const tipo of ['gasto', 'ajuste', 'propina_entregada'] as const) {
      expect(permisoParaMover('cajero', tipo, 1n)).toBe('con_pin');
    }
  });

  it('desde la cantidad que puso el negocio, el retiro de la caja lleva PIN', () => {
    const desde500 = { retiroConPinDesde: 50_000n };
    for (const signo of [1n, -1n]) {
      expect(permisoParaMover('cajero', 'retiro', signo * 49_999n, desde500)).toBe('libre');
      expect(permisoParaMover('cajero', 'retiro', signo * 50_000n, desde500)).toBe('con_pin');
      expect(permisoParaMover('cajero', 'retiro', signo * 50_001n, desde500)).toBe('con_pin');
    }
    expect(permisoParaMover('gerente', 'retiro', -50_000n, desde500)).toBe('libre');
    expect(permisoParaMover('cajero', 'entrada_cambio', 50_000n, desde500)).toBe('libre');
  });

  it('cuenta lo que ya se retiró sin PIN: varios chicos no se brincan el límite', () => {
    const con = (sacadoSinPin: bigint, monto: bigint, rol = 'cajero') =>
      permisoParaMover(rol, 'retiro', -monto, { retiroConPinDesde: 50_000n, sacadoSinPin });
    expect(con(49_900n, 99n)).toBe('libre');
    expect(con(49_900n, 100n)).toBe('con_pin');
    expect(con(60_000n, 1n)).toBe('con_pin');
    expect(con(60_000n, 900_000n, 'gerente')).toBe('libre');
    expect(permisoParaMover('cajero', 'retiro', -1n, { retiroConPinDesde: null, sacadoSinPin: 900_000n })).toBe(
      'libre',
    );
  });

  it('desde $0 es siempre; sin cantidad, nunca', () => {
    expect(permisoParaMover('cajero', 'retiro', -1n, { retiroConPinDesde: 0n })).toBe('con_pin');
    expect(permisoParaMover('cajero', 'retiro', -900_000n, { retiroConPinDesde: null })).toBe('libre');
  });

  it('a proveedores les paga la caja sola sólo si el negocio lo dijo', () => {
    const pagar = (rol: string, pagaProveedores: QuienPaga) =>
      permisoParaMover(rol, 'gasto', -80_000n, { pagaProveedores });
    for (const quien of ['caja', 'ambos'] as const) expect(pagar('cajero', quien)).toBe('libre');
    expect(pagar('almacen', 'ambos')).toBe('no');
    for (const quien of ['almacen', 'gerencia'] as const) expect(pagar('cajero', quien)).toBe('con_pin');
    expect(permisoParaMover('cajero', 'gasto', -80_000n)).toBe('con_pin');
    for (const rol of GERENCIA) expect(pagar(rol, 'gerencia')).toBe('libre');
    expect(pagar('mesero', 'caja')).toBe('no');
    // Lo demás sigue con PIN: esa regla sólo es de los pagos.
    for (const tipo of ['ajuste', 'propina_entregada'] as const) {
      expect(permisoParaMover('cajero', tipo, 1n, { pagaProveedores: 'caja' })).toBe('con_pin');
    }
  });

  it('con «ambos», el gasto y el retiro comparten el límite del turno; con «caja», el gasto no lo tiene', () => {
    const gasto = (pagaProveedores: QuienPaga, sacadoSinPin: bigint, monto: bigint, rol = 'cajero') =>
      permisoParaMover(rol, 'gasto', -monto, { pagaProveedores, sacadoSinPin, retiroConPinDesde: 50_000n });
    expect(gasto('ambos', 0n, 49_999n)).toBe('libre');
    expect(gasto('ambos', 0n, 50_000n)).toBe('con_pin');
    expect(gasto('ambos', 30_000n, 20_000n)).toBe('con_pin');
    expect(gasto('ambos', 30_000n, 900_000n, 'gerente')).toBe('libre');
    expect(gasto('caja', 90_000n, 900_000n)).toBe('libre');
    for (const quien of ['gerencia', 'almacen'] as const) expect(gasto(quien, 0n, 1n)).toBe('con_pin');
  });

  it('el mesero no mueve el cajón ni con PIN', () => {
    expect(permisoParaMover('mesero', 'propina_entregada', 1n)).toBe('no');
    expect(permisoParaMover('mesero', 'entrada_cambio', 1n)).toBe('no');
  });
});

describe('sacadoSinPin', () => {
  const retiro = { tipo: 'retiro', montoCentavos: -10_000n, rol: 'cajero', conPin: false, deshecho: false } as const;

  it('suma los retiros que la caja hizo sola', () => {
    expect(sacadoSinPin([], 'ambos')).toBe(0n);
    expect(sacadoSinPin([retiro, { ...retiro, montoCentavos: -499n }], 'gerencia')).toBe(10_499n);
  });

  it('los gastos suman con «ambos»; con «caja» no llevan límite, y no le quitan al del retiro', () => {
    const dos = [retiro, { ...retiro, tipo: 'gasto' as const, montoCentavos: -700n }];
    expect(sacadoSinPin(dos, 'ambos')).toBe(10_700n);
    for (const quien of ['caja', 'almacen', 'gerencia'] as const) expect(sacadoSinPin(dos, quien)).toBe(10_000n);
  });

  it('no cuentan los que llevaron PIN, los de gerencia, los deshechos ni los ajustes', () => {
    const otros = [
      { ...retiro, conPin: true },
      ...GERENCIA.map((rol) => ({ ...retiro, rol })),
      { ...retiro, deshecho: true },
      { ...retiro, tipo: 'propina_entregada' as const },
      { ...retiro, tipo: 'ajuste' as const, montoCentavos: 10_000n },
    ];
    expect(sacadoSinPin([...otros, retiro], 'ambos')).toBe(10_000n);
  });

  it('si no se sabe quién lo hizo, cuenta', () => {
    expect(sacadoSinPin([{ ...retiro, rol: null }], 'ambos')).toBe(10_000n);
  });
});

describe('el límite del turno, con los mismos casos que la pantalla de Cajas', () => {
  // En pesos, como están en `permisos-de-caja.test.mjs`.
  type Paso = readonly ['retiro' | 'gasto' | 'propina_entregada' | 'entrada_cambio', number, 'con PIN'?];
  const hechos = (pasos: readonly Paso[], deshechos: readonly number[] = []) =>
    pasos.map(([tipo, pesos, pin], i) => ({
      tipo,
      montoCentavos: BigInt(pesos * 100),
      rol: 'cajero',
      conPin: pin !== undefined,
      deshecho: deshechos.includes(i),
    }));
  const turno = (movimientos: ReturnType<typeof hechos>, pagaProveedores: QuienPaga = 'ambos') => {
    const sacado = sacadoSinPin(movimientos, pagaProveedores);
    const reglas = { retiroConPinDesde: 50_000n, sacadoSinPin: sacado, pagaProveedores };
    const pide = (tipo: 'retiro' | 'gasto', ...montos: number[]) =>
      montos.map((centavos) => permisoParaMover('cajero', tipo, BigInt(-centavos), reglas));
    return { sacado, pide };
  };
  const JUSTO = ['libre', 'con_pin'];

  it('cuenta lo que ya se retiró sin PIN; ni lo que llevó PIN ni lo deshecho', () => {
    expect(turno([]).pide('retiro', 49_999, 50_000)).toEqual(JUSTO);
    const pasos: Paso[] = [['retiro', -300], ['retiro', -800, 'con PIN']];
    expect(turno(hechos(pasos)).sacado).toBe(30_000n);
    expect(turno(hechos(pasos)).pide('retiro', 19_999, 20_000)).toEqual(JUSTO);
    expect(turno(hechos(pasos, [1])).sacado).toBe(30_000n);
    expect(turno(hechos(pasos, [0, 1])).sacado).toBe(0n);
    expect(turno(hechos([['retiro', -499]])).pide('retiro', 99, 100)).toEqual(JUSTO);
  });

  it('un gasto sigue la regla de proveedores', () => {
    const gasto = (paga: QuienPaga) => turno([], paga).pide('gasto', 1, 49_999, 50_000);
    expect(gasto('ambos')).toEqual(['libre', 'libre', 'con_pin']);
    expect(gasto('caja')).toEqual(['libre', 'libre', 'libre']);
    for (const paga of ['almacen', 'gerencia'] as const) {
      expect(gasto(paga)).toEqual(['con_pin', 'con_pin', 'con_pin']);
    }
  });

  it('gastos y retiros suman juntos: cambiar de concepto no se brinca el límite', () => {
    const pasos: Paso[] = [
      ['gasto', -200],
      ['gasto', -100],
      ['retiro', -150],
      ['gasto', -700, 'con PIN'],
      ['propina_entregada', -50, 'con PIN'],
      ['entrada_cambio', 400],
    ];
    const juntos = turno(hechos(pasos));
    expect(juntos.sacado).toBe(45_000n);
    for (const tipo of ['retiro', 'gasto'] as const) expect(juntos.pide(tipo, 4_999, 5_000)).toEqual(JUSTO);
    const solaLaCaja = turno(hechos(pasos), 'caja');
    expect(solaLaCaja.sacado).toBe(15_000n);
    expect(solaLaCaja.pide('retiro', 34_999, 35_000)).toEqual(JUSTO);
    const sinLaCompra = turno(hechos(pasos, [0]));
    expect(sinLaCompra.sacado).toBe(25_000n);
    expect(sinLaCompra.pide('gasto', 24_999, 25_000)).toEqual(JUSTO);
  });
});

describe('permisoParaDeshacer', () => {
  it('lo que salió vuelve sin PIN; lo que entró y el ajuste, con PIN', () => {
    for (const sale of ['retiro', 'gasto', 'propina_entregada'] as const) {
      expect(permisoParaDeshacer('cajero', sale)).toBe('libre');
    }
    for (const tipo of ['deposito', 'entrada_cambio', 'ajuste'] as const) {
      expect(permisoParaDeshacer('cajero', tipo)).toBe('con_pin');
      for (const rol of GERENCIA) expect(permisoParaDeshacer(rol, tipo)).toBe('libre');
    }
    for (const rol of SIN_CAJA) expect(permisoParaDeshacer(rol, 'retiro')).toBe('no');
    expect(permisoParaDeshacer('mesero', 'retiro')).toBe('no');
  });
});
