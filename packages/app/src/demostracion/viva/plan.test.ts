import type { repoCarta, repoExpo } from '@morphiqpos/data';
import { describe, expect, it } from 'vitest';

import { azarDe } from './azar.ts';
import { planearElDia } from './dia.ts';
import { billeteQueAlcanza, pedibles, planearCuenta, propinaDe } from './plan.ts';

/** Las cuentas inventadas de un día, sin la base. */

const platillo = (id: string, cambios: Partial<repoCarta.PlatilloDeCarta> = {}): repoCarta.PlatilloDeCarta => ({
  id,
  nombre: id,
  precioCentavos: 12_000n,
  peso: null,
  medidas: [],
  costoCentavos: 0n,
  area: 'cocina',
  agotado: false,
  grupos: [],
  ...cambios,
});
const opcion = (id: string) => ({ id }) as repoCarta.GrupoDeOpciones['opciones'][number];
const termino: repoCarta.GrupoDeOpciones = {
  id: 'termino',
  nombre: 'Término',
  tipo: 'unica',
  obligatorio: true,
  minimo: null,
  maximo: null,
  opciones: [opcion('rojo'), opcion('medio'), opcion('cocido')],
};
const CARTA = [platillo('carne', { grupos: [termino] }), platillo('sopa'), platillo('agua', { area: 'barra' })];
const PUEDE = { formasDePago: ['efectivo', 'tarjeta'], propina: true, descuentos: true } as const;
const SALON: readonly repoExpo.MesaDelSalon[] = Array.from({ length: 10 }, (_, i) => ({
  id: `mesa-${String(i)}`,
  numero: i + 1,
  capacidad: 4,
  zona: 'Salón',
  deFijoId: null,
}));

describe('una cuenta', () => {
  const cuentas = Array.from({ length: 400 }, (_, i) =>
    planearCuenta(azarDe(`cuenta ${String(i)}`), CARTA, { clase: 'mesa', capacidad: 4, puede: PUEDE }),
  );

  it('con la misma semilla sale igual', () => {
    const otra = planearCuenta(azarDe('cuenta 7'), CARTA, { clase: 'mesa', capacidad: 4, puede: PUEDE });
    expect(otra).toEqual(cuentas[7]);
  });

  it('siempre pide algo, contesta lo obligatorio y no sienta a más de los que caben', () => {
    for (const { rondas, personas } of cuentas) {
      expect(personas).toBeGreaterThanOrEqual(1);
      expect(personas).toBeLessThanOrEqual(4);
      expect(rondas.every((ronda) => ronda.length > 0)).toBe(true);
      const carnes = rondas.flat().filter(({ productoId }) => productoId === 'carne');
      expect(carnes.every(({ opciones }) => opciones.length === 1)).toBe(true);
    }
  });

  it('trae algún descuento, alguna cancelación y de las dos formas de pago; y nunca deja la mesa sin nada', () => {
    expect(cuentas.some(({ descuento }) => descuento !== null)).toBe(true);
    expect(new Set(cuentas.map(({ metodo }) => metodo))).toEqual(new Set(['efectivo', 'tarjeta']));
    const canceladas = cuentas.filter(({ cancela }) => cancela !== null);
    expect(canceladas.length).toBeGreaterThan(0);
    expect(canceladas.every(({ rondas: [primera = []] }) => primera.length > 1)).toBe(true);
  });

  it('sólo hace lo que el negocio deja', () => {
    const solo = { formasDePago: ['transferencia'], propina: false, descuentos: false } as const;
    const suyas = Array.from({ length: 100 }, (_, i) => planearCuenta(azarDe(String(i)), CARTA, { clase: 'mesa', capacidad: 2, puede: solo }));
    expect(suyas.every(({ metodo, propinaPb, descuento }) => metodo === 'transferencia' && propinaPb === 0 && descuento === null)).toBe(true);
  });

  it('no pide lo agotado ni lo que no tiene precio', () => {
    expect(pedibles([platillo('a', { agotado: true }), platillo('b', { precioCentavos: 0n }), platillo('c')]).map(({ id }) => id)).toEqual(['c']);
  });

  it('paga con un billete que alcanza y deja pesos enteros de propina', () => {
    expect([billeteQueAlcanza(4_990), billeteQueAlcanza(5_000), billeteQueAlcanza(120_100)]).toEqual([5_000, 5_000, 150_000]);
    expect([propinaDe(33_350, 1000), propinaDe(100, 1000)]).toEqual([3_300, 0]);
  });
});

describe('un día completo', () => {
  const abreEn = new Date('2026-12-30T07:40:00-06:00');
  const dia = planearElDia({ semilla: 'x', dia: '2026-12-30', abreEn, salon: SALON, carta: { orden: CARTA, llevar: CARTA }, puede: PUEDE });

  it('va en orden, cabe en el horario y dos grupos nunca comparten mesa', () => {
    expect(dia.length).toBeGreaterThan(12);
    const cierra = abreEn.getTime() + 900 * 60_000;
    for (const { llegaEn, pasos, terminaEn } of dia) {
      const horas = [llegaEn, ...pasos.map(({ en }) => en), terminaEn].map((una) => una.getTime());
      expect(horas).toEqual(horas.toSorted((a, b) => a - b));
      expect(terminaEn.getTime()).toBeLessThanOrEqual(cierra);
    }
    for (const { id } of SALON) {
      const suyas = dia.filter(({ mesa }) => mesa?.id === id);
      for (const [i, una] of suyas.slice(1).entries()) {
        expect(una.llegaEn.getTime()).toBeGreaterThan(suyas[i]?.terminaEn.getTime() ?? Infinity);
      }
    }
  });

  it('si se le dice cuándo llega cada quien, llegan a esa hora', () => {
    const llegan = [10, 95, 400].map((minutos) => minutos * 60_000);
    const dicho = planearElDia({ semilla: 'x', dia: '2026-12-30', abreEn, salon: SALON, carta: { orden: CARTA, llevar: CARTA }, puede: PUEDE, llegan });
    expect(dicho.map(({ llegaEn }) => llegaEn.getTime() - abreEn.getTime())).toEqual(llegan);
  });

  it('en fin de semana llega más gente', () => {
    const sabado = planearElDia({ semilla: 'x', dia: '2027-01-02', abreEn: new Date('2027-01-02T07:40:00-06:00'), salon: SALON, carta: { orden: CARTA, llevar: CARTA }, puede: PUEDE });
    expect(sabado.length).toBeGreaterThan(dia.length);
  });
});
