import { CODIGOS_ERROR, ErrorDominio, type CambioEnLaCuenta } from '@morphiqpos/contracts';
import { repoRenglones } from '@morphiqpos/data';
import { permisoParaCambiar, type CambioALaOrden } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { apartarParaPedir } from '../caja/elegir.ts';
import { definirComando } from '../definicion.ts';
import { id, notaEntrada, piezasEntrada } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { decirQueCambio } from '../portal/avisar.ts';
import { comoQuedo, recalcularCuenta } from '../venta/recalcular.ts';
import { cambioEnLaCuenta } from '../venta/ver-cuenta.ts';
import { exigirUnaPesada } from './cotizar.ts';
import { comoSePidio, leerDeLaCarta, type Pide } from './lo-de-hoy.ts';
import { conLoPactado, type LoQueVale } from './lo-pactado.ts';

const opcionesEntrada = z.array(id).max(40);
const MAXIMO = 100;
/** Gramos o mililitros enteros: cien kilos. */
const pesoEntrada = z.int().min(1).max(100_000);

const nuevo = z.strictObject({
  productoId: id,
  cantidad: piezasEntrada,
  opciones: opcionesEntrada.default([]),
  nota: notaEntrada.nullable().default(null),
  vaDespues: z.boolean().default(false),
  medidaId: id.nullable().default(null),
  peso: pesoEntrada.nullable().default(null),
  paraLlevar: z.boolean().default(false),
});
const cambio = z.strictObject({
  lineaId: id,
  cantidad: piezasEntrada.optional(),
  opciones: opcionesEntrada.optional(),
  nota: notaEntrada.nullable().optional(),
  vaDespues: z.boolean().optional(),
  medidaId: id.nullable().optional(),
  peso: pesoEntrada.optional(),
  paraLlevar: z.boolean().optional(),
});

export const lineaNoEncontrada = () =>
  new ErrorDominio(CODIGOS_ERROR.LINEA_NO_ENCONTRADA, 'Ese platillo ya no está en la cuenta.');

/**
 * Lo que se va tomando de la orden, antes de mandarlo: agregar, cambiar y quitar en un solo viaje. El
 * precio sale de la carta, nunca de la petición, y se queda el del momento en que se pidió. Con algo ya pagado, ni
 * cambiarle las opciones lo mueve.
 */
export const guardarRenglones = definirComando({
  nombre: 'orden.guardar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes', 'cambiar[].lineaId': 'orden_lineas', 'quitar[]': 'orden_lineas' },
  entrada: z.object({
    cuentaId: id,
    agregar: z.array(nuevo).max(MAXIMO).default([]),
    cambiar: z.array(cambio).max(MAXIMO).default([]),
    quitar: z.array(id).max(MAXIMO).default([]),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CambioEnLaCuenta> => {
    const { tx, ahora, ambito } = ctx;
    const { organizacionId } = ambito;
    const { cuentaId, agregar, cambiar, quitar } = entrada;
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuentaId);

    const exigir = (que: CambioALaOrden, enviado: boolean) =>
      exigirPermiso(
        ctx,
        permisoParaCambiar(ambito.rol, que, {
          estadoDeLaCuenta: cuenta.estado,
          enviado,
          esCortesia: false,
        }),
      );
    const suyo = (que: 'editar' | 'quitar', lineaId: string) => {
      const renglon = renglones.find((uno) => uno.id === lineaId && !uno.anulada);
      if (renglon === undefined) throw lineaNoEncontrada();
      exigir(que, renglon.enviado);
      return renglon;
    };
    exigir('agregar', false);
    const porQuitar = [...new Set(quitar)].map((lineaId) => suyo('quitar', lineaId).id);
    const porCambiar = cambiar.map((pedido) => ({ pedido, renglon: suyo('editar', pedido.lineaId) }));

    const platillo = await leerDeLaCarta(ctx, cuenta, [
      ...agregar.map((pedido) => pedido.productoId),
      ...porCambiar.flatMap(({ pedido, renglon }) =>
        seCotiza(pedido) ? [renglon.productoId ?? ''] : [],
      ),
    ]);

    const hoyVale = (renglon: repoRenglones.Renglon, pide: Pide) => {
      const { vale } = platillo(renglon.productoId ?? '');
      if (cuenta.estado !== 'parcialmente_pagada') return vale(pide);
      // Si al platillo le pusieron medidas después, éste se queda como se pidió, a su precio.
      const sinMedida = renglon.medida === null && pide.medidaId === null;
      return conLoPactado(renglon, vale({ ...pide, sinMedida }));
    };

    if (agregar.length > 0) await apartarParaPedir(ctx, ajustes, cuenta.sucursalId);
    await repoRenglones.quitarRenglones(tx, organizacionId, porQuitar);
    for (const { pedido, renglon } of porCambiar) {
      if (porQuitar.includes(renglon.id)) throw lineaNoEncontrada();
      const estaba = comoSePidio(renglon);
      const pide = {
        cantidad: pedido.cantidad ?? estaba.cantidad,
        opciones: pedido.opciones ?? estaba.opciones,
        medidaId: pedido.medidaId === undefined ? estaba.medidaId : pedido.medidaId,
        peso: pedido.peso ?? estaba.peso,
        paraLlevar: pedido.paraLlevar ?? estaba.paraLlevar,
      };
      if (renglon.peso !== null) exigirUnaPesada(pide.cantidad);
      const vale = seCotiza(pedido) ? hoyVale(renglon, pide) : comoEstaba(renglon);
      await repoRenglones.cambiarRenglon(
        tx,
        organizacionId,
        renglon.id,
        {
          productoId: renglon.productoId,
          nombre: renglon.nombre,
          area: renglon.area ?? 'ninguno',
          ...vale,
          paraLlevar: pide.paraLlevar,
          cantidad: pide.cantidad,
          subtotalCentavos: vale.precioCentavos * BigInt(pide.cantidad),
          nota: pedido.nota === undefined ? renglon.nota : pedido.nota,
          vaDespues: pedido.vaDespues ?? renglon.marcha === 'retenida',
        },
        ahora,
      );
    }
    for (const [i, pedido] of agregar.entries()) {
      const { deLaCarta, vale } = platillo(pedido.productoId);
      if (deLaCarta.agotado) {
        throw new ErrorDominio(CODIGOS_ERROR.PRODUCTO_AGOTADO, `${deLaCarta.nombre} se agotó por hoy.`);
      }
      const queda = vale(pedido);
      const { cantidad, nota, vaDespues, paraLlevar } = pedido;
      await repoRenglones.agregarRenglon(
        tx,
        organizacionId,
        cuentaId,
        Math.max(0, ...renglones.map((r) => r.orden)) + 1 + i,
        {
          productoId: deLaCarta.id,
          nombre: deLaCarta.nombre,
          area: deLaCarta.area,
          ...queda,
          cantidad,
          subtotalCentavos: queda.precioCentavos * BigInt(cantidad),
          nota,
          vaDespues,
          paraLlevar,
        },
        ahora,
      );
    }

    const recalculada = await recalcularCuenta(ctx, cuenta, ajustes);
    await decirQueCambio(ctx, cuentaId, [
      ...renglones.filter((renglon) => porQuitar.includes(renglon.id)),
      ...porCambiar.flatMap(({ pedido, renglon }) => (seNota(pedido, renglon) ? [renglon] : [])),
    ]);
    ctx.auditar({
      entidadId: cuentaId,
      payload: comoQuedo(recalculada),
    });
    return cambioEnLaCuenta(ctx, cuentaId, ajustes, recalculada);
  },
});

type Cambio = z.output<typeof cambio>;

/** Cambia lo que se pidió, y no sólo cuántos o su nota: vale lo que diga hoy la carta. */
const seCotiza = ({ opciones, medidaId, peso }: Cambio): boolean =>
  opciones !== undefined || medidaId !== undefined || peso !== undefined;

const comoEstaba = (renglon: repoRenglones.Renglon): LoQueVale => ({
  medida: renglon.medida,
  peso: renglon.peso && { ...renglon.peso, precioCentavos: renglon.precioPorUnidadCentavos ?? 0n },
  elegidas: renglon.opciones ?? [],
  precioCentavos: renglon.precioCentavos,
  costoCentavos: renglon.costoCentavos,
});

/** ¿Quien lo pidió vería otra cosa? Que vaya después es asunto de la cocina. */
const seNota = (pedido: Cambio, renglon: repoRenglones.Renglon): boolean =>
  seCotiza(pedido) ||
  (pedido.cantidad !== undefined && pedido.cantidad !== Number(renglon.cantidad)) ||
  (pedido.nota !== undefined && pedido.nota !== renglon.nota) ||
  (pedido.paraLlevar !== undefined && pedido.paraLlevar !== renglon.paraLlevar);
