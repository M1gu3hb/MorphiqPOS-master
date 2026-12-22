import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { exigirMotivo } from '../motivo.ts';
import { comoEstaLaMesa, type MesaDeSala } from './reserva.ts';

/**
 * Sacar de servicio una mesa que no se puede usar: libre o por limpiar, nunca con gente ni con una
 * reserva encima. Devuelve el motivo con que queda; si ya estaba fuera, el que tenía.
 *
 * Se queda fuera hasta que alguien la regrese, aunque cambie el día, y vuelve libre.
 */
export function sacarDeServicio(mesa: MesaDeSala, motivo: string, hoy: string): string {
  if (mesa.fuera !== null) return mesa.fuera;
  const como = comoEstaLaMesa(mesa, hoy);
  if (como !== 'libre' && como !== 'limpieza') {
    throw new ErrorDominio(
      CODIGOS_ERROR.MESA_NO_DISPONIBLE,
      como === 'reservada'
        ? 'Esa mesa está reservada: pasa la reserva a otra mesa o cancélala.'
        : 'Esa mesa tiene gente: cóbrala o cámbiala de mesa primero.',
      { estado: como },
    );
  }
  return exigirMotivo(motivo, 'Di por qué no se puede usar.');
}
