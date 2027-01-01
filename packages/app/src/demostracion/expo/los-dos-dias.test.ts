import type { repoCarta, repoExpo } from '@morphiqpos/data';
import { sumaDias } from '@morphiqpos/domain/reservas';
import { describe, expect, it } from 'vitest';

import { CARTA_DE_DEMOSTRACION } from '../carta-de-demostracion.ts';
import { RESTAURANTE_DE_DEMOSTRACION } from '../restaurante.ts';
import { azarDe } from '../viva/azar.ts';
import { loQueSeCancela } from '../viva/cocinar.ts';
import { ABRE_LA_CAJA, cobradaEn, type CuentaDelDia } from '../viva/dia.ts';
import { calendarioPara } from './calendario.ts';
import { loQueSuma, planearLaExpo, planearLaVispera, semillaDe } from './los-dos-dias.ts';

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

function losDos(para: string) {
  const calendario = calendarioPara(para, 'America/Mexico_City');
  const por = (dia: string) => ({ semilla: 'tepalcate', dia, abreEn: calendario.a(dia, ABRE_LA_CAJA), salon: MESAS, carta: CARTA, puede: PUEDE });
  const ayer = por(calendario.dia(1));
  const vispera = planearLaVispera(ayer);
  const expo = planearLaExpo(por(para), vispera, ayer);
  const suma = (dia: string, cuentas: readonly CuentaDelDia[]) => cuentas.map((una, i) => ({ una, centavos: loQueSuma(CARTA, una.plan, semillaDe('tepalcate', dia, i)) ?? NaN }));
  return { calendario, vispera: suma(calendario.dia(1), vispera), expo: suma(para, expo) };
}
type Dias = ReturnType<typeof losDos>;

const total = (de: Dias['expo'], sirve: (una: CuentaDelDia) => boolean) => de.reduce((van, { una, centavos }) => van + (sirve(una) ? centavos : 0), 0);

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

  it('a cualquier minuto desde las 9 va del 5 al 25 % arriba de ayer, contando sólo lo que ya terminó', () => {
    const fuera: string[] = [];
    for (let t = calendario.a(para, '09:00').getTime(); t <= calendario.a(para, '23:30').getTime(); t += MINUTO) {
      const llevaba = total(vispera, (una) => cobradaEn(una).getTime() <= t - UN_DIA);
      const va = total(expo, ({ terminaEn }) => terminaEn.getTime() <= t) / llevaba;
      if (!(va >= 1.05 && va <= 1.25)) fuera.push(`${new Date(t).toISOString()} ${va.toFixed(3)}`);
    }
    expect(fuera).toEqual([]);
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
    expect(expo.length).toBe(vispera.length);
    for (const { id } of MESAS) {
      const suyas = expo.map(({ una }) => una).filter(({ mesa }) => mesa?.id === id);
      for (const [i, una] of suyas.slice(1).entries()) expect(una.llegaEn.getTime()).toBeGreaterThan(suyas[i]?.terminaEn.getTime() ?? Infinity);
    }
  });
});

it('con las mismas fechas salen siempre los mismos dos días', () => {
  expect(losDos('2027-01-08')).toMatchObject({ vispera: losDos('2027-01-08').vispera, expo: losDos('2027-01-08').expo });
});
