import { describe, expect, it } from 'vitest';

import type { CuentaDelDia } from '../viva/dia.ts';
import type { RenglonHecho } from '../viva/filas.ts';
import { aJson, deJson } from './plan-guardado.ts';
import { lasQueAlcanzan, type CuentaServida } from './ventas.ts';

/** El plan del día: que vuelva de la base como se guardó, y que ninguna cuenta se quede a medias. Sin la base. */

const hora = (hh: string) => new Date(`2027-01-08T${hh}:00-06:00`);
const quien = { empleoId: 'e', identidadId: 'i', nombre: 'Ximena Tovar', rol: 'mesero' } as const;

const renglon = (insumoId: string, cuanto: string, cantidad = 1, cancelado: RenglonHecho['cancelado'] = null): RenglonHecho => ({
  id: `r ${insumoId}`,
  productoId: 'queso',
  nombre: 'Queso fundido con chistorra',
  area: 'cocina',
  estacion: null,
  cantidad,
  vale: { medida: null, peso: null, elegidas: [], precioCentavos: 16_500n, costoCentavos: 4_210n },
  gasta: [{ insumoId, cantidad: cuanto }],
  ronda: 0,
  cancelado,
});
function cuenta(id: string, cobrada: string, renglones: readonly RenglonHecho[]): CuentaServida {
  const dia: CuentaDelDia = {
    plan: { clase: 'llevar', personas: 1, nombre: 'Ana', rondas: [], descuento: null, cancela: null, metodo: 'efectivo', propinaPb: 0 },
    llegaEn: hora(cobrada),
    pasos: [{ paso: 'preparar', en: hora(cobrada), ronda: 0 }],
    terminaEn: hora(cobrada),
    mesa: null,
  };
  return { id, dia, renglones, atiende: quien, cobra: quien, cocina: quien, gerencia: quien, clienteId: null, descuento: null, cliente: null };
}

describe('el plan guardado', () => {
  it('vuelve igual, con sus centavos y sus horas', () => {
    const plan = [
      cuenta('a', '14:05', [renglon('oaxaca', '0.18', 2)]),
      { ...cuenta('b', '15:10', [renglon('oaxaca', '0.18')]), descuento: { centavos: 2_475n, autoriza: quien, topeBp: 2_000, topeCentavos: null } },
    ];
    expect(deJson(JSON.parse(JSON.stringify(aJson(plan))))).toEqual(plan);
  });
});

describe('lo que alcanza', () => {
  it('la que dejaría algo en negativo se queda fuera entera, y la que sigue sí entra si alcanza', () => {
    const grande = cuenta('grande', '14:10', [renglon('limon', '1'), renglon('camaron', '200', 2)]);
    const chica = cuenta('chica', '14:20', [renglon('camaron', '200')]);
    const { alcanzan, saltadas } = lasQueAlcanzan([grande, chica], new Map([['camaron', 300], ['limon', 1]]));
    expect(alcanzan).toEqual([chica]);
    expect(saltadas).toEqual(['grande']);
  });

  it('se reparte por hora de cobro, y se regresan en el orden en que venían', () => {
    const tarde = cuenta('tarde', '15:00', [renglon('camaron', '200')]);
    const temprano = cuenta('temprano', '14:00', [renglon('camaron', '200')]);
    expect(lasQueAlcanzan([tarde, temprano], new Map([['camaron', 200]]))).toEqual({ alcanzan: [temprano], saltadas: ['tarde'] });
  });

  it('lo cancelado sin empezar no gasta, lo que no lleva cuenta no estorba, y lo justo alcanza', () => {
    const cuentas = [
      cuenta('a', '14:00', [renglon('camaron', '900', 1, 'pendiente'), renglon('sal', '5')]),
      cuenta('b', '14:10', [renglon('crema', '0.1', 3)]),
    ];
    expect(lasQueAlcanzan(cuentas, new Map([['camaron', 0], ['crema', 0.3]])).saltadas).toEqual([]);
  });

  it('con algo que ya estaba en negativo no lo baja más', () => {
    expect(lasQueAlcanzan([cuenta('a', '14:00', [renglon('camaron', '1')])], new Map([['camaron', -3]])).saltadas).toEqual(['a']);
  });
});
