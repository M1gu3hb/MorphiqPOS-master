import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoCocina, type repoCuentas } from '@morphiqpos/data';
import {
  avanzarPlatillo,
  cuentaAbierta,
  estadoAlTerminar,
  regresarPlatillo,
  type EstadoDePlatillo,
} from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DE_LA_COCINA } from '../mesas/roles.ts';
import { exigirQueSePuedaEntregar } from '../para-llevar/reglas.ts';
import { ponerAlDia } from './al-dia.ts';

export interface PlatillosMovidos {
  readonly cuentaId: string;
  readonly platillos: readonly { readonly id: string; readonly estado: EstadoDePlatillo }[];
}

/** Lee los platillos pedidos, les aplica una regla y guarda los que cambian. */
async function mover(
  ctx: Contexto,
  entrada: { readonly cuentaId: string; readonly platillos: readonly string[] },
  regla: (desde: EstadoDePlatillo, cuenta: repoCuentas.CuentaApartada) => EstadoDePlatillo,
): Promise<PlatillosMovidos> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const { cuentaId } = entrada;
  const { cuenta, mesas } = await apartarCuenta(ctx, cuentaId);
  const todos = await repoCocina.platillosDeLaCuenta(tx, organizacionId, cuentaId);
  const movidos = [...new Set(entrada.platillos)].map((platilloId) => {
    const platillo = todos.find((uno) => uno.id === platilloId);
    if (platillo === undefined) {
      throw new ErrorDominio(
        CODIGOS_ERROR.COMANDA_NO_ENCONTRADA,
        'Ese platillo ya no está en la comanda.',
      );
    }
    return { id: platillo.id, desde: platillo.estado, estado: regla(platillo.estado, cuenta) };
  });
  const cambian = movidos.filter((uno) => uno.estado !== uno.desde);
  for (const estado of new Set(cambian.map((uno) => uno.estado))) {
    const ids = cambian.filter((uno) => uno.estado === estado).map((uno) => uno.id);
    await repoCocina.escribirPlatillos(tx, organizacionId, ids, estado, ahora);
  }
  if (cambian.length > 0) await ponerAlDia(ctx, cuentaId, mesas);
  ctx.auditar({ entidadId: cuentaId, payload: { cambian } });
  return { cuentaId, platillos: movidos.map(({ id: suyo, estado }) => ({ id: suyo, estado })) };
}

const platillos = z.array(id).min(1).max(200);

/** Adelanta platillos: se empiezan, salen o se sirven. Un toque repetido no los regresa. */
export const moverPlatillos = definirComando({
  nombre: 'cocina.mover',
  entidad: 'orden',
  escribe: true,
  roles: DE_LA_COCINA,
  modulo: 'cocina',
  sucursal: { cuentaId: 'ordenes', 'platillos[]': 'comanda_items' },
  entrada: z.object({
    cuentaId: id,
    platillos,
    hacia: z.enum(['en_preparacion', 'listo', 'entregado']),
  }),
  ejecutar: async (ctx: Contexto, entrada) =>
    mover(ctx, entrada, (desde, cuenta) => {
      const estado = avanzarPlatillo(desde, entrada.hacia);
      if (estado === 'entregado') exigirQueSePuedaEntregar(cuenta);
      if (estado !== 'listo' || desde === 'listo') return estado;
      return estadoAlTerminar({
        cobrada: !cuentaAbierta(cuenta.estado) && cuenta.estado !== 'parcialmente_pagada',
        paraLlevar: cuenta.mesaId === null,
      });
    }),
});

/** Regresa platillos a la cocina: salieron por error o la mesa los devolvió. */
export const regresarPlatillos = definirComando({
  nombre: 'cocina.regresar',
  entidad: 'orden',
  escribe: true,
  roles: DE_LA_COCINA,
  modulo: 'cocina',
  sucursal: { cuentaId: 'ordenes', 'platillos[]': 'comanda_items' },
  entrada: z.object({ cuentaId: id, platillos }),
  ejecutar: async (ctx: Contexto, entrada) =>
    mover(ctx, entrada, (desde, cuenta) => regresarPlatillo(desde, cuentaAbierta(cuenta.estado))),
});
