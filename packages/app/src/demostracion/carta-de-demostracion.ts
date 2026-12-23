import type { CartaNueva } from './carta.ts';

/** La misma carta inventada que enseña la pantalla. Precios con IVA incluido; los costos, supuestos. */

const pesos = (precio: number) => ({
  precioCentavos: precio * 100,
  // Un tercio del precio: lo que se suele calcular para un platillo.
  costoCentavos: Math.round((precio * 100) / 3),
});

export const CARTA_DE_DEMOSTRACION: CartaNueva = {
  estaciones: [
    { nombre: 'Línea', color: '#3b82a0', esGeneral: true },
    { nombre: 'Brasa', color: '#c2542d' },
    { nombre: 'Barra', color: '#7a5ea8' },
  ],
  grupos: [
    {
      nombre: 'Término',
      tipo: 'unica',
      opciones: [
        { nombre: 'Rojo' },
        { nombre: 'Medio' },
        { nombre: 'Tres cuartos' },
        { nombre: 'Bien cocido' },
      ],
    },
    {
      nombre: 'Picante',
      tipo: 'unica',
      opciones: [{ nombre: 'Suave' }, { nombre: 'Medio' }, { nombre: 'Bravo' }],
    },
    {
      nombre: 'Extras',
      tipo: 'multiple',
      opciones: [
        { nombre: 'Queso asado', precioCentavos: 3500 },
        { nombre: 'Aguacate', precioCentavos: 3000 },
        { nombre: 'Salsa macha', precioCentavos: 2500 },
        { nombre: 'Tortillas extra', precioCentavos: 2000 },
      ],
    },
    {
      nombre: 'Sin',
      tipo: 'multiple',
      opciones: [{ nombre: 'Cebolla' }, { nombre: 'Cilantro' }, { nombre: 'Lácteos' }],
    },
  ],
  categorias: [
    {
      nombre: 'Entradas',
      estacion: null,
      area: 'cocina',
      platillos: [
        {
          nombre: 'Esquites con mayonesa de chicatana',
          nota: 'Elote tatemado, epazote y queso cotija',
          ...pesos(118),
          grupos: ['Picante', 'Sin'],
        },
        {
          nombre: 'Guacamole al molcajete',
          nota: 'Con chicharrón de la casa y totopos',
          ...pesos(142),
          grupos: ['Picante', 'Sin'],
        },
        {
          nombre: 'Queso fundido con chistorra',
          nota: 'Chihuahua y oaxaca, tortillas de harina',
          ...pesos(165),
          grupos: ['Extras'],
        },
        {
          nombre: 'Sopa de tortilla',
          nota: 'Pasilla, aguacate, crema y queso fresco',
          ...pesos(96),
          grupos: ['Sin'],
        },
      ],
    },
    {
      nombre: 'Brasa',
      estacion: 'Brasa',
      area: 'cocina',
      platillos: [
        {
          nombre: 'Rib eye a la leña, 400 g',
          nota: 'Sal de gusano, cebollitas y chiles toreados',
          ...pesos(620),
          grupos: ['Término', 'Extras'],
        },
        {
          nombre: 'Arrachera marinada',
          nota: 'Nopal asado, frijoles de olla y guacamole',
          ...pesos(385),
          grupos: ['Término', 'Extras', 'Sin'],
        },
        {
          nombre: 'Medio pollo al carbón',
          nota: 'Adobo de chile guajillo y cítricos',
          ...pesos(268),
          grupos: ['Picante', 'Extras'],
        },
      ],
    },
    {
      nombre: 'Del mar',
      estacion: null,
      area: 'cocina',
      platillos: [
        {
          nombre: 'Aguachile negro de camarón',
          nota: 'Recado negro, pepino y cebolla morada',
          ...pesos(268),
          grupos: ['Picante', 'Sin'],
        },
        {
          nombre: 'Tostada de atún',
          nota: 'Mayonesa de chipotle, poro frito y aguacate',
          ...pesos(158),
          grupos: ['Sin'],
        },
      ],
    },
    {
      nombre: 'Tacos',
      estacion: 'Brasa',
      area: 'cocina',
      platillos: [
        {
          nombre: 'Tacos de rib eye a la brasa',
          nota: 'Tres piezas, costra de queso y salsa tatemada',
          ...pesos(225),
          grupos: ['Extras', 'Sin'],
        },
        {
          nombre: 'Tacos de hongos al pastor',
          nota: 'Tres piezas, piña asada y cilantro criollo',
          ...pesos(172),
          grupos: ['Sin'],
        },
      ],
    },
    {
      nombre: 'Postres',
      estacion: null,
      area: 'cocina',
      platillos: [
        { nombre: 'Flan de cajeta ahumada', nota: 'Nuez garapiñada y sal de mar', ...pesos(112) },
        { nombre: 'Churros con chocolate de metate', nota: 'Seis piezas', ...pesos(124) },
      ],
    },
    {
      nombre: 'Bebidas',
      estacion: 'Barra',
      area: 'barra',
      platillos: [
        { nombre: 'Agua de jamaica con hierbabuena', nota: 'Medio litro', ...pesos(58) },
        { nombre: 'Mezcal espadín', nota: 'Caballito de 45 ml', ...pesos(145) },
        { nombre: 'Cerveza artesanal', nota: 'Lager, IPA o stout', ...pesos(95) },
        { nombre: 'Café de olla', nota: 'Piloncillo y canela', ...pesos(48) },
      ],
    },
  ],
};
