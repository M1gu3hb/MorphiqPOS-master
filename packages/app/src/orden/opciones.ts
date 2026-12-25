import { CODIGOS_ERROR, ErrorDominio, type OpcionesElegidas } from '@morphiqpos/contracts';
import type { repoCarta } from '@morphiqpos/data';

const noVale = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.OPCION_NO_VALIDA, mensaje);

/** Lo elegido, ordenado como en la carta y con su precio de hoy. Lanza si falta algo o sobra. */
export function elegirOpciones(
  platillo: Pick<repoCarta.PlatilloDeCarta, 'nombre' | 'grupos'>,
  pedidas: readonly string[],
): readonly OpcionesElegidas[] {
  const deLaCarta = new Set(platillo.grupos.flatMap((g) => g.opciones.map((o) => o.id)));
  if (new Set(pedidas).size !== pedidas.length || pedidas.some((id) => !deLaCarta.has(id))) {
    throw noVale(`Una opción de ${platillo.nombre} ya no está en la carta. Vuelve a elegirla.`);
  }
  return platillo.grupos.flatMap((grupo) => {
    const opciones = grupo.opciones.filter((opcion) => pedidas.includes(opcion.id));
    const maximo = grupo.tipo === 'unica' ? 1 : (grupo.maximo ?? Infinity);
    // Un grupo mal puesto no puede pedir más de lo que deja elegir.
    const minimo = Math.min(maximo, Math.max(grupo.minimo ?? 0, grupo.obligatorio ? 1 : 0));
    if (opciones.length === 0 && minimo > 0) {
      throw new ErrorDominio(
        CODIGOS_ERROR.OPCION_OBLIGATORIA,
        `Falta elegir ${grupo.nombre} en ${platillo.nombre}.`,
        { grupoId: grupo.id },
      );
    }
    if (opciones.length > 0 && opciones.length < minimo) {
      throw noVale(`En ${grupo.nombre} se eligen ${String(minimo)} o más.`);
    }
    if (opciones.length > maximo) {
      throw noVale(`En ${grupo.nombre} se eligen ${String(maximo)} como máximo.`);
    }
    return opciones.length === 0
      ? []
      : [{ grupoId: grupo.id, grupo: grupo.nombre, opciones }];
  });
}

/** El precio de una pieza con lo que se le puso o se le quitó. */
export function precioConOpciones(
  { nombre, precioCentavos }: Pick<repoCarta.PlatilloDeCarta, 'nombre' | 'precioCentavos'>,
  elegidas: readonly OpcionesElegidas[],
): bigint {
  const cambio = elegidas
    .flatMap((grupo) => grupo.opciones)
    .reduce((suma, opcion) => suma + BigInt(opcion.precioCentavos), 0n);
  const precio = precioCentavos + cambio;
  if (cambio < 0n && precio <= 0n) {
    throw new ErrorDominio(
      CODIGOS_ERROR.OPCION_DEJA_SIN_PRECIO,
      `Con esas opciones, ${nombre} queda sin precio. Avísale a gerencia.`,
    );
  }
  return precio;
}
