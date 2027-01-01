import { CODIGOS_ERROR, ErrorDominio, type AjustesDeVenta } from '@morphiqpos/contracts';
import { repoAjustes, repoCajas } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION, DEL_PISO, esDeLaDireccion } from '../mesas/roles.ts';
import {
  comoSeGuardan,
  conLaPuesta,
  mismoMotivo,
  motivoOfrecido,
  MOTIVOS_MAXIMOS,
  SUGERIDAS_MAXIMAS,
} from './ajustes-guardados.ts';
import { anotarLoQueValia } from './lo-que-valia.ts';
import { guardarTopes, SIN_TOPE_CENTAVOS, topesEnPantalla } from './topes.ts';

/** «Ventas y cobro» en la configuración del negocio: verlos y cambiarlos. */

async function enPantalla({ tx, ambito, ahora }: Contexto): Promise<AjustesDeVenta> {
  const { organizacionId } = ambito;
  const { impuesto, venta } = await leerAjustes(tx, organizacionId, ahora);
  return {
    iva: { puntosBase: impuesto.tasaPuntosBase, incluido: impuesto.incluidoEnPrecio },
    formasDePago: venta.formasDePago,
    cobran: venta.cobran,
    dividir: venta.dividir,
    alDividir: venta.alDividir,
    anotarBilletes: venta.anotarBilletes,
    cobroConTerminal: venta.cobroConTerminal,
    propina: venta.propina,
    motivos: venta.motivos,
    cuentasAbiertas: await repoCajas.contarSinCobrar(tx, organizacionId),
    descuentos: {
      activos: venta.descuentosActivos,
      topes: await topesEnPantalla(tx, organizacionId, venta),
    },
  };
}

/** Los ve quien atiende: de aquí sabe la pantalla de cobro qué botones enseñar. */
export const verAjustesDeVenta = definirComando({
  nombre: 'venta.ver_ajustes',
  entidad: 'configuracion',
  escribe: false,
  roles: DEL_PISO,
  entrada: z.object({}),
  ejecutar: enPantalla,
});

const algo = (cambio: object) => Object.keys(cambio).length > 0;
const DI_ALGO = 'Di qué cambia.';
const sinRepetir = (lista: readonly unknown[]) => new Set(lista).size === lista.length;
const porciento = z.number().int().min(1).max(100);
const motivos = z
  .array(motivoOfrecido)
  .min(1)
  .max(MOTIVOS_MAXIMOS)
  .refine((todos) => todos.every((uno, i) => !todos.slice(0, i).some((otro) => mismoMotivo(uno, otro))), {
    message: 'Hay dos motivos iguales.',
  });
const tope = z.strictObject({
  puntosBase: z.number().int().min(0).max(10_000),
  centavos: z.number().int().min(0).max(Number(SIN_TOPE_CENTAVOS) - 1).nullable(),
});

function exigirQueSeOfrezca(puesta: number | null | undefined, sugeridas: readonly number[]): void {
  if (puesta === undefined || puesta === null || sugeridas.includes(puesta)) return;
  throw new ErrorDominio(
    CODIGOS_ERROR.CONFIGURACION_INVALIDA,
    `${puesta} % no está entre las propinas que se ofrecen.`,
  );
}

/**
 * Cambia uno o varios. Valen desde ese momento, menos el IVA y los topes: las cuentas abiertas siguen con los
 * suyos. El IVA y quién cobra piden el PIN de la dueña o de administración, aunque sea su sesión: uno es lo que se le declara
 * al SAT y el otro, quién toca el dinero.
 */
export const fijarAjustesDeVenta = definirComando({
  nombre: 'venta.fijar_ajustes',
  entidad: 'configuracion',
  escribe: true,
  roles: DE_LA_DIRECCION,
  pideGerencia: true,
  entrada: z
    .strictObject({
      iva: z.strictObject({ puntosBase: z.literal([0, 800, 1600]), incluido: z.boolean() }),
      formasDePago: z
        .array(z.enum(['efectivo', 'tarjeta', 'transferencia']))
        .min(1)
        .refine(sinRepetir),
      cobran: z.enum(['piso', 'caja']),
      dividir: z.boolean(),
      alDividir: z.enum(['iguales', 'platillos']),
      anotarBilletes: z.boolean(),
      cobroConTerminal: z.boolean(),
      propina: z
        .strictObject({
          activa: z.boolean(),
          sugeridas: z.array(porciento).min(1).max(SUGERIDAS_MAXIMAS).refine(sinRepetir),
          puesta: porciento.nullable(),
          elige: z.enum(['cliente', 'caja', 'todos']),
        })
        .partial()
        .refine(algo, DI_ALGO),
      motivos: z
        .strictObject({ cancelar: motivos, descuento: motivos, cortesia: motivos })
        .partial()
        .refine(algo, DI_ALGO),
      descuentos: z
        .strictObject({
          activos: z.boolean(),
          topes: z
            .strictObject({ mesero: tope, cajero: tope, gerente: tope, administrador: tope })
            .partial()
            .refine(algo, DI_ALGO),
        })
        .partial()
        .refine(algo, DI_ALGO),
    })
    .partial()
    .refine(algo, DI_ALGO),
  ejecutar: async (ctx: Contexto, pedido): Promise<AjustesDeVenta> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    const conPin = pedido.iva !== undefined || pedido.cobran !== undefined;
    const autorizaId = conPin ? exigirPermiso(ctx, 'con_pin', esDeLaDireccion) : null;
    // Los aparta: dos personas cambiándolos a la vez van en fila.
    await repoAjustes.leerValores(tx, organizacionId);
    const antes = await enPantalla(ctx);
    const cambio = conLaPuesta(pedido, antes.propina);
    exigirQueSeOfrezca(cambio.propina?.puesta, cambio.propina?.sugeridas ?? antes.propina.sugeridas);
    await anotarLoQueValia(ctx, cambio);
    if (cambio.descuentos?.topes !== undefined) {
      await guardarTopes(tx, organizacionId, antes.descuentos.topes, cambio.descuentos.topes);
    }
    await repoAjustes.guardarAjustes(tx, organizacionId, comoSeGuardan(cambio));
    const queda = await enPantalla(ctx);
    const losQueCambian = (ajustes: AjustesDeVenta) =>
      Object.fromEntries(Object.entries(ajustes).filter(([cual]) => cual in cambio));
    ctx.auditar({
      entidadId: organizacionId,
      payload: { antes: losQueCambian(antes), despues: losQueCambian(queda), autorizaId },
    });
    return queda;
  },
});
