/** El almacén del negocio de prueba: quién trae qué, a cómo, y con qué se hace cada platillo. Todo inventado. */

export type Unidad = 'g' | 'ml' | 'pieza';

export interface Proveedor {
  readonly nombre: string;
  readonly contacto: string | null;
  readonly telefono: string;
  /** 1 es lunes y 7 es domingo. */
  readonly vieneLos: readonly number[];
  readonly diasDeCredito: number;
}

export const PROVEEDORES = {
  huerta: { nombre: 'Verduras La Huerta', contacto: 'Don Chuy', telefono: '200 000 0101', vieneLos: [1, 3, 5], diasDeCredito: 0 },
  roble: { nombre: 'Carnes El Roble', contacto: 'Marisol', telefono: '200 000 0102', vieneLos: [2, 5], diasDeCredito: 15 },
  brisa: { nombre: 'Mariscos Brisa', contacto: 'Beto', telefono: '200 000 0103', vieneLos: [2, 4, 6], diasDeCredito: 7 },
  isidro: { nombre: 'Quesos San Isidro', contacto: 'Lupita', telefono: '200 000 0104', vieneLos: [3, 6], diasDeCredito: 8 },
  centro: { nombre: 'Abarrotes del Centro', contacto: null, telefono: '200 000 0105', vieneLos: [1, 4], diasDeCredito: 30 },
  cordillera: { nombre: 'Bebidas Cordillera', contacto: 'Iván', telefono: '200 000 0106', vieneLos: [4], diasDeCredito: 15 },
} as const satisfies Readonly<Record<string, Proveedor>>;
export type ClaveDeProveedor = keyof typeof PROVEEDORES;

export interface Insumo {
  readonly nombre: string;
  readonly unidad: Unidad;
  readonly categoria: string;
  /** Nulo: no se sabe quién lo trae. */
  readonly trae: ClaveDeProveedor;
  /** Cómo se compra, cuánto trae y a cómo. */
  readonly presentacion: string;
  readonly cuanto: number;
  readonly centavos: number;
  /** El mínimo puesto a mano. Nulo: sale solo de lo que se gasta. */
  readonly minimo: number | null;
  readonly llevaCuenta: boolean;
}

/** nombre, unidad, presentación, cuánto trae, pesos, mínimo */
type Renglon = readonly [nombre: string, unidad: Unidad, presentacion: string, cuanto: number, pesos: number, minimo?: number];

const delMismo = <C extends string>(
  trae: ClaveDeProveedor,
  categoria: string,
  insumos: Readonly<Record<C, Renglon>>,
): Readonly<Record<C, Insumo>> =>
  Object.fromEntries(
    Object.entries<Renglon>(insumos).map(([clave, [nombre, unidad, presentacion, cuanto, pesos, minimo = null]]) => [
      clave,
      { nombre, unidad, categoria, trae, presentacion, cuanto, centavos: pesos * 100, minimo, llevaCuenta: true },
    ]),
  ) as Record<C, Insumo>;

export const INSUMOS = {
  ...delMismo('roble', 'Carnes', {
    arrachera: ['Arrachera', 'g', 'Bolsa', 2_000, 476, 2_500],
    ribeye: ['Rib eye', 'g', 'Pieza', 5_000, 2_100, 5_000],
    pollo: ['Pollo entero', 'pieza', 'Caja', 10, 1_050, 5],
    chistorra: ['Chistorra', 'g', 'Paquete', 1_000, 190],
    chicharron: ['Chicharrón', 'g', 'Bolsa', 1_000, 210],
  }),
  ...delMismo('brisa', 'Mariscos', {
    camaron: ['Camarón', 'g', 'Caja', 2_000, 530, 3_000],
    atun: ['Atún', 'g', 'Lomo', 1_000, 390, 1_000],
  }),
  ...delMismo('huerta', 'Verduras', {
    aguacate: ['Aguacate', 'g', 'Huacal', 5_000, 360, 6_000],
    jitomate: ['Jitomate', 'g', 'Huacal', 5_000, 140],
    cebolla: ['Cebolla', 'g', 'Arpilla', 3_000, 96],
    limon: ['Limón', 'g', 'Arpilla', 4_000, 136],
    naranja: ['Naranja', 'g', 'Arpilla', 4_000, 88],
    elote: ['Elote', 'pieza', 'Costal', 30, 210],
    nopal: ['Nopal', 'g', 'Bolsa', 2_000, 60],
    hongos: ['Hongos', 'g', 'Canasta', 1_000, 120],
    pina: ['Piña', 'g', 'Pieza', 2_000, 44],
    pepino: ['Pepino', 'g', 'Bolsa', 2_000, 48],
    cilantro: ['Cilantro', 'g', 'Manojo', 200, 18],
    hierbabuena: ['Hierbabuena', 'g', 'Manojo', 200, 22],
  }),
  ...delMismo('isidro', 'Lácteos', {
    oaxaca: ['Queso Oaxaca', 'g', 'Bola', 2_000, 356, 2_000],
    cotija: ['Queso cotija', 'g', 'Pieza', 500, 120],
    crema: ['Crema', 'ml', 'Cubeta', 4_000, 352],
    leche: ['Leche', 'ml', 'Caja', 12_000, 312],
  }),
  ...delMismo('centro', 'Secos', {
    'tortilla-maiz': ['Tortilla de maíz', 'pieza', 'Paquete', 100, 110, 150],
    'tortilla-harina': ['Tortilla de harina', 'pieza', 'Paquete', 40, 104],
    totopos: ['Totopos', 'g', 'Bolsa', 1_000, 70],
    frijol: ['Frijol negro', 'g', 'Costal', 5_000, 210],
    chiles: ['Chiles secos', 'g', 'Bolsa', 1_000, 260],
    aceite: ['Aceite', 'ml', 'Garrafa', 5_000, 240],
    mayonesa: ['Mayonesa de chicatana', 'g', 'Galón', 3_000, 276],
    salgusano: ['Sal de gusano', 'g', 'Frasco', 250, 225],
    harina: ['Harina de trigo', 'g', 'Costal', 5_000, 120],
    chocolate: ['Chocolate de metate', 'g', 'Paquete', 1_000, 220],
    cajeta: ['Cajeta', 'g', 'Frasco', 1_000, 160, 500],
    huevo: ['Huevo', 'pieza', 'Cono', 30, 96],
    cajita: ['Cajita para llevar', 'pieza', 'Paquete', 50, 225],
  }),
  ...delMismo('centro', 'Barra', {
    cafe: ['Café de olla molido', 'g', 'Bolsa', 1_000, 260],
    jamaica: ['Flor de jamaica', 'g', 'Bolsa', 1_000, 190],
  }),
  ...delMismo('cordillera', 'Barra', {
    mezcal: ['Mezcal espadín', 'ml', 'Botella', 750, 390, 1_500],
    cerveza: ['Cerveza artesanal', 'pieza', 'Caja', 24, 912, 36],
  }),
  // Nadie pesa la sal: está en las recetas y no se le lleva cuenta.
  sal: {
    nombre: 'Sal de mar', unidad: 'g', categoria: 'Secos', trae: 'centro', presentacion: 'Costal', cuanto: 10_000, centavos: 9_000,
    minimo: null, llevaCuenta: false,
  },
} as const satisfies Readonly<Record<string, Insumo>>;
export type ClaveDeInsumo = keyof typeof INSUMOS;

/**
 * Las recetas, como se dictan: «200 arrachera -12%» son 200 de lo limpio, y al limpiarlo se pierde el 12 %. Con `@` es una
 * preparación, y con `*` sólo cuando es para llevar.
 */
export const PREPARACIONES = {
  guacamole: { nombre: 'Guacamole de la casa', rinde: 2_000, lleva: '1800 aguacate -25%, 120 limon, 100 cebolla -10%, 30 cilantro' },
  macha: { nombre: 'Salsa macha', rinde: 1_200, lleva: '300 chiles, 850 aceite' },
  adobo: { nombre: 'Adobo', rinde: 1_500, lleva: '220 chiles, 900 jitomate -10%, 450 naranja' },
  frijoles: { nombre: 'Frijoles de la olla', rinde: 4_000, lleva: '1600 frijol, 150 cebolla -10%, 60 aceite' },
} as const;
export type ClaveDePreparacion = keyof typeof PREPARACIONES;

/** Por el nombre del platillo en la carta. */
export const RECETAS: Readonly<Record<string, string>> = {
  'Esquites con mayonesa de chicatana': '1.5 elote, 30 mayonesa, 20 cotija, 30 limon, 4 chiles, 3 sal, 1 cajita*',
  'Guacamole al molcajete': '220 @guacamole, 60 totopos, 40 chicharron, 1 cajita*',
  'Queso fundido con chistorra': '180 oaxaca, 70 chistorra, 4 tortilla-harina, 1 cajita*',
  'Sopa de tortilla': '150 jitomate -10%, 2 tortilla-maiz, 40 aguacate -25%, 30 crema, 6 chiles, 30 oaxaca, 4 sal, 1 cajita*',
  'Rib eye a la leña, 400 g': '400 ribeye, 60 cebolla -10%, 3 salgusano, 1 cajita*',
  'Arrachera marinada': '200 arrachera, 80 nopal -15%, 120 @frijoles, 60 @guacamole, 4 tortilla-maiz, 1 cajita*',
  'Medio pollo al carbón': '0.5 pollo, 60 @adobo, 4 tortilla-maiz, 1 cajita*',
  'Aguachile negro de camarón': '160 camaron -10%, 80 pepino -10%, 40 cebolla -10%, 90 limon, 5 chiles, 1 cajita*',
  'Tostada de atún': '90 atun, 20 mayonesa, 1 tortilla-maiz, 40 aguacate -25%, 1 cajita*',
  'Tacos de rib eye a la brasa': '130 ribeye, 60 oaxaca, 3 tortilla-maiz, 40 jitomate, 1 cajita*',
  'Tacos de hongos al pastor': '160 hongos -5%, 60 pina -40%, 6 cilantro, 30 @adobo, 3 tortilla-maiz, 1 cajita*',
  'Flan de cajeta ahumada': '2 huevo, 120 leche, 50 cajeta, 1 cajita*',
  'Churros con chocolate de metate': '90 harina, 60 aceite, 40 chocolate, 1 cajita*',
  'Agua de jamaica con hierbabuena': '14 jamaica, 4 hierbabuena',
  'Mezcal espadín': '45 mezcal, 30 naranja, 2 salgusano',
  'Cerveza artesanal': '1 cerveza',
  'Café de olla': '14 cafe',
};

/** Lo que gasta de más cada opción que se agrega. Las opciones sólo gastan insumos: la salsa macha va desarmada. */
export const EXTRAS: Readonly<Record<string, string>> = {
  'Queso asado': '60 oaxaca',
  Aguacate: '80 aguacate',
  'Salsa macha': '7.5 chiles, 21.25 aceite',
  'Tortillas extra': '4 tortilla-maiz',
};

export interface RenglonLeido {
  readonly clave: string;
  readonly esPreparacion: boolean;
  readonly cantidad: string;
  readonly mermaPb: number;
  readonly cuando: 'siempre' | 'llevar';
}

const FORMA = /^(\d+(?:\.\d+)?) (@?)([a-z-]+)(\*?)(?: -(\d+)%)?$/;

export function leerReceta(dictada: string): readonly RenglonLeido[] {
  return dictada.split(', ').map((renglon) => {
    const [, cantidad, arroba, clave, asterisco, merma] = FORMA.exec(renglon) ?? [];
    if (cantidad === undefined || clave === undefined) throw new Error(`No se entiende el renglón «${renglon}».`);
    const esPreparacion = arroba === '@';
    if (!Object.hasOwn(esPreparacion ? PREPARACIONES : INSUMOS, clave)) throw new Error(`No hay «${clave}» en el almacén.`);
    return {
      clave,
      esPreparacion,
      cantidad,
      mermaPb: Number(merma ?? 0) * 100,
      cuando: asterisco === '*' ? 'llevar' : 'siempre',
    };
  });
}
