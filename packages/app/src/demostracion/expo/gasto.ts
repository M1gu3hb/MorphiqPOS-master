import { gastaDe } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { definirComando } from '../../definicion.ts';
import { leerLibro } from '../../inventario/libro.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../../mesas/roles.ts';
import { topesDelNegocio } from '../../venta/topes.ts';
import { leerLaCocina } from '../viva/cocinar.ts';
import { INSUMOS, type ClaveDeInsumo } from './almacen-inventado.ts';
import type { Calendario } from './calendario.ts';
import { insumoDe, llaves } from './despensa.ts';
import { COMIDA_DEL_PERSONAL, CONTEOS, LO_QUE_SE_TIRO } from './negocio-inventado.ts';
import type { LoQueSeGasta } from './surtido.ts';
import type { Taller } from './taller.ts';
import { planear, servir, type Salon } from './ventas.ts';

/** Cuánto se va a gastar de cada insumo cada día: lo de las ventas, lo que se tiró, lo que comió el equipo y lo que faltó. */
export async function calcularGasto(taller: Taller, calendario: Calendario, salon: Salon, dias: readonly string[]): Promise<LoQueSeGasta> {
  const { negocio } = taller;
  const mirar = definirComando({
    nombre: 'demostracion.expo_gasto',
    entidad: 'insumo',
    escribe: false,
    roles: DE_LA_DIRECCION,
    entrada: z.object({}),
    ejecutar: async (ctx: Contexto): Promise<ReadonlyMap<string, ReadonlyMap<string, number>>> => {
      const { tx } = ctx;
      const cocina = await leerLaCocina(ctx, negocio.sucursalId, salon.carta);
      const topeDe = await topesDelNegocio(tx, negocio.id, negocio.ajustes.venta);
      const { libro } = await leerLibro(tx, negocio.id, negocio.sucursalId, salon.carta.orden.map(({ id }) => id));
      return new Map(
        dias.map((dia) => {
          const delDia = new Map<string, number>();
          const suma = (insumoId: string, cuanto: number) => delDia.set(insumoId, (delDia.get(insumoId) ?? 0) + cuanto);
          const platillo = (nombre: string, cuantos: number) => {
            const suyo = salon.carta.orden.find((uno) => uno.nombre === nombre);
            if (suyo !== undefined) for (const [insumoId, una] of gastaDe(libro, suyo.id)) suma(insumoId, Number(una) * cuantos);
          };
          for (const cuenta of planear(negocio.id, calendario, salon, dia)) {
            for (const { gasta, cantidad, cancelado } of servir({ quienes: salon.quienes, cocina, topeDe }, cuenta, null)?.renglones ?? []) {
              if (cancelado !== 'pendiente') for (const uno of gasta) suma(uno.insumoId, Number(uno.cantidad) * cantidad);
            }
          }
          const hace = calendario.hace(dia);
          for (const { que, cantidad } of LO_QUE_SE_TIRO.filter((uno) => uno.hace === hace)) {
            if (que.tipo === 'platillo') platillo(que.nombre, Number(cantidad));
            else suma(insumoDe(taller, que.clave), Number(cantidad));
          }
          if (comeElEquipo(calendario, dia)) platillo(COMIDA_DEL_PERSONAL.platillo, Number(COMIDA_DEL_PERSONAL.cuantos));
          for (const { insumo, faltan } of CONTEOS.vispera.hace === hace ? CONTEOS.vispera.faltan : []) suma(insumoDe(taller, insumo), faltan ?? 0);
          return [dia, delDia];
        }),
      );
    },
  });
  const { duena } = negocio.equipo;
  const gastado = await taller.ve(mirar, {}, { quien: duena, en: new Date() });
  const ids = new Map(llaves(INSUMOS).map((clave): [ClaveDeInsumo, string] => [clave, insumoDe(taller, clave)]));
  return (dia, insumo) => gastado.get(dia)?.get(ids.get(insumo) ?? '') ?? 0;
}

export const comeElEquipo = (calendario: Calendario, dia: string): boolean =>
  (COMIDA_DEL_PERSONAL.dias as readonly number[]).includes(calendario.deSemana(dia));
