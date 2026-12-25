import type { AjustesDeReservas, PlanoDeReservas } from '@morphiqpos/contracts';
import { describe, expect, it } from 'vitest';

import {
  cancelaGratisHasta,
  cuentaDe,
  cuentaHoy,
  diasDe,
  entreDias,
  esDia,
  estadoDe,
  estaViva,
  horasDe,
  horasDelDia,
  instanteDe,
  lugaresDe,
  lugaresQueQuedan,
  minutoDeLaNoche,
  paredDe,
  pideDinero,
  plazo,
  porqueNoEsHora,
  quePide,
  quePuede,
  RESERVAS_DE_FABRICA,
  sinCobrar,
  sitioPara,
  sumaDias,
  type Consulta,
  type Ocupa,
  type ReservaEnCurso,
} from './index.ts';

const ZONA = 'America/Mexico_City';
/** Sábado 26-12-2026, 12:00 en México. */
const HOY = { dia: '2026-12-26', min: 720 };
const mesa = (id: string, sillas: number, zona = 'salon', forma = 'cuadrada') => ({ id, nombre: id, zona, forma, sillas });
const PLANO: PlanoDeReservas = {
  zonas: [
    { id: 'salon', nombre: 'Salón', pisoId: null },
    { id: 'terraza', nombre: 'Terraza', pisoId: null },
    { id: 'barra', nombre: 'Barra', pisoId: null },
  ],
  mesas: [mesa('1', 2), mesa('2', 4), mesa('3', 8), mesa('4', 4, 'terraza'), mesa('B1', 1, 'barra', 'banco')],
};
const con = (cambios: Partial<AjustesDeReservas> = {}): AjustesDeReservas => ({ ...RESERVAS_DE_FABRICA, ...cambios });
const consulta = (cambios: Partial<AjustesDeReservas> = {}, mas: Partial<Consulta> = {}): Consulta => ({
  ajustes: con(cambios), plano: PLANO, ocupa: [], ahora: HOY, zona: ZONA, personas: 2, ...mas,
});
const ocupa = (mesaId: string | null, desde: number, hasta: number, mas: Partial<Ocupa> = {}): Ocupa => ({
  mesaId, dia: HOY.dia, desde, hasta, personas: 2, enLinea: true, ...mas,
});
const A_LAS = { ocho: 1_200, ochoYMedia: 1_230, nueve: 1_260 };
const anticipo = (centavos: number) =>
  ({ revisa: false, cobro: 'anticipo', monto: { por: 'reserva', centavos } }) as const;

describe('el día y la hora del negocio', () => {
  it('la madrugada sigue siendo de anoche', () => {
    expect(paredDe(new Date('2026-12-27T07:30:00Z'), { zona: ZONA })).toEqual({ dia: '2026-12-26', min: 1_530 });
    expect(instanteDe({ dia: '2026-12-26', min: 1_530 }, ZONA).toISOString()).toBe('2026-12-27T07:30:00.000Z');
    expect([minutoDeLaNoche('00:30'), minutoDeLaNoche('20:00'), minutoDeLaNoche('05:00')]).toEqual([1_470, 1_200, 300]);
  });
  it('con horario de verano, la hora que no existe cae en la que sigue', () => {
    const tijuana = 'America/Tijuana';
    expect(instanteDe({ dia: '2026-03-08', min: 150 }, tijuana).toISOString()).toBe('2026-03-08T10:30:00.000Z');
    expect(instanteDe({ dia: '2026-03-08', min: 1_200 }, tijuana).toISOString()).toBe('2026-03-09T03:00:00.000Z');
  });
  it('los días de verdad, y contar entre ellos', () => {
    expect(['2026-02-28', '2028-02-29', '2026-02-30', '2026-2-3', '1999-01-01'].map(esDia)).toEqual([true, true, false, false, false]);
    expect([sumaDias('2026-12-31', 1), entreDias('2026-12-26', '2027-01-02')]).toEqual(['2027-01-01', 7]);
  });
});

describe('qué se pide', () => {
  const pedida = { dia: HOY.dia, min: A_LAS.ocho, personas: 6 };
  it('de fábrica, nada; sin con quién cobrar, a quien faltó lo contesta el restaurante', () => {
    expect(quePide(con(), pedida, 0)).toEqual({ revisa: false, cobro: 'nada', total: 0, porque: 'siempre' });
    expect([pideDinero(con()), pideDinero(con({ siempre: anticipo(1) }))]).toEqual([false, true]);
    expect(sinCobrar(quePide(con(), pedida, 1))).toEqual({ revisa: true, cobro: 'nada', total: 0, porque: 'falto' });
    expect(sinCobrar(quePide(con(), pedida, 0)).revisa).toBe(false);
  });
  it('si le tocan varias reglas se suman, y de los montos queda el mayor', () => {
    const reglas: AjustesDeReservas['reglas'] = [
      { id: 'a', cuando: { tipo: 'personas', desde: 6 }, trato: anticipo(20_000) },
      { id: 'b', cuando: { tipo: 'dias', dias: [6] }, trato: { revisa: false, cobro: 'anticipo', monto: { por: 'persona', centavos: 5_000 } } },
      { id: 'c', cuando: { tipo: 'hora', desde: A_LAS.ocho }, trato: { revisa: true, cobro: 'nada' } },
      { id: 'd', cuando: { tipo: 'fecha', dia: '2027-02-14' }, trato: anticipo(90_000) },
    ];
    expect(quePide(con({ reglas }), pedida, 0)).toEqual({ revisa: true, cobro: 'anticipo', total: 30_000, porque: 'regla' });
    expect(quePide(con({ reglas }), { ...pedida, personas: 2, min: 900 }, 0)).toMatchObject({ revisa: false, total: 10_000 });
  });
  it('del mismo monto, el anticipo le gana a la garantía; y hay un máximo', () => {
    const garantia = { revisa: false, cobro: 'garantia', monto: { por: 'reserva', centavos: 20_000 } } as const;
    const reglas: AjustesDeReservas['reglas'] = [{ id: 'a', cuando: { tipo: 'personas', desde: 1 }, trato: anticipo(20_000) }];
    expect(quePide(con({ siempre: garantia, reglas }), pedida, 0)).toMatchObject({ cobro: 'anticipo', total: 20_000 });
    const caro = { revisa: false, cobro: 'anticipo', monto: { por: 'persona', centavos: 900_000 } } as const;
    expect(quePide(con({ siempre: caro }), pedida, 0).total).toBe(1_000_000);
  });
  it('a quien ya faltó se le pide lo que diga el negocio', () => {
    expect(quePide(con(), pedida, 1)).toEqual({ revisa: false, cobro: 'anticipo', total: 60_000, porque: 'falto' });
    const siFalto = { ...RESERVAS_DE_FABRICA.siFalto, desde: 2, pide: 'reviso' } as const;
    expect([1, 2].map((faltas) => quePide(con({ siFalto }), pedida, faltas).revisa)).toEqual([false, true]);
  });
});

describe('a qué horas', () => {
  it('cada tramo da sus horas hasta que queda una de servicio', () => {
    const semana = Array.from({ length: 7 }, () => [{ desde: 790, hasta: 960 }, { desde: 1_380, hasta: 1_530 }]);
    expect(horasDelDia(con({ semana }), HOY.dia)).toEqual([810, 840, 870, 900, 1_380, 1_410, 1_440, 1_470]);
    expect(horasDelDia(con({ cerrados: [HOY.dia] }), HOY.dia)).toEqual([]);
  });
  it('por qué no: lejos, cerrado, pasada o muy pegada', () => {
    const no = (dia: string, min: number) => porqueNoEsHora(con(), { ahora: { ...HOY, min: 790 }, zona: ZONA }, { dia, min });
    expect(no('2027-01-26', 1_200)).toBe('muy-lejos');
    expect(no(HOY.dia, 1_210)).toBe('dia-cerrado');
    expect([780, 840].map((min) => no(HOY.dia, min))).toEqual(['muy-pronto', 'muy-pronto']);
    expect(no(HOY.dia, 870)).toBeNull();
    expect(no('2027-01-25', 1_200)).toBeNull();
  });
});

describe('qué mesas', () => {
  const alas8 = { dia: HOY.dia, min: A_LAS.ocho };
  it('da la más justa, sin mandar a dos a la de ocho ni a la barra', () => {
    expect(sitioPara(consulta(), alas8, null)).toMatchObject({ mesa: { id: '1' }, laEligio: false });
    expect(sitioPara(consulta({}, { ocupa: [ocupa('1', 1_200, 1_290)] }), alas8, null)).toMatchObject({ mesa: { sillas: 4 } });
    const sinLugar = ['1', '2', '4'].map((id) => ocupa(id, 1_200, 1_290));
    expect(sitioPara(consulta({}, { ocupa: sinLugar }), alas8, null)).toMatchObject({ porque: 'lleno' });
  });
  it('lo que se encima estorba; lo que acaba justo cuando llegan, no', () => {
    const quien = (desde: number, hasta: number) =>
      lugaresDe({ ...consulta({ elige: 'mapa' }, { ocupa: [ocupa('1', desde, hasta)] }), ...alas8 }).mesas.find(({ id }) => id === '1');
    expect([quien(1_110, 1_200), quien(1_290, 1_380)].map((una) => una?.libre)).toEqual([true, true]);
    expect([quien(1_110, 1_215), quien(1_275, 1_380)].map((una) => una?.libre)).toEqual([false, false]);
  });
  it('lo que se alarga hasta el día siguiente sigue ocupando: su mesa y sus lugares', () => {
    const [ayer, manana] = [{ dia: '2026-12-25' }, { dia: '2026-12-27' }];
    // De 5:00 a 6:30 de la mañana; y de 6:00 a 7:30 de mañana.
    const [antes, despues] = [ocupa('1', 1_740, 1_830, ayer), ocupa('1', 360, 450, manana)];
    const libre = (min: number, dia = HOY.dia) =>
      lugaresDe({ ...consulta({ elige: 'mapa' }, { ocupa: [antes, despues] }), dia, min }).mesas.find(({ id }) => id === '1')?.libre;
    expect([libre(360), libre(375), libre(390)]).toEqual([false, false, true]);
    expect([libre(1_710), libre(1_725), libre(1_740)]).toEqual([true, false, false]);
    expect(libre(360, '2026-12-28')).toBe(true);
    const quedan = (min: number) => lugaresQueQuedan({ ...consulta({ enLinea: 6 }, { ocupa: [antes, despues] }), dia: HOY.dia, min });
    expect([quedan(360), quedan(390), quedan(1_740)]).toEqual([4, 6, 4]);
  });
  it('lo que no se da en línea no se enseña ni se puede pedir', () => {
    const cambios = { elige: 'mapa', mesasFuera: ['2'], zonasFuera: ['terraza'] } as const;
    const lugares = lugaresDe({ ...consulta(cambios), ...alas8 });
    expect(lugares.mesas.map(({ id }) => id)).toEqual(['1', '3', 'B1']);
    for (const mesaId of ['2', '4', 'otra']) {
      expect(sitioPara(consulta(cambios), alas8, { mesa: mesaId })).toEqual({ porque: 'datos' });
    }
    expect(sitioPara(consulta(cambios), alas8, null)).toEqual({ porque: 'datos' });
    expect(sitioPara(consulta(cambios), alas8, { mesa: '3' })).toEqual({ porque: 'no-cabe' });
  });
  it('los lugares en línea se cuentan en lo más lleno, con los que aún no tienen mesa', () => {
    const otros = [ocupa(null, 1_110, 1_230, { personas: 4 }), ocupa('4', 1_230, 1_320, { personas: 3 }), ocupa('3', 1_200, 1_290, { personas: 8, enLinea: false })];
    expect(lugaresQueQuedan({ ...consulta({ enLinea: 6 }, { ocupa: otros }), ...alas8 })).toBe(2);
    expect(sitioPara(consulta({ enLinea: 5 }, { ocupa: otros }), alas8, null)).toMatchObject({ porque: 'lleno' });
  });
  it('si ya se la ganaron, propone otra mesa a esa hora, la de junto y otro día', () => {
    const tomada = consulta({ elige: 'mapa' }, { ocupa: [ocupa('1', 1_200, 1_290)] });
    const salio = sitioPara(tomada, alas8, { mesa: '1' });
    expect(salio).toMatchObject({ porque: 'ganada', parecidas: [{ min: 1_200, lugar: { mesa: '2' }, nombre: 'Mesa 2, Salón' }, {}, {}] });
  });
  it('los días y las horas dicen si hay, si quedan pocas y si está lleno', () => {
    const lleno = [ocupa(null, 0, 2_880, { personas: 38 })];
    const dias = diasDe(consulta({ cerrados: ['2026-12-27'] }, { ocupa: lleno }));
    expect(dias.slice(0, 3).map(({ hay }) => hay)).toEqual(['lleno', 'cerrado', 'si']);
    expect(dias).toHaveLength(31);
    const horas = horasDe(consulta({}, { ocupa: [ocupa('1', 1_200, 1_290)] }), HOY.dia, 0);
    expect(horas.find(({ min }) => min === A_LAS.ocho)?.hay).toBe('pocas');
    expect(horas.find(({ min }) => min === 900)?.hay).toBe('si');
  });
});

describe('la vida de una reserva', () => {
  const ahora = new Date('2026-12-26T18:00:00Z');
  const pide = { revisa: false, cobro: 'anticipo', total: 20_000, porque: 'siempre' } as const;
  const reserva: ReservaEnCurso = {
    dia: HOY.dia, min: A_LAS.ocho, estado: 'confirmada', vence: null, pide, cancela: { cobra: false, horas: 4 }, cambios: 0,
  };
  const pago = (estado: Parameters<typeof cuentaDe>[1][number]['estado'], centavos = 20_000, falta: 'devolver' | 'cobrar' | null = null) => ({ estado, centavos, falta });
  const puede = (cambios: Partial<ReservaEnCurso>, pagado = 0, mas = {}) =>
    quePuede({ ...reserva, ...cambios }, { neto: pagado, garantizada: false }, { zona: ZONA, ahora, bloqueado: false, siempreSeRevisa: false, ...mas });

  it('se vence sola, justo a su hora', () => {
    const una = { estado: 'por-pagar', vence: ahora } as const;
    expect([estadoDe(una, new Date(ahora.getTime() - 1)), estadoDe(una, ahora)]).toEqual(['por-pagar', 'vencida']);
    expect([estaViva(una, ahora), estaViva({ estado: 'cancelada', vence: null }, ahora)]).toEqual([false, false]);
  });
  it('el plazo nunca llega pegado a la hora, ni es de menos de diez minutos', () => {
    const cuatro = 4 * 3_600_000;
    expect(plazo(reserva, ZONA, ahora, cuatro).toISOString()).toBe('2026-12-26T22:00:00.000Z');
    expect(plazo({ ...reserva, min: 900 }, ZONA, ahora, cuatro).toISOString()).toBe('2026-12-26T20:00:00.000Z');
    expect(plazo({ ...reserva, min: 780 }, ZONA, ahora, cuatro).toISOString()).toBe('2026-12-26T18:10:00.000Z');
  });
  it('cancelar es gratis siempre, salvo que el negocio haya dicho otra cosa ese día', () => {
    expect(cancelaGratisHasta(reserva, ZONA)).toBeNull();
    expect(cancelaGratisHasta({ ...reserva, cancela: { cobra: true, horas: 4 } }, ZONA)?.toISOString()).toBe('2026-12-26T22:00:00.000Z');
  });
  it('qué puede hacer quien reservó', () => {
    expect(puede({})).toEqual({ cambiar: true, cancelar: true, pagar: false });
    expect(puede({ estado: 'por-pagar' })).toEqual({ cambiar: false, cancelar: true, pagar: true });
    expect(puede({ cambios: 4 }).cambiar).toBe(false);
    expect(puede({}, 0, { bloqueado: true })).toEqual({ cambiar: false, cancelar: true, pagar: false });
    expect(puede({ cancela: { cobra: true, horas: 12 } }, 20_000).cambiar).toBe(false);
    expect(puede({ min: 700 })).toEqual({ cambiar: false, cancelar: false, pagar: false });
    // Con su dinero dentro no vuelve a esperar respuesta: ese cambio se arregla hablando.
    expect(puede({}, 20_000, { siempreSeRevisa: true })).toEqual({ cambiar: false, cancelar: true, pagar: false });
    expect([puede({}, 0, { siempreSeRevisa: true }).cambiar, puede({}, 20_000).cambiar]).toEqual([true, true]);
  });
  it('su dinero sale de sus pagos: dos entradas y una de regreso son lo que quedó', () => {
    expect(cuentaDe(pide, [pago('pagado'), pago('devuelto')])).toEqual({
      pagado: 40_000, devuelto: 20_000, neto: 20_000, garantizada: false, cubierta: true, dinero: 'bien',
    });
    expect(cuentaDe(pide, [pago('pagado', 19_999)]).cubierta).toBe(false);
    expect(cuentaDe(pide, [pago('por-devolver')])).toMatchObject({ neto: 0, cubierta: false, dinero: 'en-camino' });
    expect(cuentaDe(pide, [pago('atorado', 20_000, 'devolver')])).toMatchObject({ pagado: 20_000, devuelto: 0, dinero: 'por-revisar' });
    expect(cuentaDe(pide, [pago('raro', 5)])).toMatchObject({ pagado: 0, cubierta: false, dinero: 'por-revisar' });
    expect(cuentaDe({ ...pide, cobro: 'garantia' }, [pago('guardada')])).toMatchObject({ pagado: 0, garantizada: true, cubierta: true });
  });
  it('lo que se quedó en una que nadie contestó lo tiene que ver una persona', () => {
    const hoy = (estado: ReservaEnCurso['estado'], vence: Date | null, ...pagos: readonly ReturnType<typeof pago>[]) =>
      cuentaHoy({ estado, vence, pide, pagos }, ahora);
    const despues = new Date(ahora.getTime() + 1);
    expect(hoy('por-contestar', ahora, pago('pagado'))).toMatchObject({ dinero: 'por-revisar', revisa: { que: 'nadie-contesto', monto: 20_000 } });
    expect(hoy('por-contestar', despues, pago('pagado'))).toMatchObject({ dinero: 'bien', revisa: null });
    expect(hoy('por-pagar', ahora, pago('devuelto'))).toMatchObject({ dinero: 'bien', revisa: null });
    expect(hoy('confirmada', null, pago('raro', 5), pago('pagado'))).toMatchObject({ revisa: { que: 'otro-monto', monto: 5 } });
    expect(hoy('cancelada', null, pago('atorado', 20_000, 'devolver'), pago('raro', 5))).toMatchObject({
      dinero: 'por-revisar', revisa: { que: 'no-salio', monto: 20_000 },
    });
  });
});
