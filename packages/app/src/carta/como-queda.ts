import type { repoPlatillos } from '@morphiqpos/data';

import { cartaInvalida } from './entradas.ts';
import type { CambioDeFicha } from './platillos.ts';

type Guardado = repoPlatillos.PlatilloGuardado;

/** Se guarda en kilos o litros con cuatro decimales: más fino que una décima no cabe. */
const HASTA_UN_DECIMAL = /^\d+(?:\.\d0*)?$/;

const pesoDe = (antes: Guardado, vende: CambioDeFicha['vende']): Guardado['peso'] => {
  if (vende === undefined) return antes.peso;
  if (vende.tipo === 'pieza') return null;
  const { unidad, minimo, sugeridas } = vende;
  if ([minimo, ...sugeridas].some((una) => !HASTA_UN_DECIMAL.test(una))) {
    throw cartaInvalida(`Lo que se vende por peso lleva un decimal cuando mucho, como 12.5 ${unidad}.`);
  }
  return { unidad, minimo, sugeridas };
};

/** El platillo con el cambio puesto, antes de guardarlo. Con medidas, su precio es el de la primera. */
export function comoQueda(antes: Guardado, cambio: CambioDeFicha): Guardado {
  const nombre = cambio.nombre ?? antes.nombre;
  const peso = pesoDe(antes, cambio.vende);
  const medidas = cambio.medidas ?? antes.medidas;
  const [primera] = medidas;
  if (peso !== null && primera) throw cartaInvalida(`${nombre} se vende por peso o por medidas, no de las dos.`);
  const pedido = cambio.precioCentavos;
  if (primera && pedido !== undefined && pedido !== primera.precioCentavos) {
    throw cartaInvalida(`${nombre} tiene medidas: cambia el precio en cada una.`);
  }
  const precio = primera?.precioCentavos ?? pedido;
  if (precio === undefined && antes.peso?.unidad !== peso?.unidad) {
    throw cartaInvalida(`Di cuánto cuesta ${nombre} vendido así: el precio que tiene es de otra medida.`);
  }
  return {
    ...antes,
    nombre,
    seccionId: cambio.seccionId ?? antes.seccionId,
    grupoIds: cambio.grupoIds ?? antes.grupoIds,
    precioCentavos: precio === undefined ? antes.precioCentavos : BigInt(precio),
    peso,
    medidas,
  };
}

/** A cómo estaba y a cómo quedó. Un kilo no se compara con una pieza, ni con un litro. */
export function preciosQueCambian(antes: Guardado, queda: Guardado): readonly repoPlatillos.PrecioCambiado[] {
  if (antes.peso?.unidad !== queda.peso?.unidad) return [];
  const productoId = antes.id;
  const suyo = { productoId, medidaId: null, antes: antes.precioCentavos, ahora: queda.precioCentavos };
  const deMedidas = queda.medidas.flatMap((una) => {
    const era = antes.medidas.find((otra) => otra.id === una.id);
    if (era === undefined) return [];
    return [{ productoId, medidaId: una.id, antes: BigInt(era.precioCentavos), ahora: BigInt(una.precioCentavos) }];
  });
  return [suyo, ...deMedidas].filter((uno) => uno.antes !== uno.ahora);
}
