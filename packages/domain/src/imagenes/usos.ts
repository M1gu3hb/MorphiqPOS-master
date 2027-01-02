import type { FormatoDeImagen, ImagenLimpia } from './limpiar.ts';

/** Para qué es cada imagen, y en qué tamaños viaja: el aparato ya la manda cortada, y aquí se dice hasta dónde. */

export const USOS = ['platillo', 'logo', 'portada'] as const;
export type UsoDeImagen = (typeof USOS)[number];

export interface Pieza {
  /** Lo que puede medir de lado, en puntos. */
  readonly lado: number;
  /** Lo que puede pesar. */
  readonly bytes: number;
}
const KB = 1024;
const MANCHA: Pieza = { lado: 96, bytes: 12 * KB };
const TINTA: Pieza = { lado: 512, bytes: 200 * KB };
/** La primera es la que se apunta: de su dirección salen las demás. */
export const PIEZAS: Readonly<Record<UsoDeImagen, Readonly<Record<string, Pieza>>>> = {
  platillo: { grande: { lado: 1200, bytes: 600 * KB }, chica: { lado: 480, bytes: 120 * KB }, dia: MANCHA, noche: MANCHA },
  logo: { claro: TINTA, oscuro: TINTA, tinta: TINTA },
  portada: { grande: { lado: 1200, bytes: 600 * KB } },
};

export const EXTENSION: Readonly<Record<FormatoDeImagen, string>> = { webp: 'webp', png: 'png', jpeg: 'jpg' };

/** Vienen todas las suyas, del mismo formato y dentro de su tamaño. */
export function caben(uso: UsoDeImagen, piezas: Readonly<Record<string, ImagenLimpia>>): boolean {
  const suyas = Object.entries(PIEZAS[uso]);
  const formatos = new Set(Object.values(piezas).map(({ formato }) => formato));
  if (Object.keys(piezas).length !== suyas.length || formatos.size !== 1) return false;
  return suyas.every(([cual, tope]) => {
    const pieza = piezas[cual];
    return pieza !== undefined && Math.max(pieza.ancho, pieza.alto) <= tope.lado && pieza.bytes.length <= tope.bytes;
  });
}

/** La misma imagen en otro de sus tamaños: están en la misma carpeta y cada uno lleva su nombre. */
export const otroTamano = (direccion: string, cual: string): string => direccion.replace(/\/[a-z]+(\.[a-z]+)$/, `/${cual}$1`);
