import type { FormaDeMesa, TamanoDeMesa } from '@morphiqpos/contracts';

import { CARTA_DE_DEMOSTRACION } from './carta-de-demostracion.ts';
import type { NegocioNuevo } from './negocio.ts';

/** El restaurante de demostración. Todo es inventado; los PIN no están aquí, se generan al crearlo. */

const mesa = (
  numero: number,
  capacidad: number,
  forma: FormaDeMesa,
  x: number,
  y: number,
  tamano: TamanoDeMesa = 'mediana',
) => ({ numero, capacidad, forma, tamano, x, y });

export const RESTAURANTE_DE_DEMOSTRACION: Omit<NegocioNuevo, 'slug'> = {
  nombre: 'Restaurante de demostración',
  zonaHoraria: 'America/Mexico_City',
  sucursal: 'Centro',
  // Las posiciones van en las mismas medidas que ya usa la base: cada zona es su propio plano.
  zonas: [
    {
      nombre: 'Salón',
      mesas: [
        mesa(1, 2, 'redonda', 120, 120, 'chica'),
        mesa(2, 2, 'redonda', 280, 120, 'chica'),
        mesa(3, 4, 'cuadrada', 440, 120),
        mesa(4, 4, 'cuadrada', 600, 120),
        mesa(5, 4, 'redonda', 120, 290),
        mesa(6, 6, 'rectangular', 300, 290, 'grande'),
        mesa(7, 8, 'rectangular', 540, 290, 'grande'),
      ],
    },
    {
      nombre: 'Terraza',
      mesas: [
        mesa(8, 4, 'redonda', 140, 140),
        mesa(9, 4, 'redonda', 320, 140),
        mesa(10, 6, 'rectangular', 220, 300, 'grande'),
      ],
    },
    {
      nombre: 'Barra',
      mesas: [
        mesa(11, 1, 'cuadrada', 120, 100, 'chica'),
        mesa(12, 1, 'cuadrada', 220, 100, 'chica'),
        mesa(13, 1, 'cuadrada', 320, 100, 'chica'),
        mesa(14, 1, 'cuadrada', 420, 100, 'chica'),
      ],
    },
  ],
  equipo: [
    { nombre: 'Dueña de prueba', rol: 'dueno' },
    { nombre: 'Gerente de prueba', rol: 'gerente' },
    { nombre: 'Cajera de prueba', rol: 'cajero' },
    { nombre: 'Mesero uno', rol: 'mesero' },
    { nombre: 'Mesera dos', rol: 'mesero' },
    { nombre: 'Cocina de prueba', rol: 'cocina' },
  ],
  carta: CARTA_DE_DEMOSTRACION,
};
