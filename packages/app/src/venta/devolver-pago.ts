import { CODIGOS_ERROR, ErrorDominio, type CuentaEnPantalla, type FormaCobrada } from '@morphiqpos/contracts';
import { repoCajas, repoCobros, repoCuentas, repoPropinas } from '@morphiqpos/data';
import {
  cancelarCobro as loQueSeDevuelve,
  exigirCajaDeHoy,
  permisoParaDevolverPago,
  seDevuelveDeUnToque,
} from '@morphiqpos/domain/caja';
import { z } from 'zod';

import { alRegresar, sinLoQueNoSeAnota } from '../caja/billetes.ts';
import { corteDe } from '../caja/corte.ts';
import { exigirQueSeaDeAqui, separarPorCaja } from '../caja/de-su-caja.ts';
import { apartarCaja, comoCajaDelTurno, exigirCaja } from '../caja/elegir.ts';
import { billetesEntrada } from '../caja/entradas.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { anticipoDe } from './anticipo.ts';
import { repartirTrasDevolver, sumaDe } from './recalcular.ts';
import { cuentaEnPantalla } from './ver-cuenta.ts';

/** Lo que se anota si el efectivo se quitó de un toque y nadie escribió por qué. */
const DE_UN_TOQUE = 'Se quitó al cobrar';

const noSeQuita = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, mensaje);
const esForma = (metodo: string): metodo is FormaCobrada =>
  repoCajas.FORMAS.some((forma) => forma === metodo);

/**
 * Devuelve UN pago de una cuenta que se sigue cobrando, con su propina: la cuenta lo vuelve a deber. El efectivo
 * de la caja de este aparato, de un toque. Lo demás lleva a gerencia y un motivo: a la terminal hay que revertirla.
 */
export const devolverPago = definirComando({
  nombre: 'cuenta.devolver_pago',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes', cajaId: 'sesiones_caja' },
  entrada: z.object({
    cuentaId: id,
    pagoId: id,
    motivo: z.string().trim().min(4).max(200).optional(),
    cajaId: id.optional(),
    /** Con cuáles se regresó el efectivo, si el negocio los anota. */
    billetes: billetesEntrada,
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CuentaEnPantalla> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, rol, terminalId } = ambito;
    const { cuentaId, pagoId } = entrada;
    await repoPropinas.apartarPropinas(tx, organizacionId, { cuentaId });
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    const { sucursalId } = cuenta;
    if (cuenta.estado !== 'parcialmente_pagada') {
      throw noSeQuita('A esa cuenta no le falta nada por cobrar: lo que toca es cancelar su cobro.');
    }
    const vigentes = await repoCobros.pagosVigentes(tx, organizacionId, cuentaId);
    const pago = vigentes.find((uno) => uno.id === pagoId);
    if (pago === undefined) throw noSeQuita('Ese pago ya no está en la cuenta.');
    const { metodo } = pago;
    if (!esForma(metodo)) throw noSeQuita('Ese pago fue a crédito o con puntos: no se devuelve desde aquí.');

    const apartada = await apartarCaja(ctx, ajustes, sucursalId, entrada.cajaId, 'mover');
    exigirCajaDeHoy(apartada && comoCajaDelTurno(apartada), ahora, ajustes);
    const caja = exigirCaja(apartada);
    exigirQueSeaDeAqui(await separarPorCaja(ctx, ajustes, [caja.id], [pago]));

    const donde = { organizacionId, sucursalId };
    const entregadas = await repoPropinas.yaEntregadas(tx, donde, cuentaId, ahora);
    const propinaEntregadaCentavos = entregadas.get(pagoId) ?? 0n;
    const enSuCaja = pago.cajaId === caja.id && caja.terminalId === terminalId;
    const porDevolver = { metodo, enSuCaja, propinaEntregadaCentavos };
    const autorizaId = exigirPermiso(ctx, permisoParaDevolverPago(rol, porDevolver));
    const motivo = entrada.motivo ?? (seDevuelveDeUnToque(porDevolver) ? DE_UN_TOQUE : '');
    loQueSeDevuelve(
      { pagos: [{ ...pago, metodo, ordenId: cuentaId }], cobradoCentavos: 0n, yaCancelada: false, motivo },
      (await corteDe(ctx, caja)).esperadoCentavos,
    );

    const billetes = alRegresar(ajustes, entrada.billetes, [pago]);
    await ctx.paso('devolver_pago', () =>
      repoCobros.devolverPagos(
        tx,
        { ...donde, cuentaId, cajaId: caja.id, motivo, empleadoId: empleoId, autorizaId, alAlmacen: false, billetes, ahora },
        [{ ...pago, propinaEntregadaCentavos }],
      ),
    );
    await volverADeber(ctx, cuenta, vigentes, [pago]);
    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        pagoId,
        motivo,
        cajaId: caja.id,
        metodo,
        montoCentavos: String(pago.montoCentavos),
        propinaCentavos: String(pago.propinaCentavos),
        propinaYaEntregadaCentavos: String(propinaEntregadaCentavos),
        ...sinLoQueNoSeAnota(ajustes, entrada),
      },
    });
    return cuentaEnPantalla(ctx, cuentaId, ajustes);
  },
});

/**
 * La cuenta vuelve a deber lo que se devolvió de sus pagos `vigentes`, y si iba dividida se reparte entre las partes
 * que faltan. Si ya no le queda ningún pago, está como cuando se pidió.
 */
export async function volverADeber(
  ctx: Contexto,
  { id: cuentaId, totalCentavos }: Pick<repoCuentas.CuentaApartada, 'id' | 'totalCentavos'>,
  vigentes: readonly repoCobros.PagoCobrado[],
  devueltos: readonly repoCobros.PagoCobrado[],
): Promise<void> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const leQuedan = vigentes.filter((pago) => !devueltos.some((uno) => uno.id === pago.id));
  const estado = leQuedan.length > 0 ? 'parcialmente_pagada' : 'cuenta_solicitada';
  await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, { estado }, ahora);
  const partes = devueltos.filter((pago) => pago.montoCentavos > 0n).flatMap(({ parte }) => parte ?? []);
  for (const parte of new Set(partes)) {
    await repoCobros.marcarParte(tx, organizacionId, cuentaId, parte, null);
  }
  const { usadoCentavos } = await anticipoDe(ctx, cuentaId, totalCentavos - sumaDe(leQuedan));
  await repartirTrasDevolver(tx, organizacionId, cuentaId, totalCentavos - usadoCentavos, leQuedan);
}
