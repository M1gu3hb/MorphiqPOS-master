import type { Frases } from '../frase.ts';
import { conSigno, junto } from '../frase.ts';
import { dinero, numero, texto } from '../leer-rastro.ts';

/** Lo que se cambia del modo automático. Sólo pasa en los negocios de demostración. */

const ajuste = (que: string, dice: string) => ({ familia: 'ajuste', que, dice }) as const;

export const FRASES_DE_LA_DEMOSTRACION: Frases = {
  'demostracion.ritmo': ({ p }) =>
    ajuste('demostracion', texto(p, 'ritmo') === 'real' ? 'puso el modo automático a ritmo real' : 'puso el modo automático a ritmo de demostración'),
  'demostracion.reiniciar': ({ p }) => {
    const ventas = numero(p, 'ventas') ?? 0;
    return {
      ...ajuste('demostracion', 'reinició las ventas'),
      detalle: junto(`Se fueron ${String(ventas)} ${ventas === 1 ? 'venta' : 'ventas'}`, conSigno(dinero(p, 'dineroCentavos'))),
    };
  },
  'demostracion.cambiar': ({ p }) =>
    ajuste('demostracion', texto(p, 'lado') === 'viva' ? 'prendió el modo automático' : 'apagó el modo automático'),
};
