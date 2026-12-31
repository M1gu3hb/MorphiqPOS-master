import type { ClienteEnLista } from '@morphiqpos/contracts';

import { abrirCaja } from '../caja/abrir.ts';
import { ponerCliente } from '../clientes/en-la-cuenta.ts';
import { verCliente, verClientes } from '../clientes/ver.ts';
import { anadirCliente } from '../clientes/cambiar.ts';
import { cobrar } from '../venta/cobrar.ts';
import { atender } from './atender.ts';
import type { Quien, Servicio } from './servicio.ts';

/** Clientes de prueba: darlos de alta, que vengan y paguen, y ver qué quedó de ellos. */
export function losClientes(s: Servicio) {
  const cajero = s.como('Cajero', { aparato: 'caja' });
  let abierta = false;
  return {
    alta: async (nombre: string, telefono: string | null = null, nota: string | null = null) =>
      (await s.como('Gerente').hace(anadirCliente, { nombre, telefono, nota })).cliente,
    /** Viene, consume a su nombre y paga en efectivo. Contesta la cuenta. */
    viene: async (cliente: string | null, pedido: Parameters<typeof atender>[2], mesa = 1, propinaCentavos = 0) => {
      if (!abierta) await cajero.hace(abrirCaja, { fondoCentavos: 0 });
      abierta = true;
      const { id: cuentaId, totalCentavos } = await atender(s, mesa, pedido);
      if (cliente !== null) await cajero.hace(ponerCliente, { cuentaId, clienteId: cliente });
      const pago = { metodo: 'efectivo' as const, montoCentavos: totalCentavos, propinaCentavos };
      await cajero.hace(cobrar, { cuentaId, totalCentavos, pagos: [pago] });
      return cuentaId;
    },
    lista: async (busca = '', quien: Quien = 'Gerente'): Promise<readonly ClienteEnLista[]> =>
      (await s.como(quien).hace(verClientes, { busca })).clientes,
    ficha: (cliente: string, quien: Quien = 'Gerente') => s.como(quien).hace(verCliente, { cliente }),
  };
}
