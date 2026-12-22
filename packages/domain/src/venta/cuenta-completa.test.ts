import { describe, expect, it } from 'vitest';

import { centavos } from '../dinero/index.ts';
import { partirLineaParaAnular } from './anulacion.ts';
import { porQueSeQuitaElDescuento, repartirDescuento } from './descuento.ts';
import { repartirElPago } from './division.ts';
import { desglosarIva } from './impuesto-mixto.ts';
import { repartirPagos } from './pagos.ts';
import { calcularTotales } from './totales.ts';

/**
 * Descuento, propina, pago mixto y cuenta dividida, todo en la misma cuenta. Cada pieza cuadra sola;
 * aquí se prueba que cuadran juntas, que es donde el papel dejaba de sumar.
 */

const IMPORTES = [18_900n, 4_550n, 12_333n];
const suma = (montos: readonly bigint[]) => montos.reduce((a, b) => a + b, 0n);
const sumaDe = <T>(cosas: readonly T[], de: (cosa: T) => bigint) => suma(cosas.map(de));

function cuenta(descuento: bigint, incluidoEnPrecio: boolean) {
  const partes = repartirDescuento(descuento, IMPORTES);
  const lineas = IMPORTES.map((importe, i) => ({
    subtotalCentavos: centavos(importe),
    descuentoCentavos: partes[i] ?? centavos(0n),
  }));
  return { lineas, totales: calcularTotales(lineas, { tasaPuntosBase: 1600, incluidoEnPrecio }) };
}

describe.each([
  ['IVA incluido', true],
  ['IVA aparte', false],
])('%s: descuento, propina y pago mixto', (_, incluido) => {
  it('el ticket suma de arriba abajo y coincide con lo que entró', () => {
    for (const descuento of [0n, 1n, 3_578n, 35_783n]) {
      for (const propina of [0n, 1n, 4_831n]) {
        const { totales: t } = cuenta(descuento, incluido);
        expect(t.subtotalCentavos - t.descuentoCentavos + (incluido ? 0n : t.impuestosCentavos)).toBe(t.totalCentavos);

        const enTarjeta = t.totalCentavos / 3n;
        const enEfectivo = t.totalCentavos - enTarjeta;
        const pagos = repartirPagos(
          [
            { metodo: 'tarjeta' as const, montoCentavos: enTarjeta, propinaCentavos: propina },
            { metodo: 'efectivo' as const, montoCentavos: enEfectivo, recibidoCentavos: enEfectivo + 5_000n },
          ].filter((p) => p.montoCentavos > 0n),
          t.totalCentavos,
        );
        expect(sumaDe(pagos, (p) => p.montoCentavos)).toBe(t.totalCentavos);
        if (pagos.length === 0) continue;
        expect(sumaDe(pagos, (p) => p.propinaCentavos)).toBe(propina);
        // Lo que se queda en el cajón es lo del billete menos el cambio: ni un centavo sin dueño.
        const cajon = sumaDe(pagos, (p) => (p.recibidoCentavos ?? 0n) - p.cambioCentavos);
        expect(cajon).toBe(enEfectivo);
      }
    }
  });

  it('dividida entre varios, las partes suman la cuenta y la propina', () => {
    const { totales } = cuenta(3_578n, incluido);
    for (let personas = 1; personas <= 12; personas += 1) {
      const partes = repartirElPago(totales.totalCentavos, 4_831n, Array.from({ length: personas }, () => 1n));
      const pagos = partes.map((p) => ({ metodo: 'tarjeta' as const, montoCentavos: p.consumoCentavos, propinaCentavos: p.propinaCentavos }));
      expect(repartirPagos(pagos, totales.totalCentavos)).toHaveLength(personas);
      expect(sumaDe(partes, (p) => p.propinaCentavos)).toBe(4_831n);
    }
  });

  it('el IVA por tasa del papel es el de los totales', () => {
    const { lineas, totales } = cuenta(3_578n, incluido);
    const { ivaCentavos, totalCentavos } = desglosarIva(
      lineas.map((l) => ({ importeCentavos: centavos(l.subtotalCentavos - l.descuentoCentavos), tasaPuntosBase: 1600 })),
      incluido,
    );
    expect([ivaCentavos, totalCentavos]).toEqual([totales.impuestosCentavos, totales.totalCentavos]);
  });
});

it('se cancela un platillo de una cuenta con descuento: se vuelve a revisar y a repartir', () => {
  const tope = { topeBp: 1000, topeCentavos: null };
  const { lineas } = cuenta(3_578n, true);
  const [primera, ...resto] = lineas;
  if (primera === undefined) throw new Error('la cuenta de prueba tiene tres renglones');
  const { restante } = partirLineaParaAnular(
    {
      cantidad: '3',
      ...primera,
      totalCentavos: primera.subtotalCentavos - primera.descuentoCentavos,
    },
    '1',
  );
  const importes = [restante?.subtotalCentavos ?? 0n, ...resto.map((l) => l.subtotalCentavos)];
  expect(suma(importes)).toBe(suma(IMPORTES) - 6_300n);
  // $35.78 eran el 10 % de $357.83; de $294.83 ya no, y nadie autorizó eso.
  expect(porQueSeQuitaElDescuento(3_578n, suma(importes), [tope])).toBe('ya_no_cabe_en_el_tope');
  expect(suma(repartirDescuento(2_948n, importes))).toBe(2_948n);
});
