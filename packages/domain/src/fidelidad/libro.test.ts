import { describe, expect, it } from 'vitest';

import {
  alDevolver, alReves, alSumar, alUnir, foto, loQueCuenta, loQueFalta, loQueLeQueda, loQueSuma, masMeses, yaSeCanjeo,
} from './libro.ts';
import { aQuienSeOlvida, loQueCambia } from './reglas-nuevas.ts';
import type { CuentaPagada, Movimiento, PorEscribir, Programa } from './tipos.ts';
import { avanceDe, historia } from './vista.ts';

const DIA = 86_400_000;
const HOY = Date.UTC(2026, 5, 10, 18);
const cafe = { id: 'cafe', nombre: 'Café de olla', en: 4, costo: 1_400 };
const postre = { id: 'postre', nombre: 'Postre', en: 8, costo: 3_600 };
const PROGRAMA: Programa = {
  encendido: true, como: 'visitas',
  visitas: { cuantas: 8, minimo: 0, premios: [cafe, postre] },
  puntos: { porCada: 10_000, da: 10, premios: [{ ...cafe, en: 80 }] },
  fuera: [], conDescuento: true, paraLlevar: true, caduca: 12, caducaDesde: null,
  canjea: 'piso', enCobrar: false, topes: { porDia: 1 }, guardaDias: 365, guardaDesde: null,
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
      sobre: null, cuentaId: null, consumo: null, cobrado: null, regla: null, premio: null, ...uno,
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

describe('juntar las dos tarjetas de la misma persona', () => {
  const con = (cuantas: number, programa = PROGRAMA) => {
    const una = tarjeta(programa);
    veces(cuantas, () => una.sumar());
    return una.foto();
  };
  const unir = (una: number, otra: number) => {
    const { gana, llena } = alUnir(PROGRAMA, con(una), con(otra));
    return { gana: gana.map(({ id }) => id), llena };
  };

  it('entre las dos llegan a un premio que ninguna había ganado', () => {
    expect(unir(3, 2)).toEqual({ gana: ['cafe'], llena: null });
    expect(unir(1, 2)).toEqual({ gana: [], llena: null });
  });

  it('el que ya había ganado cualquiera de las dos no sale otra vez', () => {
    expect(unir(4, 2)).toEqual({ gana: [], llena: null });
    expect(unir(2, 5)).toEqual({ gana: [], llena: null });
  });

  it('si la llenan ganan el último y lo que sobra se queda', () => {
    expect(unir(5, 3)).toEqual({ gana: ['postre'], llena: 8 });
    // Seis y siete: trece. Llenan una y van cinco en la otra.
    expect(unir(6, 7)).toEqual({ gana: ['postre'], llena: 8 });
  });

  it('sin nada en la otra, o con puntos, no pasa nada', () => {
    expect(unir(7, 0)).toEqual({ gana: [], llena: null });
    expect(alUnir(EN_PUNTOS, con(4, EN_PUNTOS), con(9, EN_PUNTOS))).toEqual({ gana: [], llena: null });
  });
});

describe('lo que queda de lo que sumó una cuenta al devolver', () => {
  const REGLA = { porCada: 10_000, da: 10 };
  const sumo = (mas: Partial<Movimiento> = {}): Movimiento => ({
    id: 'm1', cuando: HOY, dia: '2026-06-10', que: 'puntos', de: 'puntos', cuanto: 50, grupo: 'm1', sobre: null, cuentaId: 'c1',
    consumo: 50_000, cobrado: 50_000, regla: REGLA, premio: null, ...mas,
  });

  it('los puntos que daría lo que queda, igual que en la pantalla', () => {
    const queda = (centavos: number) => loQueLeQueda(sumo(), centavos);
    expect([50_000, 49_999, 40_001, 40_000, 30_001, 1, 0, -5].map(queda)).toEqual([50, 40, 40, 40, 30, 0, 0, 0]);
  });

  it('si ya se le había devuelto algo al sumarla, deshacer esa devolución le da los que le faltaban', () => {
    expect([59_999, 60_000, 100_000].map((centavos) => loQueLeQueda(sumo(), centavos))).toEqual([50, 60, 100]);
    // De 300, cuentan 200; se sumó con 200 cobrados y contaron 133.33. El centavo que se perdió ahí no le quita diez.
    const uno = sumo({ cuanto: 10, consumo: 13_333, cobrado: 20_000 });
    expect([20_000, 29_000, 30_000].map((centavos) => loQueLeQueda(uno, centavos))).toEqual([10, 10, 20]);
    // Los de antes no dicen con cuánto cobrado se sumaron.
    expect(loQueLeQueda(sumo({ cobrado: null }), 60_000)).toBe(50);
    const visita = sumo({ que: 'visita', de: 'visitas', cuanto: 1, regla: { minimo: 20_000 } });
    expect(loQueLeQueda(visita, 100_000)).toBe(1);
  });

  it('lo que el negocio dejó fuera también se reparte parejo', () => {
    // De 100, contaron 50: de los 60 que quedan cuentan 30.
    const uno = sumo({ cobrado: 100_000 });
    expect([60_000, 59_999, 80_000].map((centavos) => loQueLeQueda(uno, centavos))).toEqual([30, 20, 40]);
    expect(loQueLeQueda(sumo({ consumo: 0, cobrado: 0 }), 1)).toBe(50);
  });

  it('la visita se queda mientras lo que quede llegue al mínimo; sin mínimo, mientras quede algo', () => {
    const visita = sumo({ que: 'visita', de: 'visitas', cuanto: 1, regla: { minimo: 20_000 } });
    expect([50_000, 20_000, 19_999, 0].map((centavos) => loQueLeQueda(visita, centavos))).toEqual([1, 1, 0, 0]);
    expect([1, 0].map((centavos) => loQueLeQueda({ ...visita, regla: { minimo: 0 } }, centavos))).toEqual([1, 0]);
  });

  it('dice qué escribir: nada si ya está al día, y nada de lo que quitó el personal o ya venció', () => {
    const parte = sumo({ id: 'm2', grupo: 'm2', que: 'parte', cuanto: -10, sobre: 'm1', consumo: null, cobrado: null, regla: null });
    const de = (movimientos: readonly Movimiento[], queda: number, deshace: number | null = null) =>
      alDevolver(EN_PUNTOS, movimientos, 'c1', { queda, deshace, ahora: HOY });
    expect(de([sumo()], 40_000)).toEqual({ que: 'parte', sobre: sumo(), cuanto: -10 });
    expect(de([sumo(), parte], 40_000)).toBeNull();
    expect(de([sumo(), parte], 50_000)).toEqual({ que: 'parte', sobre: sumo(), cuanto: 10 });
    expect(de([sumo(), parte], 0)).toEqual({ que: 'regresa', sobre: sumo(), cuanto: -40 });
    // Queda algo cobrado, pero ya no alcanza para nada: se quita entero, con lo que hubiera ganado.
    expect(de([sumo(), parte], 9_999)).toEqual({ que: 'regresa', sobre: sumo(), cuanto: -40 });
    const [contrario] = alReves([sumo(), parte], 'm1', 'regresa');
    // Con una parte ya perdida, se quita sólo lo que le quedaba.
    expect(contrario).toMatchObject({ que: 'regresa', cuanto: -40, sobre: 'm1' });
    const anulado = (que: 'regresa' | 'deshace') => [sumo(), sumo({ id: 'm3', grupo: 'm3', que, cuanto: -50, sobre: 'm1' })];
    expect(de(anulado('regresa'), 40_000, HOY)).toEqual({ que: 'vuelve', sobre: sumo(), cuanto: -10 });
    expect(de(anulado('regresa'), 0, HOY)).toBeNull();
    expect(de(anulado('regresa'), 9_999, HOY)).toBeNull();
    expect(de(anulado('deshace'), 40_000, HOY)).toBeNull();
    // La que se deshace no es la que lo quitó: se había cancelado y se cobró otra vez.
    expect(de(anulado('regresa'), 40_000, HOY + 1)).toBeNull();
    expect(de(anulado('regresa'), 40_000)).toBeNull();
    const vencio = sumo({ id: 'm4', grupo: 'm4', que: 'caduca', cuanto: -50, cuentaId: null });
    expect(de([sumo(), vencio], 40_000)).toBeNull();
    expect(de([], 0)).toBeNull();
    expect(alDevolver(EN_PUNTOS, [sumo()], 'otra', { queda: 0, deshace: null, ahora: HOY })).toBeNull();
  });

  it('lo que ya venció no revive al deshacer la devolución, aunque nadie lo haya escrito', () => {
    const quitada = [sumo(), sumo({ id: 'm3', grupo: 'm3', que: 'regresa', cuanto: -50, sobre: 'm1' })];
    const alDeshacer = (dias: number, movimientos: readonly Movimiento[], p = EN_PUNTOS) =>
      alDevolver(p, movimientos, 'c1', { queda: 50_000, deshace: HOY, ahora: HOY + dias * DIA });
    expect(alDeshacer(364, quitada)).toMatchObject({ que: 'vuelve', cuanto: 0 });
    expect(alDeshacer(366, quitada)).toBeNull();
    expect(alDeshacer(366, quitada, { ...EN_PUNTOS, caduca: null })).toMatchObject({ que: 'vuelve' });
    // Volvió antes de que vencieran: los de esa cuenta también seguían valiendo.
    const volvio = sumo({ id: 'm4', grupo: 'm4', cuentaId: 'c2', cuando: HOY + 200 * DIA });
    expect(alDeshacer(366, [...quitada, volvio])).toMatchObject({ que: 'vuelve' });
  });

  it('lo que se vuelve a sumar lleva su fecha de antes: no alarga cuándo vence', () => {
    const otra = sumo({ id: 'm2', grupo: 'm2', cuentaId: 'c2', cuando: HOY + 200 * DIA });
    const quitada = sumo({ id: 'm3', grupo: 'm3', que: 'regresa', cuanto: -50, sobre: 'm1', cuando: HOY + 210 * DIA });
    const vuelve = sumo({ id: 'm4', grupo: 'm4' });
    const { ultima, saldo } = foto(EN_PUNTOS, [sumo(), otra, quitada, vuelve], HOY + 220 * DIA);
    expect({ ultima, saldo }).toEqual({ ultima: HOY + 200 * DIA, saldo: 100 });
    // Y en su historia sale en su día.
    expect(historia([sumo(), otra, quitada, vuelve], 9).map(({ id }) => id)).toEqual(['m3', 'm2', 'm4', 'm1']);
  });

  it('el cliente ve los puntos que se le fueron; si alguien deshizo la suma, ni eso', () => {
    const parte = sumo({ id: 'm2', grupo: 'm2', que: 'parte', cuanto: -10, sobre: 'm1' });
    expect(historia([sumo(), parte], 9).map(({ que, cuanto }) => [que, cuanto])).toEqual([['regreso', -10], ['sumo', 50]]);
    const deshizo = sumo({ id: 'm3', grupo: 'm3', que: 'deshace', cuanto: -40, sobre: 'm1' });
    expect(historia([sumo(), parte, deshizo], 9)).toEqual([]);
  });

  it('un premio que no usó, porque se canceló esa cuenta, tampoco le pasó', () => {
    const canje = sumo({ id: 'c1', grupo: 'c1', que: 'canje', cuanto: -100 });
    expect(historia([sumo(), canje], 9).map(({ que }) => que)).toEqual(['canjeo', 'sumo']);
    const vuelve = sumo({ id: 'c2', grupo: 'c2', que: 'regresa', cuanto: 100, sobre: 'c1' });
    expect(historia([sumo(), canje, vuelve], 9).map(({ que }) => que)).toEqual(['sumo']);
  });
});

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
    const entregados = () => avanceDe(PROGRAMA, t.foto()).entregados;
    expect(entregados()).toEqual([]);
    t.canjear(canje?.id ?? '');
    expect(entregados()).toEqual(['cafe']);
    t.revierte(cuarta.id, 'regresa');
    expect(t.foto()).toMatchObject({ saldo: 3, ganados: [], deEstaVuelta: ['cafe'] });
    expect(t.sumar().gano).toEqual([]);
  });

  it('pedir menos visitas: a quien ya las llevaba, un premio en la siguiente, y con ésa empieza otra', () => {
    const t = tarjeta({ ...PROGRAMA, visitas: { cuantas: 12, minimo: 0, premios: [cafe, { ...postre, en: 12 }] } });
    veces(8, () => t.sumar());
    t.cambiar({ ...PROGRAMA, visitas: { cuantas: 6, minimo: 0, premios: [cafe, { ...postre, en: 6 }] } });
    expect(t.foto().saldo).toBe(8);
    expect(avanceDe({ ...PROGRAMA, visitas: { cuantas: 6, minimo: 0, premios: [cafe, { ...postre, en: 6 }] } }, t.foto()).sigue)
      .toMatchObject({ premio: { id: 'postre' }, falta: 1 });
    expect(t.sumar().gano).toEqual(['postre']);
    expect(t.foto().saldo).toBe(1);
    expect(veces(4, () => t.sumar()).map((uno) => (uno as { gano: string[] }).gano)).toEqual([[], [], ['cafe'], []]);
    expect(t.sumar().gano).toEqual(['postre']);
    expect(t.foto().saldo).toBe(0);
  });

  it('cancelar la visita que llenó la tarjeta no borra las que ya iban en la siguiente', () => {
    const t = tarjeta();
    const todas = veces(11, () => t.sumar()) as { id: string }[];
    expect(t.foto().saldo).toBe(3);
    t.revierte(todas[7]?.id ?? '', 'regresa');
    // Quedan diez: con una más se llena, y pasan las tres que sobran.
    const otra = t.sumar();
    expect(otra.gano).toEqual(['postre']);
    expect(t.foto().saldo).toBe(3);
    // También si se cancela otra vez la que la llenó.
    t.revierte(otra.id, 'regresa');
    expect(t.sumar().gano).toEqual(['postre']);
    expect(t.foto().saldo).toBe(3);
    // Y si después ya se había llenado otra.
    const w = tarjeta();
    const veinte = veces(20, () => w.sumar()) as { id: string }[];
    w.revierte(veinte[7]?.id ?? '', 'regresa');
    expect(w.sumar().gano).toEqual(['postre']);
    expect(w.foto().saldo).toBe(4);
    // Ya en la otra tarjeta, un cambio de reglas vuelve a ser sólo eso.
    w.cambiar({ ...PROGRAMA, visitas: { cuantas: 3, minimo: 0, premios: [{ ...postre, en: 3 }] } });
    w.sumar();
    expect(w.foto().saldo).toBe(1);
    // Lo que pasa nunca llena otra tarjeta solo.
    const u = tarjeta();
    const varias = veces(15, () => u.sumar()) as { id: string }[];
    u.revierte(varias[7]?.id ?? '', 'regresa');
    u.cambiar({ ...PROGRAMA, visitas: { cuantas: 4, minimo: 0, premios: [{ ...postre, en: 4 }] } });
    u.sumar();
    expect(u.foto().saldo).toBe(3);
  });

  it('de veinte a tres, con diecinueve: un premio, no uno por visita', () => {
    const t = tarjeta({ ...PROGRAMA, visitas: { cuantas: 20, minimo: 0, premios: [{ ...postre, en: 20 }] } });
    veces(18, () => t.sumar());
    // Cancelar una cualquiera no lo cambia.
    t.revierte(t.sumar().id, 'regresa');
    t.sumar();
    t.cambiar({ ...PROGRAMA, visitas: { cuantas: 3, minimo: 0, premios: [{ ...postre, en: 3 }] } });
    const ganados = veces(6, () => t.sumar()).map((uno) => (uno as { gano: string[] }).gano.length);
    expect(ganados).toEqual([1, 0, 1, 0, 0, 1]);
  });

  it('lo que sobra al llenarla de varias a la vez pasa a la siguiente', () => {
    const t = tarjeta();
    veces(7, () => t.sumar());
    expect(t.sumar(0, { que: 'mano', cuanto: 3 }).gano).toEqual(['postre']);
    expect(t.foto().saldo).toBe(2);
  });

  it('un premio ya ganado se queda como se ganó aunque cambien las reglas', () => {
    const t = tarjeta();
    veces(4, () => t.sumar());
    t.cambiar({ ...PROGRAMA, visitas: { cuantas: 8, minimo: 0, premios: [postre] } });
    expect(t.foto().ganados[0]?.premio).toEqual(cafe);
  });
});

describe('a quién le cambia lo juntado una regla nueva', () => {
  const con = (cuantas: number): Programa => ({ ...PROGRAMA, visitas: { ...PROGRAMA.visitas, cuantas } });
  const hoy = { ultima: HOY };
  const lleva = (...saldos: number[]) => saldos.map((saldo) => ({ saldo, ...hoy }));

  it('menos visitas: ganan los que ya las llevan; más: a todos les queda más lejos', () => {
    expect(loQueCambia(con(8), con(4), lleva(1, 3, 4, 7), HOY)).toEqual({ ganan: 2, seAlejan: 0 });
    expect(loQueCambia(con(8), con(20), lleva(1, 7), HOY)).toEqual({ ganan: 0, seAlejan: 2 });
    expect(loQueCambia(con(8), con(8), lleva(1, 7), HOY)).toEqual({ ganan: 0, seAlejan: 0 });
  });

  it('un premio de en medio que se salta o se aleja también cuenta; el que ya se ganó, no', () => {
    const cada = (cafeEn: number, cuantas: number): Programa => ({
      ...PROGRAMA, visitas: { cuantas, minimo: 0, premios: [{ ...cafe, en: cafeEn }, { ...postre, en: cuantas }] },
    });
    expect(loQueCambia(cada(4, 8), cada(2, 4), lleva(1, 3), HOY)).toEqual({ ganan: 0, seAlejan: 1 });
    expect(loQueCambia(cada(4, 8), cada(7, 8), lleva(1, 3, 4, 6), HOY)).toEqual({ ganan: 0, seAlejan: 2 });
    expect(loQueCambia(cada(4, 8), cada(3, 8), lleva(1, 2), HOY)).toEqual({ ganan: 0, seAlejan: 0 });
    const sinCafe = { ...PROGRAMA, visitas: { cuantas: 8, minimo: 0, premios: [postre] } };
    expect(loQueCambia(cada(4, 8), sinCafe, lleva(3, 5), HOY)).toEqual({ ganan: 0, seAlejan: 1 });
    // El que era de en medio ahora llena la tarjeta: queda donde estaba.
    const soloCafe = { ...PROGRAMA, visitas: { cuantas: 4, minimo: 0, premios: [cafe] } };
    expect(loQueCambia(cada(4, 8), soloCafe, lleva(3, 5), HOY)).toEqual({ ganan: 1, seAlejan: 0 });
  });

  it('de visitas a puntos se aparta lo de todos; con puntos, el número de visitas no mueve nada', () => {
    expect(loQueCambia(con(8), EN_PUNTOS, lleva(1, 7), HOY)).toEqual({ ganan: 0, seAlejan: 2 });
    expect(loQueCambia({ ...con(8), como: 'puntos' }, { ...con(20), como: 'puntos' }, lleva(40), HOY)).toEqual({ ganan: 0, seAlejan: 0 });
  });

  it('lo que ya venció no cuenta', () => {
    expect(loQueCambia(con(8), con(4), [{ saldo: 7, ultima: HOY - 400 * DIA }], HOY)).toEqual({ ganan: 0, seAlejan: 0 });
  });
});

describe('a quién se olvida', () => {
  const p = { guardaDias: 180, guardaDesde: null, caduca: 6, caducaDesde: null } as const;

  it('a quien no viene en esos días; con algo juntado, hasta que venza', () => {
    expect(aQuienSeOlvida(p, HOY)).toEqual({ sinVenir: HOY - 180 * DIA, vencido: masMeses(HOY, -6) });
    expect(aQuienSeOlvida({ ...p, caduca: null }, HOY)).toEqual({ sinVenir: HOY - 180 * DIA, vencido: null });
  });

  it('un cambio de reglas avisa 30 días antes', () => {
    expect(aQuienSeOlvida({ ...p, guardaDesde: HOY - 29 * DIA }, HOY)).toBeNull();
    expect(aQuienSeOlvida({ ...p, guardaDesde: HOY - 30 * DIA }, HOY)).not.toBeNull();
    expect(aQuienSeOlvida({ ...p, caducaDesde: HOY - 29 * DIA }, HOY)).toMatchObject({ vencido: null });
  });

  it('nunca da por vencido algo que todavía vale', () => {
    for (let dia = 0; dia < 800; dia += 1) {
      const ahora = HOY + dia * DIA;
      const vencido = aQuienSeOlvida(p, ahora)?.vencido ?? 0;
      expect(masMeses(vencido, 6)).toBeLessThanOrEqual(ahora);
      expect(ahora - masMeses(vencido, 6)).toBeLessThan(4 * DIA);
    }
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
