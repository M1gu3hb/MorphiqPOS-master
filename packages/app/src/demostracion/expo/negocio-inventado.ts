import type { ProgramaDeTarjeta, Rol } from '@morphiqpos/contracts';

import { DE_FABRICA } from '../../fidelidad/programa.ts';
import type { ClaveDeInsumo } from './almacen-inventado.ts';

/** Cómo se llama el negocio de prueba, qué paga y quiénes lo visitan. Todo inventado: ni personas, ni marcas, ni teléfonos que existan. */

const UNA_HORA = 60;
const pesos = (cuantos: number) => cuantos * 100;

export const NEGOCIO = {
  nombre: 'Tepalcate · Cocina mexicana',
  direccion: 'Calle del Mezquite 14, Centro',
  // Ninguna clave de larga distancia empieza con 200.
  telefono: '200 000 0100',
  metaDiaCentavos: pesos(28_000),
} as const;

/**
 * Todos los días de 7 de la mañana a 2 de la mañana. Más largo que el de un restaurante a propósito: cerrado, un aparato que nadie
 * toca se duerme a los cinco minutos, y esto se enseña a cualquier hora.
 */
export const ABRE = 7 * UNA_HORA;
export const CIERRA = 26 * UNA_HORA;
export const HORARIO = Array.from({ length: 7 }, () => [{ desde: ABRE, hasta: CIERRA }]);

export const CAJAS = {
  principal: { lugar: 1, nombre: 'Caja principal', aparato: 'Computadora de la caja', fondoCentavos: pesos(1_500) },
  barra: { lugar: 2, nombre: 'Barra', aparato: 'Tableta de la barra', fondoCentavos: pesos(800) },
} as const;
export type ClaveDeCaja = keyof typeof CAJAS;

export interface NombreNuevo {
  readonly rol: Rol;
  /** Como lo dejó la instalación, letra por letra. Quien se llame de otra forma ya es alguien de verdad: no se toca. */
  readonly era: string;
  readonly nombre: string;
}
/** Con qué nombres se enseña el equipo. Su puesto, su PIN y su sucursal se quedan. */
export const EQUIPO: readonly NombreNuevo[] = [
  { rol: 'dueno', era: 'Dueña de prueba', nombre: 'Ofelia Cantoral' },
  { rol: 'gerente', era: 'Gerente de prueba', nombre: 'Darío Menchaca' },
  { rol: 'cajero', era: 'Cajera de prueba', nombre: 'Nadia Olvera' },
  { rol: 'mesero', era: 'Mesero uno', nombre: 'Emilio Barraza' },
  { rol: 'mesero', era: 'Mesera dos', nombre: 'Ximena Tovar' },
  { rol: 'cocina', era: 'Cocina de prueba', nombre: 'Lázaro Quintana' },
];
/** Quien hace el descuento que Registros señala el día de la expo. Siempre la misma persona: así la nombra la guía. */
export const DESCUENTA = { rol: 'mesero', nombre: 'Ximena Tovar' } as const;

// ── Lo que se paga ──────────────────────────────────────────────────────────

export const CATEGORIAS_DE_GASTO = ['Local', 'Servicios', 'Personal', 'Limpieza', 'Mantenimiento', 'Insumos menores'] as const;
type Categoria = (typeof CATEGORIAS_DE_GASTO)[number];

export interface GastoQueSeRepite {
  readonly clave: string;
  readonly concepto: string;
  readonly categoria: Categoria;
  readonly centavos: number;
  /** En la semana, 1 es lunes. */
  readonly cada: { readonly tipo: 'semana' | 'mes'; readonly dia: number };
}
export const GASTOS_QUE_SE_REPITEN: readonly GastoQueSeRepite[] = [
  { clave: 'renta', concepto: 'Renta del local', categoria: 'Local', centavos: pesos(28_000), cada: { tipo: 'mes', dia: 1 } },
  { clave: 'luz', concepto: 'Luz', categoria: 'Servicios', centavos: pesos(6_480), cada: { tipo: 'mes', dia: 18 } },
  { clave: 'agua', concepto: 'Agua', categoria: 'Servicios', centavos: pesos(890), cada: { tipo: 'mes', dia: 10 } },
  { clave: 'internet', concepto: 'Internet y teléfono', categoria: 'Servicios', centavos: pesos(749), cada: { tipo: 'mes', dia: 22 } },
  { clave: 'gas', concepto: 'Gas', categoria: 'Servicios', centavos: pesos(2_350), cada: { tipo: 'semana', dia: 3 } },
  { clave: 'nomina', concepto: 'Nómina de la semana', categoria: 'Personal', centavos: pesos(15_800), cada: { tipo: 'semana', dia: 6 } },
];

export interface GastoSuelto {
  /** Cuántos días antes de la expo. */
  readonly hace: number;
  readonly hora: string;
  readonly concepto: string;
  readonly categoria: Categoria;
  readonly centavos: number;
  readonly forma: 'efectivo' | 'tarjeta' | 'de_su_bolsa';
}
export const GASTOS_SUELTOS: readonly GastoSuelto[] = [
  { hace: 19, hora: '16:10', concepto: 'Hielo', categoria: 'Insumos menores', centavos: pesos(240), forma: 'efectivo' },
  { hace: 16, hora: '11:30', concepto: 'Servilletas y jabón', categoria: 'Limpieza', centavos: pesos(1_180), forma: 'tarjeta' },
  { hace: 13, hora: '17:05', concepto: 'Hielo', categoria: 'Insumos menores', centavos: pesos(240), forma: 'efectivo' },
  { hace: 11, hora: '12:20', concepto: 'Arreglo de la licuadora', categoria: 'Mantenimiento', centavos: pesos(850), forma: 'de_su_bolsa' },
  { hace: 8, hora: '16:40', concepto: 'Carbón y leña', categoria: 'Insumos menores', centavos: pesos(620), forma: 'efectivo' },
  { hace: 6, hora: '16:25', concepto: 'Hielo', categoria: 'Insumos menores', centavos: pesos(240), forma: 'efectivo' },
  { hace: 4, hora: '11:15', concepto: 'Cloro, fibras y bolsas', categoria: 'Limpieza', centavos: pesos(735), forma: 'tarjeta' },
  { hace: 2, hora: '17:20', concepto: 'Flores para las mesas', categoria: 'Insumos menores', centavos: pesos(360), forma: 'efectivo' },
  { hace: 0, hora: '10:05', concepto: 'Hielo', categoria: 'Insumos menores', centavos: pesos(240), forma: 'efectivo' },
];

/** En la mañana de la expo: la nota que vence primero, entera, y a otro proveedor la mitad de la más grande. */
export const PAGOS_DE_LA_EXPO = { entera: '09:20', abono: '09:35' } as const;

// ── Lo que se pierde y lo que se cuenta ─────────────────────────────────────

export interface LoQueSeTiro {
  readonly hace: number;
  readonly hora: string;
  readonly que: { readonly tipo: 'platillo'; readonly nombre: string } | { readonly tipo: 'insumo'; readonly clave: ClaveDeInsumo };
  readonly cantidad: string;
  /** De `motivos_merma`. */
  readonly motivo: string;
  readonly nota: string | null;
}
export const LO_QUE_SE_TIRO: readonly LoQueSeTiro[] = [
  { hace: 18, hora: '15:20', que: { tipo: 'platillo', nombre: 'Rib eye a la leña, 400 g' }, cantidad: '1', motivo: 'platillo_rehecho', nota: 'Lo regresaron de la mesa 4' },
  { hace: 14, hora: '11:10', que: { tipo: 'insumo', clave: 'camaron' }, cantidad: '350', motivo: 'caducado', nota: null },
  { hace: 10, hora: '21:15', que: { tipo: 'platillo', nombre: 'Flan de cajeta ahumada' }, cantidad: '2', motivo: 'roto', nota: 'Se cayó la charola' },
  { hace: 7, hora: '10:40', que: { tipo: 'insumo', clave: 'aguacate' }, cantidad: '900', motivo: 'dañado', nota: 'Venían golpeados' },
  { hace: 3, hora: '14:50', que: { tipo: 'platillo', nombre: 'Tostada de atún' }, cantidad: '1', motivo: 'platillo_rehecho', nota: 'Era sin mayonesa' },
  { hace: 1, hora: '10:30', que: { tipo: 'insumo', clave: 'jitomate' }, cantidad: '700', motivo: 'caducado', nota: null },
  { hace: 0, hora: '09:05', que: { tipo: 'insumo', clave: 'hierbabuena' }, cantidad: '90', motivo: 'caducado', nota: 'Amaneció marchita' },
];

/** La comida del equipo. */
export const COMIDA_DEL_PERSONAL = { platillo: 'Medio pollo al carbón', cuantos: '3', hora: '17:45', dias: [3, 7] } as const;

/** Dos conteos: uno a media historia, que cuadra, y el de la víspera, con dos faltantes ya explicados. */
export const CONTEOS = {
  primero: { hace: 9, hora: '22:42', insumos: ['arrachera', 'ribeye', 'camaron', 'atun', 'oaxaca', 'mezcal', 'cerveza', 'cajeta'] },
  vispera: {
    hace: 1,
    hora: '22:43',
    insumos: ['arrachera', 'ribeye', 'oaxaca'],
    faltan: [
      { insumo: 'mezcal', faltan: 180, motivo: 'roto' },
      // Todo lo que decía haber: se acabó, y el flan se queda sin su cajeta.
      { insumo: 'cajeta', faltan: null, motivo: 'caducado' },
    ],
  },
} as const;

/** Lo que amanece con poco el día de la expo, para que haya qué pedir; y lo que ya no hay. */
export const POR_ACABARSE = ['camaron', 'aguacate', 'cerveza'] as const;
export const SE_ACABO = { insumo: 'cajeta', platillo: 'Flan de cajeta ahumada' } as const;

// ── La tarjeta de cliente frecuente ─────────────────────────────────────────

/** Se llaman igual que su platillo: si no dicen uno de la carta, cualquiera se puede regalar sin permiso. */
const CAFE = { id: 'cafe', nombre: 'Café de olla', costo: 1_400 };
/** Uno que sí haya el día de la expo: `SE_ACABO` no puede ser. */
const MEZCAL = { id: 'mezcal', nombre: 'Mezcal espadín', costo: 2_600 };

export const PROGRAMA: ProgramaDeTarjeta = {
  ...DE_FABRICA,
  encendido: true,
  visitas: { ...DE_FABRICA.visitas, premios: [{ ...CAFE, en: 4 }, { ...MEZCAL, en: DE_FABRICA.visitas.cuantas }] },
  puntos: { ...DE_FABRICA.puntos, premios: [{ ...CAFE, en: 80 }, { ...MEZCAL, en: 150 }] },
};

// ── La gente ────────────────────────────────────────────────────────────────

export interface Cliente {
  readonly nombre: string;
  readonly telefono: string | null;
  readonly nota: string | null;
  /** Cuántos días antes de la expo vino cada vez. La primera es cuando se le dio de alta. */
  readonly vino: readonly number[];
  /** Tiene su tarjeta de cliente frecuente, y cada visita le suma. */
  readonly conTarjeta: boolean;
  /** El premio que ya ganó lo usó en una visita después. */
  readonly canjeo?: true;
  /** Cuántos vienen, al menos. */
  readonly son?: number;
  /** Lo que nunca pide, para que su cuenta diga lo mismo que su nota. */
  readonly evita?: readonly string[];
}

export const CLIENTES: readonly Cliente[] = [
  // Le falta una visita para su mezcal: se lo puede ganar en la expo.
  { nombre: 'Mariana Solís', telefono: '200 000 0201', nota: 'Mesa junto a la ventana.', vino: [20, 17, 14, 11, 8, 5, 2], conTarjeta: true, canjeo: true },
  // Ya ganó su café de olla y no lo ha pedido.
  { nombre: 'Rodrigo Peña', telefono: '200 000 0202', nota: null, vino: [18, 13, 9, 4], conTarjeta: true },
  { nombre: 'Fernanda Ruelas', telefono: '200 000 0203', nota: 'Alérgica a los mariscos.', vino: [16, 10, 3], conTarjeta: true, evita: ['Aguachile negro de camarón', 'Tostada de atún'] },
  { nombre: 'Óscar Villaseñor', telefono: '200 000 0204', nota: null, vino: [12, 6], conTarjeta: true },
  { nombre: 'Lucía Armenta', telefono: '200 000 0205', nota: 'Pide factura.', vino: [19, 15, 7, 1], conTarjeta: false },
  { nombre: 'Héctor Zamudio', telefono: '200 000 0206', nota: null, vino: [14, 5], conTarjeta: false },
  { nombre: 'Familia Bojórquez', telefono: '200 000 0207', nota: 'Vienen seis, con dos niños.', vino: [20, 13, 6], conTarjeta: false, son: 5 },
  { nombre: 'Julieta Carmona', telefono: '200 000 0208', nota: null, vino: [9], conTarjeta: false },
  { nombre: 'Tomás Iriarte', telefono: null, nota: 'La carne, siempre bien cocida.', vino: [17, 8, 2], conTarjeta: false },
  { nombre: 'Renata Quiroga', telefono: '200 000 0210', nota: null, vino: [4], conTarjeta: false },
];

export interface ReservaInventada {
  /** 0 es el día de la expo; 1, el siguiente. */
  readonly enDias: 0 | 1;
  readonly hora: string;
  readonly personas: number;
  readonly nombre: string;
  readonly telefono: string;
  readonly respuestas: { readonly ocasion?: string; readonly nota?: string };
}
export const RESERVAS: readonly ReservaInventada[] = [
  { enDias: 0, hora: '14:00', personas: 4, nombre: 'Daniela Monroy', telefono: '200 000 0301', respuestas: {} },
  { enDias: 0, hora: '15:30', personas: 2, nombre: 'Iván Cordero', telefono: '200 000 0302', respuestas: { nota: 'Una silla alta, por favor' } },
  { enDias: 0, hora: '20:00', personas: 6, nombre: 'Patricia Landeros', telefono: '200 000 0303', respuestas: { ocasion: 'Cumpleaños' } },
  { enDias: 0, hora: '21:00', personas: 2, nombre: 'Samuel Ochoa', telefono: '200 000 0304', respuestas: { ocasion: 'Aniversario' } },
  { enDias: 1, hora: '14:30', personas: 5, nombre: 'Carla Benítez', telefono: '200 000 0305', respuestas: {} },
  { enDias: 1, hora: '20:30', personas: 4, nombre: 'Mariana Solís', telefono: '200 000 0201', respuestas: { nota: 'La mesa de la ventana, si se puede' } },
  { enDias: 1, hora: '21:00', personas: 3, nombre: 'Gabriel Nájera', telefono: '200 000 0306', respuestas: {} },
];
