import { CODIGOS_ERROR, ErrorDominio, type PorReiniciar, type VentasReiniciadas } from '@morphiqpos/contracts';
import { repoDatos, repoDemostracion } from '@morphiqpos/data';
import { z } from 'zod';

import { DE_ADMINISTRACION, primerosFolios } from '../../datos/ver.ts';
import { definirComando } from '../../definicion.ts';
import { aNumero } from '../../entradas.ts';
import { exigirPermiso } from '../../identidad/gerencia.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { codigoDe } from '../../observabilidad.ts';
import { apartarLaPareja, exigirDemostracion } from './candado.ts';

/** Reiniciar ventas: primero dice qué se va y qué se queda; luego, confirmado y con el PIN de gerencia, lo hace. */

/** Con lo que la base se niega: con la pareja apartada, sólo si alguien anotó desde cuándo vende de verdad. */
const LA_BASE_DIJO_QUE_NO = 'MP566';

const COMUN = { entidad: 'demostracion', roles: DE_ADMINISTRACION } as const;

export const verPorReiniciar = definirComando({
  ...COMUN,
  nombre: 'demostracion.por_reiniciar',
  escribe: false,
  entrada: z.object({}),
  ejecutar: async (ctx: Contexto): Promise<PorReiniciar> => {
    const { esViva } = await exigirDemostracion(ctx);
    const { ventas, dineroCentavos, abiertas, cortes, carta, mesas, equipo } = await repoDemostracion.loVendido(
      ctx.tx,
      ctx.ambito.organizacionId,
    );
    const lado = esViva ? 'viva' : 'mano';
    return { lado, ventas, dineroCentavos: aNumero(dineroCentavos), abiertas, cortes, seQueda: { carta, mesas, equipo } };
  },
});

/**
 * Sólo el negocio donde se está: su pareja se queda como estaba. Lleva el PIN de gerencia cada vez, aunque quien lo pida sea la
 * dueña: no se deshace. `lado`: de cuál de los dos eran las ventas que se contaron antes de confirmar. Otra pestaña del mismo
 * aparato pudo cambiarse al otro, y la sesión es la misma.
 */
export const reiniciarVentas = definirComando({
  ...COMUN,
  nombre: 'demostracion.reiniciar',
  escribe: true,
  pideGerencia: true,
  entrada: z.object({ confirmo: z.literal(true), lado: z.enum(['viva', 'mano']) }),
  ejecutar: async (ctx: Contexto, { lado }): Promise<VentasReiniciadas> => {
    const { tx, ahora } = ctx;
    const { organizacionId } = ctx.ambito;
    // Primero la marcha: una vuelta que venga en camino espera, y luego sigue desde cero.
    const { esViva } = await apartarLaPareja(ctx);
    exigirPermiso(ctx, 'con_pin');
    if (esViva !== (lado === 'viva')) {
      throw new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_CONFLICTO, 'Este aparato ya está en el otro negocio. Vuelve a ver qué se borra.');
    }
    const { ventas, dineroCentavos } = await repoDemostracion.loVendido(tx, organizacionId);
    const { valores } = await repoDatos.leerNegocio(tx, organizacionId);
    const { cuenta: primeraCuenta, corte: primerCorte } = primerosFolios(valores);
    await repoDemostracion.reiniciar(tx, organizacionId, { ahora, primeraCuenta, primerCorte }).catch((error: unknown) => {
      if (codigoDe(error) !== LA_BASE_DIJO_QUE_NO) throw error;
      throw new ErrorDominio(CODIGOS_ERROR.MANTENIMIENTO_NO_CONFIRMADO, 'Este negocio ya vende de verdad. Lo vendido ya no se borra.');
    });
    // Queda en ceros: lo de antes no se vuelve a rellenar, sólo lo que venga.
    if (esViva) await repoDemostracion.escribirMarcha(tx, organizacionId, { hecho_hasta: ahora, siguiente_en: null, llega_en: null });
    ctx.auditar({ entidadId: organizacionId, payload: { ventas, dineroCentavos: String(dineroCentavos) } });
    return { ventas, dineroCentavos: aNumero(dineroCentavos) };
  },
});
