import type { repoRenglones } from '@morphiqpos/data';
import { redondear } from '@morphiqpos/domain/dinero';

import { precioConOpciones } from './opciones.ts';

export type LoQueVale = Pick<
  repoRenglones.ContenidoDelRenglon,
  'medida' | 'peso' | 'elegidas' | 'precioCentavos' | 'costoCentavos'
>;
type Renglon = Pick<
  repoRenglones.Renglon,
  'nombre' | 'medida' | 'opciones' | 'precioCentavos' | 'precioPorUnidadCentavos'
>;

const EN_UN_KILO = 1000n;

const deTodas = (elegidas: LoQueVale['elegidas']) => elegidas.flatMap((grupo) => grupo.opciones);
const menos = (precio: bigint, elegidas: LoQueVale['elegidas']): bigint =>
  deTodas(elegidas).reduce((queda, { precioCentavos }) => queda - BigInt(precioCentavos), precio);

/**
 * Con algo ya pagado, lo pedido conserva su precio aunque la carta haya cambiado: sólo se suma o se resta lo que se
 * cambió. Otra medida, o un extra que no traía, sí van al precio de hoy; los extras que ya traía, nunca.
 */
export function conLoPactado(renglon: Renglon, hoy: LoQueVale): LoQueVale {
  const traia = renglon.opciones ?? [];
  const elegidas = hoy.elegidas.map((grupo) => ({
    ...grupo,
    opciones: grupo.opciones.map((opcion) => deTodas(traia).find(({ id }) => id === opcion.id) ?? opcion),
  }));
  const queda = (base: bigint) =>
    precioConOpciones({ nombre: renglon.nombre, precioCentavos: base }, elegidas);
  if ((renglon.medida?.id ?? null) !== (hoy.medida?.id ?? null)) {
    return { ...hoy, elegidas, precioCentavos: queda(menos(hoy.precioCentavos, hoy.elegidas)) };
  }
  const elKilo = renglon.precioPorUnidadCentavos;
  const peso = hoy.peso && { ...hoy.peso, precioCentavos: elKilo ?? hoy.peso.precioCentavos };
  const base =
    peso === null
      ? menos(renglon.precioCentavos, traia)
      : redondear(peso.precioCentavos * BigInt(peso.cuanto), EN_UN_KILO);
  return { ...hoy, peso, elegidas, precioCentavos: queda(base) };
}
