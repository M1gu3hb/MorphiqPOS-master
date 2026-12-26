import { CODIGOS_ERROR, ErrorDominio, type VentaEntera } from '@morphiqpos/contracts';
import { repoVentaEntera } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { faltaContarACiegas } from '../caja/corte.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { ventaEntera } from './venta-entera.ts';
import { alcanceDe } from './ver-ventas.ts';

/** Lo que ya entró a la caja: abriéndolas una por una se suma lo que debe haber. */
const COBRADAS: readonly VentaEntera['venta']['estado'][] = ['cobrada', 'parte', 'devuelta'];

/** A quien le falta contar a ciegas no se le dice cuánto fue una venta, salvo que la haya abierto. */
export async function exigirQueLaAbra(ctx: Contexto, ajustes: Ajustes, { venta }: VentaEntera): Promise<void> {
  const { tx, ambito } = ctx;
  if (!COBRADAS.includes(venta.estado) || !(await faltaContarACiegas(ctx, ajustes))) return;
  const { organizacionId, identidadId } = ambito;
  if (await repoVentaEntera.yaLaAbrio(tx, { organizacionId, identidadId, cuentaId: venta.cuentaId })) return;
  throw new ErrorDominio(CODIGOS_ERROR.VENTA_POR_ABRIR, 'Cuánto fue se ve al contar la caja. Si la abres antes, queda anotado.');
}

/** Ver cuánto fue antes de contar, para devolverla o imprimirla otra vez. Queda anotado quién la abrió. */
export const abrirVenta = definirComando({
  nombre: 'ventas.abrir',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId }): Promise<VentaEntera> => {
    const ajustes = await leerAjustes(ctx.tx, ctx.ambito.organizacionId, ctx.ahora);
    const entera = await ventaEntera(ctx, cuentaId, ajustes, alcanceDe(ctx.ambito.rol));
    ctx.auditar({ entidadId: cuentaId, payload: { sinContar: await faltaContarACiegas(ctx, ajustes) } });
    return entera;
  },
});
