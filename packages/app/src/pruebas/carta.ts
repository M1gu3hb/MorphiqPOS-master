import type { CartaNueva } from '../demostracion/carta.ts';

/** Una carta chica, con precios que no caen justos: los centavos sueltos son los que se pierden. */
export const CARTA_DE_PRUEBA: CartaNueva = {
  estaciones: [
    { nombre: 'Línea', color: '#336699', esGeneral: true },
    { nombre: 'Brasa', color: '#993333' },
    { nombre: 'Barra', color: '#669933' },
  ],
  grupos: [
    { nombre: 'Término', tipo: 'unica', opciones: [{ nombre: 'Medio' }, { nombre: 'Bien cocido' }] },
    {
      nombre: 'Extras',
      tipo: 'multiple',
      opciones: [
        { nombre: 'Queso', precioCentavos: 3550 },
        { nombre: 'Aguacate', precioCentavos: 3000 },
      ],
    },
  ],
  categorias: [
    {
      nombre: 'Entradas',
      estacion: null,
      area: 'cocina',
      platillos: [{ nombre: 'Sopa', precioCentavos: 9633, costoCentavos: 3000 }],
    },
    {
      nombre: 'Fuertes',
      estacion: 'Brasa',
      area: 'cocina',
      platillos: [
        {
          nombre: 'Arrachera',
          precioCentavos: 38500,
          costoCentavos: 14000,
          grupos: ['Término', 'Extras'],
        },
        { nombre: 'Tacos', precioCentavos: 17201, costoCentavos: 5000, grupos: ['Extras'] },
      ],
    },
    {
      nombre: 'Bebidas',
      estacion: 'Barra',
      area: 'barra',
      platillos: [{ nombre: 'Agua', precioCentavos: 5899, costoCentavos: 900 }],
    },
    {
      nombre: 'Caja',
      estacion: null,
      area: 'ninguno',
      platillos: [{ nombre: 'Dulces', precioCentavos: 1500 }],
    },
  ],
};
