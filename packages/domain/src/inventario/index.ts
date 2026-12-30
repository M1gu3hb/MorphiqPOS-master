/**
 * inventario/ — el único lugar donde se operan cantidades, costos y conversiones del almacén.
 *
 * Lo usan el motor y la pantalla: si la receta dice «alcanza para 14», los dos dicen 14.
 */
export { aBase, enPalabras, parteDe, POR_CUANTO, sumaDe, veces, type Cantidad, type Unidad, type UnidadEscrita } from './cantidad.ts';

export { costoPor, costoTrasComprar, margenPb, precioParaMargen, valorDe, type CostoExacto } from './costo.ts';

export {
  alcanzaPara,
  cabeDentro,
  costoDe,
  costoDePreparacion,
  costoDeRenglon,
  costoDeUno,
  daLaVuelta,
  gastaDe,
  gastaPreparacion,
  gastaUno,
  losQueUsan,
  sinCosto,
  type Alcance,
  type ComoSePide,
  type Insumo,
  type Libro,
  type Preparacion,
  type Renglon,
} from './receta.ts';

export { cuantasComprar, diasQueAlcanza, minimoDe, nivelDe, type Nivel, type Ritmo } from './nivel.ts';

export { buscar, entender, type Entendido } from './entender.ts';
