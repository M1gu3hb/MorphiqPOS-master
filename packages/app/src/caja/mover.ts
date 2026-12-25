import { CODIGOS_ERROR, ErrorDominio, type CajaEnPantalla } from '@morphiqpos/contracts';
import { repoCajas, repoPropinas } from '@morphiqpos/data';
import {
  billetesDe,
  deshacerMovimiento as contrario,
  exigirCajaAbierta,
  permisoParaDeshacer,
  permisoParaMover,
  prepararEntregaDePropina,
  prepararMovimiento,
  sacadoSinPin,
  type Billetes,
  type MovimientoDeCaja,
  type ReglasDeSalida,
} from '@morphiqpos/domain/caja';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { TOPE_CENTAVOS, id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';
import { siSeAnota, sinLoQueNoSeAnota } from './billetes.ts';
import { cajaEnPantalla, comoMovimiento, corteDe } from './corte.ts';
import { apartarCaja, comoCajaDelTurno, exigirCaja } from './elegir.ts';
import { billetesEntrada } from './entradas.ts';

/** La caja abierta donde se va a mover dinero, de uno en uno: nadie más saca mientras se hace la cuenta. */
export async function cajaPorMover(ctx: Contexto, ajustes: Ajustes, cajaId: string | undefined) {
  const caja = await apartarCaja(ctx, ajustes, sucursalDe(ctx.ambito), cajaId, 'mover');
  exigirCajaAbierta(caja && comoCajaDelTurno(caja));
  return exigirCaja(caja);
}

async function anotar(
  ctx: Contexto,
  caja: repoCajas.CajaGuardada,
  ajustes: Ajustes,
  movimiento: MovimientoDeCaja,
  { deshaceId = null, billetes = null, ...rastro }: {
    readonly deshaceId?: string | null;
    readonly billetes?: Billetes | null;
    readonly entrada?: unknown;
  },
): Promise<CajaEnPantalla> {
  const { tx, ambito, autoriza, ahora } = ctx;
  const movimientoId = await repoCajas.anotarMovimiento(tx, {
    ...movimiento,
    organizacionId: ambito.organizacionId,
    cajaId: caja.id,
    empleadoId: ambito.empleoId,
    autorizaId: autoriza?.empleoId ?? null,
    deshaceId,
    billetes,
    ahora,
  });
  if (deshaceId !== null) {
    await repoPropinas.volverADeber(tx, ambito.organizacionId, deshaceId);
  } else if (movimiento.tipo === 'propina_entregada') {
    await repoPropinas.apuntarEntrega(
      tx,
      { organizacionId: ambito.organizacionId, sucursalId: caja.sucursalId },
      { movimientoId, montoCentavos: -movimiento.montoCentavos, ahora },
    );
  }
  ctx.auditar({
    entidadId: caja.id,
    payload: {
      movimientoId,
      tipo: movimiento.tipo,
      montoCentavos: String(movimiento.montoCentavos),
      motivo: movimiento.motivo,
      deshaceId,
      ...rastro,
    },
  });
  return cajaEnPantalla(ctx, caja, ajustes);
}

/** Lo que el negocio decidió sobre el dinero que sale, y lo que esta caja ya sacó sola. */
export async function deSalida(ctx: Contexto, { reglas }: Ajustes, cajaId: string): Promise<ReglasDeSalida> {
  const movimientos = await repoCajas.movimientosDe(ctx.tx, ctx.ambito.organizacionId, cajaId);
  return {
    retiroConPinDesde: reglas.retiroCentavos === null ? null : BigInt(reglas.retiroCentavos),
    sacadoSinPin: sacadoSinPin(movimientos, reglas.pagan),
    pagaProveedores: reglas.pagan,
  };
}

/** Efectivo que entra o sale sin ser una venta. */
export const moverCaja = definirComando({
  nombre: 'caja.mover',
  entidad: 'sesion_caja',
  escribe: true,
  roles: DE_LA_CAJA,
  pideGerencia: true,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({
    cajaId: id.optional(),
    tipo: z.enum(['retiro', 'gasto', 'propina_entregada', 'deposito', 'entrada_cambio', 'ajuste']),
    /** El signo lo pone el tipo; sólo el ajuste puede ir en negativo. */
    montoCentavos: z.number().int().min(-TOPE_CENTAVOS).max(TOPE_CENTAVOS),
    /** La entrega de propina lleva el suyo. */
    motivo: z.string().trim().max(200).default(''),
    /** Con cuáles, si el negocio los anota: lo que entra menos lo que sale es ese dinero. */
    billetes: billetesEntrada,
  }),
  ejecutar: async (ctx: Contexto, entrada) => {
    const { cajaId, tipo, montoCentavos, motivo } = entrada;
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, rol } = ambito;
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    // Dos cajas no entregan la misma propina: la segunda espera y ve lo que quedó.
    if (tipo === 'propina_entregada') {
      await repoPropinas.apartarPropinas(tx, organizacionId, { sucursalId: sucursalDe(ambito) });
    }
    const caja = await cajaPorMover(ctx, ajustes, cajaId);
    // Con la caja ya apartada: dos retiros a la vez no se brincan el límite.
    const salida = await deSalida(ctx, ajustes, caja.id);
    exigirPermiso(ctx, permisoParaMover(rol, tipo, BigInt(montoCentavos), salida));
    const { esperadoCentavos } = await corteDe(ctx, caja);
    const movimiento =
      tipo === 'propina_entregada'
        ? prepararEntregaDePropina(
            montoCentavos,
            await repoPropinas.propinaDe(tx, organizacionId, caja.sucursalId),
            esperadoCentavos,
          )
        : prepararMovimiento({ tipo, montoCentavos, motivo }, esperadoCentavos);
    return anotar(ctx, caja, ajustes, movimiento, {
      billetes: billetesDe(siSeAnota(ajustes, entrada.billetes), movimiento.montoCentavos),
      ...sinLoQueNoSeAnota(ajustes, entrada),
    });
  },
});

/** Deshace un movimiento anotando el contrario, mientras su caja siga abierta. */
export const deshacerMovimiento = definirComando({
  nombre: 'caja.deshacer',
  entidad: 'sesion_caja',
  escribe: true,
  roles: DE_LA_CAJA,
  pideGerencia: true,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({ cajaId: id, movimientoId: id }),
  ejecutar: async (ctx: Contexto, { cajaId, movimientoId }) => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, rol } = ambito;
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    // Puede ser una propina que se entregó, y otra caja puede estar cancelando su cobro.
    await repoPropinas.apartarPropinas(tx, organizacionId, { sucursalId: sucursalDe(ambito) });
    const caja = await cajaPorMover(ctx, ajustes, cajaId);
    const movimientos = await repoCajas.movimientosDe(tx, organizacionId, caja.id);
    const suyo = movimientos.find((uno) => uno.id === movimientoId);
    if (suyo === undefined) {
      throw new ErrorDominio(
        CODIGOS_ERROR.MOVIMIENTO_NO_PERMITIDO,
        'Ese movimiento no es de esta caja.',
      );
    }
    if (suyo.esPropinaDelViejo) {
      throw new ErrorDominio(
        CODIGOS_ERROR.MOVIMIENTO_NO_PERMITIDO,
        'Esa propina se entregó en el sistema anterior: corrígela allá.',
      );
    }
    if (suyo.esDeUnaNota) {
      throw new ErrorDominio(
        CODIGOS_ERROR.MOVIMIENTO_NO_PERMITIDO,
        'Ese dinero es de una nota: se corrige en Compras y gastos, y la caja se arregla sola.',
      );
    }
    const { esperadoCentavos } = await corteDe(ctx, caja);
    // Primero si se puede: nadie va por un PIN para enterarse de que ya se había deshecho.
    const movimiento = contrario(comoMovimiento(suyo), suyo.deshecho, esperadoCentavos);
    exigirPermiso(ctx, permisoParaDeshacer(rol, suyo.tipo));
    return anotar(ctx, caja, ajustes, movimiento, { deshaceId: suyo.id });
  },
});
