import { describe, expect, it } from 'vitest';

import {
  alReves, alSumar, foto, loQueCuenta, loQueFalta, loQueSuma, masMeses, yaSeCanjeo,
} from './libro.ts';
import type { CuentaPagada, Movimiento, PorEscribir, Programa } from './tipos.ts';

const DIA = 86_400_000;
const HOY = Date.UTC(2026, 5, 10, 18);
const cafe = { id: 'cafe', nombre: 'Café de olla', en: 4, costo: 1_400 };
const postre = { id: 'postre', nombre: 'Postre', en: 8, costo: 3_600 };
const PROGRAMA: Programa = {
  encendido: true, como: 'visitas',
  visitas: { cuantas: 8, minimo: 0, premios: [cafe, postre] },
  puntos: { porCada: 10_000, da: 10, premios: [{ ...cafe, en: 80 }] },
  fuera: [], conDescuento: true, paraLlevar: true, caduca: 12, caducaDesde: null,
  canjea: 'piso', enCobrar: false, topes: { porDia: 1 }, guardaDias: 365,
};
const EN_PUNTOS: Programa = { ...PROGRAMA, como: 'puntos' };
const cuenta = (consumo: number, mas: Partial<CuentaPagada> = {}): CuentaPagada => ({
  consumo, rebaja: 0, llevar: false, por: { brasa: consumo }, ...mas,
});

/** Una tarjeta en la mano: escribe lo que dicen las reglas, como lo hará el servidor. */
function tarjeta(programa = PROGRAMA) {
  let movimientos: readonly Movimiento[] = [];
  let ahora = HOY;
  let p = programa;
  const escribir = (nuevos: readonly PorEscribir[], suGrupo?: string) => {
    const primero = `m${movimientos.length + 1}`;
    const listos = nuevos.map((uno, i): Movimiento => ({
      sobre: null, cuentaId: null, consumo: null, regla: null, premio: null, ...uno,
      id: `m${movimientos.length + 1 + i}`, cuando: ahora, dia: '2026-06-10', grupo: suGrupo ?? primero,
    }));
    movimientos = [...movimientos, ...listos];
    return listos;
  };
  const sumar = (consumo = 20_000, base: Partial<PorEscribir> = {}) => {
    const s = loQueSuma(p, cuenta(consumo));
    const que = base.que ?? (p.como === 'puntos' ? 'puntos' : 'visita');
    const va = alSumar(p, movimientos, ahora, {
      que, de: p.como, cuanto: s.cuanto, consumo: s.consumo, regla: s.regla, cuentaId: `c${movimientos.length}`, ...base,
    });
    if (va.vencido) escribir([va.vencido]);
    const [primero] = escribir([va.nuevo]);
    if (!primero) throw new Error('sin movimiento');
    const ganados = escribir(va.gana.map((premio) => ({ que: 'gana', de: p.como, cuanto: 0, premio })), primero.id);
    if (va.llena !== null) {
      escribir([{ que: 'llena', de: p.como, cuanto: -va.llena, sobre: ganados.at(-1)?.id ?? null }], primero.id);
    }
    return { id: primero.id, gano: va.gana.map(({ id }) => id), vencio: va.vencido !== null };
  };
  return {
    sumar,
    canjear: (gana: string) => escribir([{ que: 'canje', de: p.como, cuanto: 0, sobre: gana }]),
    revierte: (grupo: string, que: 'regresa' | 'deshace' = 'deshace') => escribir(alReves(movimientos, grupo, que)),
    cambiar: (otro: Programa) => { p = otro; },
    pasan: (dias: number) => { ahora += dias * DIA; },
    foto: () => foto(p, movimientos, ahora),
    movimientos: () => movimientos,
  };
}
const veces = (cuantas: number, hacer: () => unknown) => Array.from({ length: cuantas }, hacer);

describe('lo que cuenta de una cuenta', () => {
  it('lo que el negocio dejó fuera no cuenta, y la rebaja se reparte parejo', () => {
    const p = { ...EN_PUNTOS, fuera: ['bebidas'] };
    const por = { brasa: 20_000, bebidas: 10_000 };
    expect(loQueCuenta(p, cuenta(30_000, { por }))).toBe(20_000);
    expect(loQueCuenta(p, cuenta(15_000, { por, rebaja: 15_000 }))).toBe(10_000);
    expect(loQueCuenta(p, cuenta(10_000, { por: { bebidas: 10_000 } }))).toBe(0);
  });

  it('para llevar y con descuento, según diga el negocio', () => {
    expect(loQueCuenta({ ...PROGRAMA, paraLlevar: false }, cuenta(9_000, { llevar: true }))).toBe(0);
    expect(loQueCuenta({ ...PROGRAMA, conDescuento: false }, cuenta(9_000, { rebaja: 1 }))).toBe(0);
    expect(loQueCuenta(PROGRAMA, cuenta(9_000, { llevar: true, rebaja: 1 }))).toBe(9_000);
  });

  it('los puntos son por cada tanto completo, y una cuenta grande no pierde centavos', () => {
    const puntos = (consumo: number) => loQueSuma(EN_PUNTOS, cuenta(consumo)).cuanto;
    expect([9_999, 10_000, 19_999, 84_350].map(puntos)).toEqual([0, 10, 10, 80]);
    const grande = 9_000_000_000_001;
    expect(loQueCuenta({ ...PROGRAMA, fuera: ['x'] }, cuenta(grande, { por: { a: grande } }))).toBe(grande);
  });

  it('dice cuánto le falta a la cuenta para sumar', () => {
    const conMinimo = { ...PROGRAMA, visitas: { ...PROGRAMA.visitas, minimo: 10_000 } };
    expect(loQueSuma(conMinimo, cuenta(9_999)).cuanto).toBe(0);
    expect(loQueFalta(conMinimo, 9_999)).toBe(1);
    expect(loQueFalta(EN_PUNTOS, 4_000)).toBe(6_000);
    expect(loQueSuma(PROGRAMA, cuenta(0)).cuanto).toBe(0);
  });
});

describe('las visitas', () => {
  it('gana a medio camino, llena la tarjeta y empieza otra', () => {
    const t = tarjeta();
    const ganados = veces(8, () => t.sumar()).map((uno) => (uno as { gano: string[] }).gano);
    expect(ganados).toEqual([[], [], [], ['cafe'], [], [], [], ['postre']]);
    expect(t.foto()).toMatchObject({ saldo: 0, visitas: 8, deEstaVuelta: [] });
    expect(t.foto().ganados.map(({ premio }) => premio.id)).toEqual(['cafe', 'postre']);
  });

  it('el mismo premio no se gana dos veces en una tarjeta', () => {
    const t = tarjeta();
    veces(3, () => t.sumar());
    const cuarta = t.sumar();
    const [canje] = [t.foto().ganados[0]];
    t.canjear(canje?.id ?? '');
    t.revierte(cuarta.id, 'regresa');
    expect(t.foto()).toMatchObject({ saldo: 3, ganados: [], deEstaVuelta: ['cafe'] });
    expect(t.sumar().gano).toEqual([]);
  });

  it('pedir menos visitas no le quita nada a quien ya llevaba más', () => {
    const t = tarjeta({ ...PROGRAMA, visitas: { cuantas: 12, minimo: 0, premios: [cafe, { ...postre, en: 12 }] } });
    veces(8, () => t.sumar());
    t.cambiar({ ...PROGRAMA, visitas: { cuantas: 6, minimo: 0, premios: [cafe, { ...postre, en: 6 }] } });
    expect(t.foto().saldo).toBe(8);
    expect(t.sumar().gano).toEqual(['postre']);
    expect(t.foto().saldo).toBe(3);
  });

  it('un premio ya ganado se queda como se ganó aunque cambien las reglas', () => {
    const t = tarjeta();
    veces(4, () => t.sumar());
    t.cambiar({ ...PROGRAMA, visitas: { cuantas: 8, minimo: 0, premios: [postre] } });
    expect(t.foto().ganados[0]?.premio).toEqual(cafe);
  });
});

describe('cancelar, devolver y deshacer', () => {
  it('cancelar la cuenta quita la visita y el premio que dio, si no se ha canjeado', () => {
    const t = tarjeta();
    veces(3, () => t.sumar());
    const cuarta = t.sumar();
    expect(t.revierte(cuarta.id, 'regresa')).toHaveLength(2);
    expect(t.foto()).toMatchObject({ saldo: 3, ganados: [], deEstaVuelta: [], visitas: 3 });
    expect(t.revierte(cuarta.id, 'regresa')).toHaveLength(0);
  });

  it('si el premio de la tarjeta llena ya se canjeó, queda debiendo la visita', () => {
    const t = tarjeta();
    veces(7, () => t.sumar());
    const octava = t.sumar();
    t.canjear(t.foto().ganados.at(-1)?.id ?? '');
    t.revierte(octava.id, 'regresa');
    expect(t.foto().saldo).toBe(-1);
  });

  it('deshacer un canje regresa el premio', () => {
    const t = tarjeta();
    veces(4, () => t.sumar());
    const [canje] = t.canjear(t.foto().ganados[0]?.id ?? '');
    expect(t.foto().ganados).toHaveLength(0);
    t.revierte(canje?.id ?? '');
    expect(t.foto().ganados).toHaveLength(1);
  });

  it('sabe si algo de lo que dio ya se canjeó', () => {
    const t = tarjeta();
    veces(3, () => t.sumar());
    const cuarta = t.sumar();
    expect(yaSeCanjeo(t.movimientos(), cuarta.id)).toBe(false);
    const [canje] = t.canjear(t.foto().ganados[0]?.id ?? '');
    expect(yaSeCanjeo(t.movimientos(), cuarta.id)).toBe(true);
    t.revierte(canje?.id ?? '');
    expect(yaSeCanjeo(t.movimientos(), cuarta.id)).toBe(false);
  });

  it('cancelar lo que ya había vencido no deja debiendo', () => {
    const t = tarjeta();
    const { id } = t.sumar();
    t.pasan(400);
    t.sumar();
    t.revierte(id, 'regresa');
    expect(t.foto()).toMatchObject({ saldo: 1, visitas: 1 });
  });
});

describe('la caducidad', () => {
  it('vence desde la última visita, y al volver empieza en cero', () => {
    const t = tarjeta();
    veces(5, () => t.sumar());
    t.pasan(364);
    expect(t.foto().saldo).toBe(5);
    t.pasan(2);
    expect(t.foto()).toMatchObject({ saldo: 0, ganados: [], visitas: 5 });
    expect(t.sumar().vencio).toBe(true);
    expect(t.foto()).toMatchObject({ saldo: 1, ganados: [], visitas: 6 });
  });

  it('un cambio de reglas avisa por lo menos 30 días antes', () => {
    const t = tarjeta({ ...PROGRAMA, caduca: null });
    t.sumar();
    t.pasan(400);
    t.cambiar({ ...PROGRAMA, caduca: 3, caducaDesde: HOY + 400 * DIA });
    expect(t.foto().saldo).toBe(1);
    t.pasan(29);
    expect(t.foto().saldo).toBe(1);
    t.pasan(1);
    expect(t.foto().saldo).toBe(0);
  });

  it('seis meses desde el 31 de agosto son el último de febrero', () => {
    expect(new Date(masMeses(Date.UTC(2026, 7, 31), 6)).toISOString().slice(0, 10)).toBe('2027-02-28');
  });
});

it('visitas y puntos no se mezclan al cambiar de una a otra', () => {
  const t = tarjeta();
  veces(3, () => t.sumar());
  t.cambiar(EN_PUNTOS);
  expect(t.foto().saldo).toBe(0);
  t.sumar(50_000);
  expect(t.foto().saldo).toBe(50);
  t.cambiar(PROGRAMA);
  expect(t.foto().saldo).toBe(3);
});
