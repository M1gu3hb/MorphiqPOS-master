import type { repoCarta, repoExpo } from '@morphiqpos/data';
import { sumaDias } from '@morphiqpos/domain/reservas';
import { describe, expect, it, vi } from 'vitest';

import { CARTA_DE_DEMOSTRACION } from '../carta-de-demostracion.ts';
import { RESTAURANTE_DE_DEMOSTRACION } from '../restaurante.ts';
import { azarDe } from '../viva/azar.ts';
import { loQueSeCancela } from '../viva/cocinar.ts';
import { ABRE_LA_CAJA, cobradaEn, type CuentaDelDia, type LoQueHay } from '../viva/dia.ts';
import { calendarioPara } from './calendario.ts';
import { loDeAyer, loQueSuma, planearLaExpo, planearLaVispera, SE_ADELANTA, semillaDe } from './los-dos-dias.ts';
import { CADA_MS } from './todo-el-dia.ts';

/** El día de la expo junto a su víspera, con la carta y las mesas de la demostración, sin la base. */

const grupoDe = (nombre: string): repoCarta.GrupoDeOpciones => {
  const suyo = CARTA_DE_DEMOSTRACION.grupos.find((uno) => uno.nombre === nombre);
  if (suyo === undefined) throw new Error(`Falta el grupo ${nombre}.`);
  return {
    id: nombre,
    nombre,
    tipo: suyo.tipo,
    obligatorio: false,
    minimo: null,
    maximo: null,
    opciones: suyo.opciones.map((una) => ({ id: `${nombre} ${una.nombre}`, nombre: una.nombre, precioCentavos: una.precioCentavos ?? 0 })),
  };
};
const PLATILLOS: readonly repoCarta.PlatilloDeCarta[] = CARTA_DE_DEMOSTRACION.categorias.flatMap(({ area, platillos }) =>
  platillos.map(({ nombre, precioCentavos, grupos = [] }) => ({
    id: nombre,
    nombre,
    precioCentavos: BigInt(precioCentavos),
    peso: null,
    medidas: [],
    costoCentavos: 0n,
    area,
    agotado: false,
    grupos: grupos.map(grupoDe),
  })),
);
const CARTA = { orden: PLATILLOS, llevar: PLATILLOS };
const MESAS: readonly repoExpo.MesaDelSalon[] = RESTAURANTE_DE_DEMOSTRACION.zonas.flatMap(({ nombre, mesas }) =>
  mesas.map(({ numero, capacidad }) => ({ id: String(numero), numero, capacidad, zona: nombre, deFijoId: null })),
);
const PUEDE = { formasDePago: ['efectivo', 'tarjeta', 'transferencia'], propina: true, descuentos: true } as const;
const MINUTO = 60_000;
const UN_DIA = 1_440 * MINUTO;

/** Tres semanas de fechas: la expo puede caer en cualquier día de la semana. */
const FECHAS = Array.from({ length: 21 }, (_, i) => sumaDias('2027-01-02', i));

/** Mirar cada segundo de dos días tarda más con la máquina ocupada: eso no es una falla. */
vi.setConfig({ testTimeout: 60_000 });

/** Armar una víspera tarda: cada una, una vez. */
const visperas = new Map<string, readonly CuentaDelDia[]>();

/** `deHoy`: la carta del día de la expo, si cambió en la noche. */
function losDos(para: string, { deHoy = CARTA, almacen = null }: { readonly deHoy?: typeof CARTA; readonly almacen?: LoQueHay | null } = {}) {
  const calendario = calendarioPara(para, 'America/Mexico_City');
  const por = (dia: string, carta = CARTA) => ({ semilla: 'tepalcate', dia, abreEn: calendario.a(dia, ABRE_LA_CAJA), salon: MESAS, carta, puede: PUEDE });
  const ayer = por(calendario.dia(1));
  const vispera = visperas.get(para) ?? planearLaVispera(ayer);
  visperas.set(para, vispera);
  const expo = planearLaExpo({ ...por(para, deHoy), almacen }, loDeAyer(ayer, vispera));
  const suma = (dia: string, cuentas: readonly CuentaDelDia[], carta: typeof CARTA) => cuentas.map((una, i) => ({ una, centavos: loQueSuma(carta, una.plan, semillaDe('tepalcate', dia, i)) ?? NaN }));
  return { calendario, vispera: suma(calendario.dia(1), vispera, CARTA), expo: suma(para, expo, deHoy) };
}
type Dias = ReturnType<typeof losDos>;

const total = (de: Dias['expo'], sirve: (una: CuentaDelDia) => boolean) => de.reduce((van, { una, centavos }) => van + (sirve(una) ? centavos : 0), 0);

const SEGUNDOS = 86_400;
const DE_VISITA = { desde: 9 * 3_600, hasta: 22.5 * 3_600 } as const;
/** Lo que tarda una vuelta del guion con la base lejos, en segundos. */
const TARDA = 20;
/** Cada cuánto se corre, en segundos. */
const CADA = CADA_MS / 1_000;

/** Cuánto se lleva cobrado en cada segundo del día. */
function alSegundo(abre: number, de: readonly { readonly en: number; readonly centavos: number }[]): readonly number[] {
  const enOrden = de.toSorted((a, b) => a.en - b.en);
  let [van, cual] = [0, 0];
  return Array.from({ length: SEGUNDOS }, (_, segundo) => {
    for (let uno = enOrden[cual]; uno !== undefined && uno.en <= abre + segundo * 1_000; uno = enOrden[cual]) {
      van += uno.centavos;
      cual += 1;
    }
    return van;
  });
}

interface SeVe {
  /** Lo más bajo y lo más alto que Día diría de las 9:00 a las 22:30: 1 es igual que ayer. */
  readonly bajo: number;
  readonly alto: number;
  /** Qué parte del tiempo diría «abajo de ayer». */
  readonly abajo: number;
}

/**
 * Lo que Día diría en cada segundo, y no sólo al acabar de correr: lo de ayer cuenta al segundo, y lo de hoy es lo que alcanzó a escribir la última vuelta.
 * Como no se sabe a qué segundo cae cada una, se miran todos. `pierde`: cuántas vueltas seguidas no se hicieron.
 */
function loQueSeVe({ calendario, vispera, expo }: Dias, para: string, { cada = CADA, pierde = 0 } = {}): SeVe {
  const abre = calendario.a(para, '00:00').getTime();
  const ayer = alSegundo(abre, vispera.map(({ una, centavos }) => ({ en: cobradaEn(una).getTime() + UN_DIA, centavos })));
  const hoy = alSegundo(abre, expo.map(({ una, centavos }) => ({ en: una.terminaEn.getTime(), centavos })));
  let [bajo, alto, abajo, todo] = [Infinity, 0, 0, 0];
  for (let segundo = DE_VISITA.desde; segundo <= DE_VISITA.hasta; segundo += 1) {
    for (let atraso = TARDA; atraso <= TARDA + cada; atraso += 1) {
      const va = (hoy[segundo - atraso - pierde * cada] ?? NaN) / (ayer[segundo] ?? NaN);
      bajo = Math.min(bajo, va);
      alto = Math.max(alto, va);
      abajo += va < 1 ? 1 : 0;
      todo += 1;
    }
  }
  return { bajo, alto, abajo: abajo / todo };
}
/** Lo más que se ve arriba, en los dos o tres minutos en que ayer todavía no cobra la cuenta que hoy ya se cobró. */
const SIN_DISPARARSE = 1.5;
const nuncaAbajo = ({ bajo, alto }: SeVe) => ({ bajo: bajo >= 1.05 ? 'bien' : bajo, alto: alto <= SIN_DISPARARSE ? 'bien' : alto });
const BIEN = { bajo: 'bien', alto: 'bien' } as const;

/** Lo que se cobró en cada hora del día. */
function porHora({ calendario }: Dias, dia: string, de: Dias['expo']): readonly number[] {
  return Array.from({ length: 24 }, (_, hora) => {
    const desde = calendario.a(dia, '00:00').getTime() + hora * 60 * MINUTO;
    return total(de, (una) => cobradaEn(una).getTime() >= desde && cobradaEn(una).getTime() < desde + 60 * MINUTO);
  });
}

describe.each(FECHAS)('con la expo el %s', (para) => {
  const dias = losDos(para);
  const { calendario, vispera, expo } = dias;

  it('a cualquier segundo de la visita va arriba de ayer, sin dispararse, y aunque se pierda una vuelta', () => {
    expect(nuncaAbajo(loQueSeVe(dias, para))).toEqual(BIEN);
    expect(loQueSeVe(dias, para, { pierde: 1 }).bajo).toBeGreaterThanOrEqual(1);
  });

  it('también si en la noche subieron unos precios y se sacó un platillo', () => {
    const otra = PLATILLOS.filter((_, i) => i % 9 !== 4).map((uno, i) => (i % 5 === 2 ? { ...uno, precioCentavos: uno.precioCentavos + 1_400n } : uno));
    expect(nuncaAbajo(loQueSeVe(losDos(para, { deHoy: { orden: otra, llevar: otra } }), para))).toEqual(BIEN);
  });

  it('lo más fuerte de los dos días es la comida', () => {
    for (const [horas, laOtraAlcanza] of [[porHora(dias, calendario.dia(1), vispera), 0.5], [porHora(dias, para, expo), 0.3]] as const) {
      const fuerte = Math.max(...horas);
      expect([14, 15]).toContain(horas.indexOf(fuerte));
      expect(Math.min(horas[14] ?? 0, horas[15] ?? 0)).toBeGreaterThanOrEqual(fuerte * laOtraAlcanza);
      expect(Math.max(...horas.slice(0, 12))).toBeLessThanOrEqual(fuerte * 0.7);
    }
  });

  it('hay una sola cosa que mirar cada día: un descuento grande hoy, y ayer un platillo ya hecho que se canceló', () => {
    expect(expo.flatMap(({ una: { plan } }) => plan.descuento?.puntosBase ?? [])).toEqual([1500]);
    expect(expo.every(({ una }) => una.plan.cancela === null)).toBe(true);
    expect(vispera.every(({ una }) => una.plan.descuento === null)).toBe(true);
    const canceladas = vispera.flatMap(({ una }, i) => (una.plan.cancela === null ? [] : [{ plan: una.plan, i }]));
    expect(canceladas).toHaveLength(1);
    const [{ plan, i } = { plan: null, i: 0 }] = canceladas;
    expect(plan?.yaEstabaHecho).toBe(true);
    const cual = plan === null ? undefined : plan.rondas[0]?.[loQueSeCancela(azarDe(semillaDe('tepalcate', calendario.dia(1), i)), plan)];
    expect(PLATILLOS.find(({ id }) => id === cual?.productoId)?.area).toBe('cocina');
  });

  it('nadie llega antes de abrir, y dos grupos nunca comparten mesa', () => {
    const abre = calendario.a(para, ABRE_LA_CAJA).getTime();
    expect(expo.every(({ una }) => una.llegaEn.getTime() > abre)).toBe(true);
    expect(expo.length).toBeGreaterThanOrEqual(vispera.length);
    for (const { id } of MESAS) {
      const suyas = expo.map(({ una }) => una).filter(({ mesa }) => mesa?.id === id);
      for (const [i, una] of suyas.slice(1).entries()) expect(una.llegaEn.getTime()).toBeGreaterThan(suyas[i]?.terminaEn.getTime() ?? Infinity);
    }
  });
});

it('lo que se adelanta alcanza para una vuelta perdida y lo que tarda la otra', () => {
  expect(SE_ADELANTA).toBeGreaterThanOrEqual(2 * CADA_MS + TARDA * 1_000);
});

it('la medida sí se da cuenta: si se corriera cada cinco minutos, o si hoy terminara junto con ayer, diría «abajo»', () => {
  const dias = losDos('2027-01-08');
  expect(loQueSeVe(dias, '2027-01-08', { cada: 300 }).bajo).toBeLessThan(1);
  const juntas = dias.expo.map(({ una, centavos }) => ({ centavos, una: { ...una, terminaEn: new Date(una.terminaEn.getTime() + SE_ADELANTA) } }));
  expect(loQueSeVe({ ...dias, expo: juntas }, '2027-01-08').abajo).toBeGreaterThan(0);
});

it('el descuento grande no cae en una mesa que siempre atiende otra persona', () => {
  const calendario = calendarioPara('2027-01-08', 'America/Mexico_City');
  const deQuien = (numero: number) => (numero % 6 === 0 ? 'ella' : 'otra persona');
  const por = (dia: string) => ({
    semilla: 'tepalcate',
    dia,
    abreEn: calendario.a(dia, ABRE_LA_CAJA),
    salon: MESAS.map((una) => ({ ...una, deFijoId: deQuien(una.numero) })),
    carta: CARTA,
    puede: PUEDE,
    descuentaId: 'ella',
  });
  const ayer = por(calendario.dia(1));
  const expo = planearLaExpo(por('2027-01-08'), loDeAyer(ayer, planearLaVispera(ayer)));
  expect(expo.filter(({ plan }) => plan.descuento !== null).map(({ mesa }) => mesa?.deFijoId)).toEqual(['ella']);
});

it('con las mismas fechas salen siempre los mismos dos días', () => {
  const una = losDos('2027-01-08');
  visperas.clear();
  expect(losDos('2027-01-08')).toMatchObject({ vispera: una.vispera, expo: una.expo });
});

describe('con lo que hay en el almacén', () => {
  const para = '2027-01-08';
  const cuantos = (platillo: string, { rondas }: CuentaDelDia['plan']) => rondas.flat().reduce((suma, { productoId, cantidad }) => suma + (productoId === platillo ? cantidad : 0), 0);
  const pedidos = (platillo: string, { expo }: Dias) => expo.reduce((suma, { una }) => suma + cuantos(platillo, una.plan), 0);
  const deSobra = losDos(para);
  const [elMasPedido = ''] = PLATILLOS.map(({ id }) => id).toSorted((a, b) => pedidos(b, deSobra) - pedidos(a, deSobra));
  const conSolo = (hay: number): LoQueHay => ({ hay: new Map([[elMasPedido, hay]]), gasta: (plan) => new Map([[elMasPedido, cuantos(elMasPedido, plan)]]) });

  it('no se planea más de lo que alcanza, y el día sigue arriba', () => {
    expect(pedidos(elMasPedido, deSobra)).toBeGreaterThan(2);
    const justo = losDos(para, { almacen: conSolo(2) });
    expect(pedidos(elMasPedido, justo)).toBeLessThanOrEqual(2);
    expect(nuncaAbajo(loQueSeVe(justo, para))).toEqual(BIEN);
  });

  it('si alcanza para todo, sale el mismo día que sin mirarlo', () => {
    expect(losDos(para, { almacen: conSolo(1_000) }).expo).toEqual(deSobra.expo);
  });
});

it('lo de ayer puede venir en cualquier orden', () => {
  const calendario = calendarioPara('2027-01-08', 'America/Mexico_City');
  const por = (dia: string) => ({ semilla: 'tepalcate', dia, abreEn: calendario.a(dia, ABRE_LA_CAJA), salon: MESAS, carta: CARTA, puede: PUEDE });
  const ayer = por(calendario.dia(1));
  const cobros = loDeAyer(ayer, planearLaVispera(ayer));
  expect(planearLaExpo(por('2027-01-08'), cobros.toReversed())).toEqual(planearLaExpo(por('2027-01-08'), cobros));
});

it('si ayer un solo grupo pagó muchísimo muy temprano, hoy se junta entre varios, y el descuento queda para otra cuenta', () => {
  const calendario = calendarioPara('2027-01-08', 'America/Mexico_City');
  const abreEn = calendario.a('2027-01-08', ABRE_LA_CAJA);
  const por = { semilla: 'tepalcate', dia: '2027-01-08', abreEn, salon: MESAS, carta: CARTA, puede: PUEDE };
  const ayer = [[48, 103_200], [69, 320_000], [105, 34_800], [130, 90_000], [170, 70_000]].map(([minuto = 0, centavos = 0]) => ({ en: minuto * MINUTO, centavos, clase: 'mesa' as const }));
  const expo = planearLaExpo(por, ayer);
  const llega = (minuto: number) => expo.reduce((van, una) => van + (una.terminaEn.getTime() <= abreEn.getTime() + minuto * MINUTO ? (loQueSuma(CARTA, una.plan, '') ?? NaN) : 0), 0);
  const llegaba = (minuto: number) => ayer.reduce((van, { en, centavos }) => van + (en <= minuto * MINUTO ? centavos : 0), 0);
  for (const minuto of [80, 100, 120, 150, 180]) {
    expect(llega(minuto) / llegaba(minuto)).toBeGreaterThanOrEqual(1.05);
    expect(llega(minuto) / llegaba(minuto)).toBeLessThanOrEqual(1.25);
  }
  expect(expo.length).toBeGreaterThan(ayer.length);
  expect(expo.filter(({ plan }) => plan.descuento !== null)).toHaveLength(1);
});
