import { CODIGOS_ERROR, ErrorDominio, type CambioEnLaCuenta } from '@morphiqpos/contracts';
import { repoCarta, repoRenglones } from '@morphiqpos/data';
import { permisoParaCambiar, type CambioALaOrden } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { apartarParaPedir } from '../caja/elegir.ts';
import { definirComando } from '../definicion.ts';
import { id, notaEntrada, piezasEntrada } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { comoQuedo, recalcularCuenta } from '../venta/recalcular.ts';
import { cambioEnLaCuenta } from '../venta/ver-cuenta.ts';
import { elegirOpciones, precioConOpciones } from './opciones.ts';

const opcionesEntrada = z.array(id).max(40);
const MAXIMO = 100;

const nuevo = z.strictObject({
  productoId: id,
  cantidad: piezasEntrada,
  opciones: opcionesEntrada.default([]),
  nota: notaEntrada.nullable().default(null),
  vaDespues: z.boolean().default(false),
});
const cambio = z.strictObject({
  lineaId: id,
  cantidad: piezasEntrada.optional(),
  opciones: opcionesEntrada.optional(),
  nota: notaEntrada.nullable().optional(),
  vaDespues: z.boolean().optional(),
});

type Contenido = repoRenglones.ContenidoDelRenglon;

export const lineaNoEncontrada = () =>
  new ErrorDominio(CODIGOS_ERROR.LINEA_NO_ENCONTRADA, 'Ese platillo ya no está en la cuenta.');

/**
 * Lo que se va tomando de la orden, antes de mandarlo: agregar, cambiar y quitar en un solo viaje. El
 * precio sale de la carta, nunca de la petición, y se queda el del momento en que se pidió.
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

    const carta = await leerDeLaCarta(ctx, [
      ...agregar.map((pedido) => pedido.productoId),
      ...porCambiar.flatMap(({ pedido, renglon }) =>
        pedido.opciones === undefined ? [] : [renglon.productoId ?? ''],
      ),
    ]);

    if (agregar.length > 0) await apartarParaPedir(ctx, ajustes, cuenta.sucursalId);
    await repoRenglones.quitarRenglones(tx, organizacionId, porQuitar);
    for (const { pedido, renglon } of porCambiar) {
      if (porQuitar.includes(renglon.id)) throw lineaNoEncontrada();
      const conOpciones =
        pedido.opciones === undefined
          ? {
              precioCentavos: renglon.precioCentavos,
              elegidas: renglon.opciones ?? [],
            }
          : cotizar(carta(renglon.productoId ?? ''), pedido.opciones);
      const cantidad = pedido.cantidad ?? Number(renglon.cantidad);
      await repoRenglones.cambiarRenglon(
        tx,
        organizacionId,
        renglon.id,
        {
          productoId: renglon.productoId,
          nombre: renglon.nombre,
          costoCentavos: renglon.costoCentavos,
          area: renglon.area ?? 'ninguno',
          ...conOpciones,
          cantidad,
          subtotalCentavos: conOpciones.precioCentavos * BigInt(cantidad),
          nota: pedido.nota === undefined ? renglon.nota : pedido.nota,
          vaDespues: pedido.vaDespues ?? renglon.marcha === 'retenida',
        },
        ahora,
      );
    }
    for (const [i, pedido] of agregar.entries()) {
      const platillo = carta(pedido.productoId);
      if (platillo.agotado) {
        throw new ErrorDominio(CODIGOS_ERROR.PRODUCTO_AGOTADO, `${platillo.nombre} se agotó por hoy.`);
      }
      const orden = Math.max(0, ...renglones.map((r) => r.orden)) + 1 + i;
      await repoRenglones.agregarRenglon(
        tx,
        organizacionId,
        cuentaId,
        orden,
        contenidoNuevo(platillo, pedido),
        ahora,
      );
    }

    const recalculada = await recalcularCuenta(ctx, cuenta, ajustes);
    ctx.auditar({
      entidadId: cuentaId,
      payload: comoQuedo(recalculada),
    });
    return cambioEnLaCuenta(ctx, cuentaId, ajustes, recalculada);
  },
});

type Platillo = repoCarta.PlatilloDeCarta;

async function leerDeLaCarta(
  { tx, ambito, ahora }: Contexto,
  ids: readonly string[],
): Promise<(id: string) => Platillo> {
  const pedidos = [...new Set(ids.filter((uno) => uno !== ''))];
  const platillos = await repoCarta.leerPlatillos(tx, ambito.organizacionId, pedidos, ahora);
  return (productoId) => {
    const platillo = platillos.find((uno) => uno.id === productoId);
    if (platillo === undefined) {
      throw new ErrorDominio(
        CODIGOS_ERROR.PRODUCTO_NO_ENCONTRADO,
        'Ese platillo ya no está en la carta.',
      );
    }
    // Por peso, por copa o en paquete todavía no: cobrarlo por pieza sería cobrarlo mal.
    if (platillo.tipoVenta !== 'precio_fijo') {
      throw new ErrorDominio(
        CODIGOS_ERROR.PRODUCTO_NO_ENCONTRADO,
        `${platillo.nombre} no se vende por pieza y todavía no se puede pedir aquí.`,
      );
    }
    return platillo;
  };
}

function cotizar(platillo: Platillo, opciones: readonly string[]) {
  const elegidas = elegirOpciones(platillo, opciones);
  return { elegidas, precioCentavos: precioConOpciones(platillo, elegidas) };
}

function contenidoNuevo(platillo: Platillo, pedido: z.output<typeof nuevo>): Contenido {
  const { elegidas, precioCentavos } = cotizar(platillo, pedido.opciones);
  return {
    productoId: platillo.id,
    nombre: platillo.nombre,
    cantidad: pedido.cantidad,
    precioCentavos,
    costoCentavos: platillo.costoCentavos,
    subtotalCentavos: precioCentavos * BigInt(pedido.cantidad),
    area: platillo.area,
    nota: pedido.nota,
    vaDespues: pedido.vaDespues,
    elegidas,
  };
}
