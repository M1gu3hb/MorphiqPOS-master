import type { CasaDeTarjeta, PremioDeTarjeta } from '@morphiqpos/contracts';
import { repoPlatillos, type repoPublico, type Transaccion } from '@morphiqpos/data';
import { aLaVista, type Programa } from '@morphiqpos/domain/fidelidad';

import { leerCara } from './cara.ts';

/** De quién es la tarjeta, cómo se ve y sus reglas, como las lee un cliente. Los premios, sin lo que cuestan. */
export async function casaDe(
  tx: Transaccion,
  { organizacionId, nombre, direccion, telefono }: repoPublico.NegocioDelEnlace,
  { como, visitas, puntos, fuera, conDescuento, paraLlevar, caduca, guardaDias }: Programa,
): Promise<CasaDeTarjeta> {
  const sinCosto = <T extends { readonly premios: readonly PremioDeTarjeta[] }>(junta: T) => ({
    ...junta,
    premios: junta.premios.map(aLaVista),
  });
  const secciones = fuera.length === 0 ? [] : await repoPlatillos.leerSecciones(tx, organizacionId);
  return {
    negocio: { nombre, domicilio: direccion ?? '', contacto: telefono ?? '' },
    cara: (await leerCara(tx, organizacionId)).cara,
    programa: {
      como, visitas: sinCosto(visitas), puntos: sinCosto(puntos), conDescuento, paraLlevar, caduca, guardaDias,
    },
    noCuenta: secciones.filter(({ id }) => fuera.includes(id)).map((una) => una.nombre),
  };
}
