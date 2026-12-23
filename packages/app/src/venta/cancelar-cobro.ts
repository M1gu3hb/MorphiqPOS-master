import { CODIGOS_ERROR, ErrorDominio, type CobroCancelado, type FormaDePago } from '@morphiqpos/contracts';
import { repoCobros, repoCuentas, repoPropinas } from '@morphiqpos/data';
import { cancelarCobro as loQueSeDevuelve, exigirCajaDeHoy, permisoEnLaCaja } from '@morphiqpos/domain/caja';
import { z } from 'zod';

import { corteDe } from '../caja/corte.ts';
import { apartarCaja, comoCajaDelTurno, exigirCaja } from '../caja/elegir.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { cuentaEnPantalla } from './ver-cuenta.ts';

/** En qué queda la cuenta: una ya pagada se acabó; a la que le faltaban partes se le vuelve a cobrar. */
const EN_QUE_QUEDA: Readonly<Record<string, string>> = {
  pagada: 'reembolsada',
  parcialmente_pagada: 'cuenta_solicitada',
};

const FORMAS: readonly string[] = ['efectivo', 'tarjeta', 'transferencia'] satisfies FormaDePago[];
const conForma = (pago: repoCobros.PagoCobrado) => ({ ...pago, metodo: pago.metodo as FormaDePago });

/**
 * Cancela lo cobrado de una cuenta y devuelve todo, también la propina, por donde entró. El dinero sale de
 * la caja de hoy: si se cobró otro día, aquel corte no cambia.
 */
export const cancelarCobro = definirComando({
  nombre: 'cuenta.cancelar_cobro',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes', cajaId: 'sesiones_caja' },
  entrada: z.object({
    cuentaId: id,
    motivo: z.string().trim().min(4).max(200),
    cajaId: id.optional(),
  }),
  ejecutar: async (ctx: Contexto, { cuentaId, motivo, cajaId }): Promise<CobroCancelado> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    const autorizaId = exigirPermiso(ctx, permisoEnLaCaja(rol, 'cancelar_un_cobro'));
    // Mientras se cancela, nadie entrega esta propina en otra caja.
    await repoPropinas.apartarPropinas(tx, organizacionId, { cuentaId });
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    const estado = EN_QUE_QUEDA[cuenta.estado];
    const yaCancelada = cuenta.estado === 'reembolsada';
    if (estado === undefined && !yaCancelada) {
      throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, 'Esa cuenta no se ha cobrado.');
    }
    const { sucursalId } = cuenta;
    const vigentes = await repoCobros.pagosVigentes(tx, organizacionId, cuentaId);
    const entregadas = await repoPropinas.yaEntregadas(
      tx,
      { organizacionId, sucursalId },
      cuentaId,
      ahora,
    );
    const pagos = vigentes.map((pago) => ({
      ...pago,
      propinaEntregadaCentavos: entregadas.get(pago.id) ?? 0n,
    }));
    if (pagos.some((pago) => !FORMAS.includes(pago.metodo))) {
      throw new ErrorDominio(
        CODIGOS_ERROR.TRANSICION_INVALIDA,
        'Esa cuenta se pagó a crédito o con puntos: no se cancela desde aquí.',
      );
    }

    const apartada = await apartarCaja(ctx, ajustes, sucursalId, cajaId, 'mover');
    if (!yaCancelada) exigirCajaDeHoy(apartada && comoCajaDelTurno(apartada), ahora, ajustes);
    const devuelto = loQueSeDevuelve(
      {
        pagos: pagos.map((pago) => ({ ...conForma(pago), ordenId: cuentaId })),
        // A la que le faltan partes se le vuelve a cobrar todo: sin pagos no se pierde nada.
        cobradoCentavos: cuenta.estado === 'pagada' ? cuenta.totalCentavos : 0n,
        yaCancelada,
        motivo,
      },
      apartada === null ? 0n : (await corteDe(ctx, apartada)).esperadoCentavos,
    );
    if (estado !== undefined) {
      const caja = exigirCaja(apartada);
      await ctx.paso('devolver_pagos', () =>
        repoCobros.devolverPagos(
          tx,
          {
            organizacionId,
            sucursalId,
            cuentaId,
            cajaId: caja.id,
            motivo,
            empleadoId: empleoId,
            autorizaId,
            ahora,
          },
          pagos,
        ),
      );
      await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, { estado }, ahora);
      // A la que se le vuelve a cobrar, de cero: nadie ha pagado su parte.
      if (cuenta.estado === 'parcialmente_pagada') {
        await repoCuentas.guardarPartes(tx, organizacionId, cuentaId, []);
      }
    }
    const yaEntregada = yaCancelada
      ? 0n
      : pagos.reduce((suma, pago) => suma + pago.propinaEntregadaCentavos, 0n);
    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        motivo,
        yaEstaba: yaCancelada,
        cajaId: apartada?.id ?? null,
        devuelto: devuelto.map((pago) => ({
          metodo: pago.metodo,
          montoCentavos: String(pago.montoCentavos),
          propinaCentavos: String(pago.propinaCentavos),
        })),
        propinaYaEntregadaCentavos: String(yaEntregada),
      },
    });
    return {
      cuenta: await cuentaEnPantalla(ctx, cuentaId, ajustes),
      devuelto: devuelto.map((pago) => ({
        metodo: pago.metodo,
        montoCentavos: aNumero(pago.montoCentavos),
        propinaCentavos: aNumero(pago.propinaCentavos),
      })),
      propinaYaEntregadaCentavos: aNumero(yaEntregada),
    };
  },
});
