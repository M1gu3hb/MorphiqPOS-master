import { MARCAS_DE_PLATILLO, type MarcaDePlatillo } from '@morphiqpos/contracts';

export const esMarca = (texto: string): texto is MarcaDePlatillo =>
  MARCAS_DE_PLATILLO.some((marca) => marca === texto);
