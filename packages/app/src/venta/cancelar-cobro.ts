import { CODIGOS_ERROR, ErrorDominio, type CobroCancelado, type FormaCobrada } from '@morphiqpos/contracts';
import { repoAnticipos, repoCajas, repoCobros, repoCuentas, repoInsumos, repoPropinas } from '@morphiqpos/data';
import { cancelarCobro as loQueSeDevuelve, exigirCajaDeHoy, permisoEnLaCaja } from '@morphiqpos/domain/caja';
import { z } from 'zod';

import { alRegresar, sinLoQueNoSeAnota } from '../caja/billetes.ts';
import { corteDe } from '../caja/corte.ts';
import { exigirQueSeaDeAqui, separarPorCaja } from '../caja/de-su-caja.ts';
import { apartarCaja, comoCajaDelTurno, exigirCaja } from '../caja/elegir.ts';
import { billetesEntrada } from '../caja/entradas.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { regresarLoDeLaCuenta } from '../fidelidad/deshacer.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { loQueDejaDeVenderse, regresarAlAlmacen, seVendenEntrada } from '../ventas/al-almacen.ts';
import { alDiaConSuTarjeta } from '../ventas/su-tarjeta.ts';
import { volverADeber } from './devolver-pago.ts';
import { cuentaEnPantalla } from './ver-cuenta.ts';

/** En qué queda la cuenta: una ya pagada se acabó; a la que le faltaban partes se le vuelve a cobrar. */
const EN_QUE_QUEDA: Readonly<Record<string, string>> = {
  pagada: 'reembolsada',
  parcialmente_pagada: 'cuenta_solicitada',
};

const FORMAS: readonly string[] = repoCajas.FORMAS;
const conForma = (pago: repoCobros.PagoCobrado) => ({ ...pago, metodo: pago.metodo as FormaCobrada });

/**
 * Cancela lo cobrado de una cuenta y lo devuelve, también la propina, por donde entró: cada pago, desde la caja
 * donde entró. Si aquélla ya hizo su corte, no cambia: sale de la de hoy. Lo que esté en otra caja abierta no se
 * toca; se dice cuánto es y dónde, y la cuenta queda cancelada cuando se devuelva lo último.
 *
 * De una ya pagada, la comida deja de venderse: de cada platillo que salió del almacén se dice si se puede volver a vender, igual
 * que al devolver. A la que le faltaban partes se le vuelve a cobrar lo mismo: ahí no se devolvió nada.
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
    /** De cada platillo que salió del almacén, si la cuenta queda cancelada. */
    seVenden: seVendenEntrada,
    /** Con cuáles se regresó el efectivo, si el negocio los anota. */
    billetes: billetesEntrada,
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CobroCancelado> => {
    const { cuentaId, motivo, cajaId } = entrada;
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
    // Antes que la caja, como quien compra o manda a cocina: así ninguno espera al otro.
    if (cuenta.estado === 'pagada') await repoInsumos.apartarUniones(tx, organizacionId, 'mover');
    const vigentes = await repoCobros.pagosVigentes(tx, organizacionId, cuentaId);
    const entregadas = await repoPropinas.yaEntregadas(
      tx,
      { organizacionId, sucursalId },
      cuentaId,
      ahora,
    );
    if (vigentes.some((pago) => !FORMAS.includes(pago.metodo))) {
      throw new ErrorDominio(
        CODIGOS_ERROR.TRANSICION_INVALIDA,
        'Esa cuenta se pagó a crédito o con puntos: no se cancela desde aquí.',
      );
    }

    const apartada = await apartarCaja(ctx, ajustes, sucursalId, cajaId, 'mover');
    if (!yaCancelada) exigirCajaDeHoy(apartada && comoCajaDelTurno(apartada), ahora, ajustes);
    const porCaja =
      yaCancelada || apartada === null
        ? { aqui: vigentes, enOtrasCajas: [] }
        : await separarPorCaja(ctx, ajustes, [apartada.id], vigentes);
    exigirQueSeaDeAqui(porCaja);
    const { enOtrasCajas } = porCaja;
    const pagos = porCaja.aqui.map((pago) => ({
      ...pago,
      propinaEntregadaCentavos: entregadas.get(pago.id) ?? 0n,
    }));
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
    // Con lo último: mientras quede algo en otra caja, la cuenta sigue cobrada.
    const seAcaba = cuenta.estado === 'pagada' && enOtrasCajas.length === 0;
    const suComida = seAcaba ? await loQueDejaDeVenderse(ctx, cuentaId, entrada.seVenden) : null;
    const contestado = suComida?.contestado ?? [];
    if (estado !== undefined) {
      const caja = exigirCaja(apartada);
      const billetes = alRegresar(ajustes, entrada.billetes, pagos);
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
            alAlmacen: contestado.some((uno) => uno.seVende),
            billetes,
            ahora,
          },
          pagos,
        ),
      );
      if (suComida !== null) {
        const { vendido, platillos, seVende } = suComida;
        await regresarAlAlmacen(ctx, { cuentaId, sucursalId, operacionId: null }, vendido, platillos, seVende);
      }
      // El anticipo no se le da a nadie desde aquí: queda entero, y gerencia dice qué se hace con él.
      if (pagos.some(({ metodo }) => metodo === 'anticipo')) await repoAnticipos.nadaUsado(tx, organizacionId, cuentaId, ahora);
      if (enOtrasCajas.length === 0) {
        await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, { estado }, ahora);
        // A la que se le vuelve a cobrar, de cero: nadie ha pagado su parte.
        if (cuenta.estado === 'parcialmente_pagada') {
          await repoCuentas.guardarPartes(tx, organizacionId, cuentaId, []);
        }
        await regresarLoDeLaCuenta(ctx, cuentaId, ajustes.hoy);
      } else if (cuenta.estado === 'parcialmente_pagada') {
        await volverADeber(ctx, cuenta, vigentes, pagos);
      } else {
        const queda = enOtrasCajas.reduce((suma, { montoCentavos }) => suma + BigInt(montoCentavos), 0n);
        await alDiaConSuTarjeta(ctx, cuentaId, { queda, deshace: null }, ajustes.hoy);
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
        platillos: contestado,
        enOtrasCajas: enOtrasCajas.map((una) => ({
          cajaId: una.cajaId,
          montoCentavos: una.montoCentavos,
          propinaCentavos: una.propinaCentavos,
        })),
        ...sinLoQueNoSeAnota(ajustes, entrada),
      },
    });
    return {
      cuenta: await cuentaEnPantalla(ctx, cuentaId, ajustes),
      devuelto: devuelto.map((pago) => ({
        metodo: pago.metodo,
        montoCentavos: aNumero(pago.montoCentavos),
        propinaCentavos: aNumero(pago.propinaCentavos),
      })),
      enOtrasCajas,
      propinaYaEntregadaCentavos: aNumero(yaEntregada),
    };
  },
});
