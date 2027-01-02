import { expect, it } from 'vitest';

import { jpeg, png, webp } from './de-prueba.ts';
import { limpiarImagen, type ImagenLimpia } from './limpiar.ts';
import { caben, otroTamano, PIEZAS, USOS } from './usos.ts';

/** Cada imagen viaja ya cortada en sus tamaños: van todos, del mismo formato, y ninguno más grande de lo suyo. */

const limpia = (bytes: Uint8Array): ImagenLimpia => {
  const una = limpiarImagen(bytes);
  if (una === null) throw new Error('no es una imagen');
  return una;
};
const unPlatillo = () => ({ grande: limpia(webp(1200, 900)), chica: limpia(webp(480, 360)), dia: limpia(webp(96, 72)), noche: limpia(webp(96, 72)) });

it('un platillo con sus cuatro tamaños, y un logo con sus tres tintas', () => {
  expect(caben('platillo', unPlatillo())).toBe(true);
  expect(caben('logo', { claro: limpia(png(512, 200)), oscuro: limpia(png(512, 200)), tinta: limpia(png(300, 512)) })).toBe(true);
});

it('ni de más ni de menos', () => {
  const { noche, ...sinNoche } = unPlatillo();
  expect(noche).toBeDefined();
  expect(caben('platillo', sinNoche)).toBe(false);
  expect(caben('platillo', { ...unPlatillo(), otra: limpia(webp(96, 72)) })).toBe(false);
  expect(caben('logo', unPlatillo())).toBe(false);
});

it('todos del mismo formato: la dirección de uno dice la de los demás', () => {
  expect(caben('platillo', { ...unPlatillo(), chica: limpia(jpeg(480, 360)) })).toBe(false);
});

it('ninguno más grande de lo suyo, de lado ni de peso', () => {
  expect(caben('platillo', { ...unPlatillo(), grande: limpia(webp(1201, 900)) })).toBe(false);
  expect(caben('platillo', { ...unPlatillo(), grande: limpia(webp(900, 1201)) })).toBe(false);
  expect(caben('platillo', { ...unPlatillo(), dia: limpia(webp(480, 360)) })).toBe(false);
  for (const uso of USOS) {
    for (const [cual, { bytes }] of Object.entries(PIEZAS[uso])) {
      const todas = Object.fromEntries(Object.keys(PIEZAS[uso]).map((una) => [una, limpia(webp(8, 6))]));
      const conPeso = (peso: number) => caben(uso, { ...todas, [cual]: { ...limpia(webp(8, 6)), bytes: new Uint8Array(peso) } });
      expect([conPeso(bytes), conPeso(bytes + 1)], `${uso} ${cual}`).toEqual([true, false]);
    }
  }
});

it('de la dirección de uno sale la de los demás', () => {
  expect(otroTamano('https://x.mx/imagenes/0a1b/grande.webp', 'chica')).toBe('https://x.mx/imagenes/0a1b/chica.webp');
  expect(otroTamano('https://grande.mx/claro.png', 'tinta')).toBe('https://grande.mx/tinta.png');
});
