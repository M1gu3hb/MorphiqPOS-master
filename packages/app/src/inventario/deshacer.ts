import { CODIGOS_ERROR, ErrorDominio, ROLES, type Deshecho, type SeQuedo } from '@morphiqpos/contracts';
import { repoExistencias, repoInsumos, repoOperaciones } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { z } from 'zod';

import { regresarPrecios } from '../carta/precios.ts';
import { regresarEfectivo } from '../compras/dinero.ts';
import { soltarPapel } from '../compras/soltar.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { deshacerDevolucion } from '../ventas/deshacer.ts';
import { anotar, deshaceSolo } from './operacion.ts';
import { DE_LO_QUE_SE_DESHACE } from './roles.ts';
import { separar } from './unir.ts';

/** Lo que además hay que regresar, según lo que fue; contesta lo que se quedó. Lo que movió existencia se regresa siempre. */
const ADEMAS: Partial<
  Record<
    repoOperaciones.TipoDeOperacion,
    (ctx: Contexto, operacion: repoOperaciones.Operacion) => Promise<readonly SeQuedo[]>
  >
> = {
  compra: regresarCostos,
  costo: regresarElCosto,
  entrada: regresarCostos,
  precios: regresarPrecios,
  union: async (ctx, operacion) => {
    await separar(ctx, operacion);
    return [];
  },
};

/** Las que mueven dinero. Su nota y su caja van antes que los insumos. */
const DE_DINERO: ReadonlySet<repoOperaciones.TipoDeOperacion> = new Set(['compra', 'gasto', 'pago']);

const noSePuede = (mensaje: string) =>
  new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);

/**
 * Deshace una operación con la contraria; las dos se quedan. Quien la hizo puede solo en la primera media hora;
 * después, o si la hizo otro, con gerencia.
 */
export const deshacerOperacion = definirComando({
  nombre: 'inventario.deshacer',
  entidad: 'operacion',
  escribe: true,
  // Todos: qué puesto deshace qué depende de lo que fue.
  roles: ROLES,
  pideGerencia: true,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({
    operacionId: id,
    /** A cuál entra el dinero, si la suya ya se cortó y hay varias abiertas. */
    cajaId: id.optional(),
  }),
  ejecutar: async (ctx: Contexto, { operacionId, cajaId }): Promise<Deshecho> => {
    const { tx, ambito, ahora } = ctx;
    const operacion = await repoOperaciones.apartarOperacion(tx, ambito.organizacionId, operacionId);
    if (operacion === undefined || operacion.sucursalId !== sucursalDe(ambito)) {
      throw noSePuede('Eso no se hizo en esta sucursal.');
    }
    const deSuPuesto = operacion.tipo === 'devolucion' ? DEL_PISO : DE_LO_QUE_SE_DESHACE;
    if (!deSuPuesto.some((rol) => rol === ambito.rol)) exigirPermiso(ctx, 'no');
    if (operacion.deshaceId !== null) throw noSePuede('Eso ya es lo que se deshizo. Vuelve a hacerlo.');
    if (operacion.deshecha) throw noSePuede('Eso ya se deshizo.');
    const esSuya = operacion.empleadoId === ambito.empleoId && deshaceSolo(operacion.tipo, operacion.llegoEn, ahora);
    exigirPermiso(ctx, esSuya || esDeGerencia(ambito.rol) ? 'libre' : 'con_pin');
    if (operacion.tipo === 'correccion') throw noSePuede('Corrígelo otra vez desde la venta.');
    if (operacion.tipo === 'devolucion') return deshacerDevolucion(ctx, operacion);
    await repoInsumos.apartarUniones(tx, ambito.organizacionId, operacion.tipo === 'union' ? 'unir' : 'mover');
    const esDeDinero = DE_DINERO.has(operacion.tipo);
    if (esDeDinero) await soltarPapel(ctx, operacion);

    const { operacionId: contraria } = await anotar(ctx, operacion.tipo, {
      hechaEn: ahora,
      deshaceId: operacion.id,
    });
    const dineroEn = esDeDinero ? await regresarEfectivo(ctx, operacion, contraria, cajaId) : null;
    await exigirSeparados(ctx, operacion);
    await regresarExistencia(ctx, operacion, contraria);
    const seQuedaron = (await ADEMAS[operacion.tipo]?.(ctx, operacion)) ?? [];
    ctx.auditar({ entidadId: operacion.id, payload: { tipo: operacion.tipo, contraria, dineroEn, seQuedaron } });
    return { operacionId: contraria, deshacer: { no: 'Ya quedó deshecho.' }, dineroEn, seQuedaron };
  },
});

/**
 * De un insumo que ya se unió no se regresa nada: lo que tenía es del otro, y quedaría en negativo donde nadie lo
 * ve. Primero se separan. La unión sí se deshace: es la que lo unió.
 */
async function exigirSeparados(
  { tx, ambito }: Contexto,
  { id: operacionId, detalle }: repoOperaciones.Operacion,
): Promise<void> {
  const { organizacionId } = ambito;
  const { costos = [], seQueda, seVa } = loSuyo.parse(detalle);
  const movido = await repoExistencias.loQueMovio(tx, organizacionId, operacionId);
  const suyos = [...movido, ...costos].map((uno) => uno.insumoId);
  const insumos = await repoInsumos.apartarInsumos(
    tx,
    organizacionId,
    [...suyos, seQueda, seVa].filter((uno) => uno !== undefined),
  );
  const unido = insumos.find((uno) => uno.id !== seVa && uno.unidoCon !== null);
  if (unido === undefined) return;
  throw noSePuede(`${unido.nombre} se unió a ${unido.unidoCon ?? 'otro'}. Sepáralos primero.`);
}

/**
 * Escribe lo contrario de lo que movió, en el mismo instante: un conteo que se hizo después sigue valiendo. Primero
 * aparta y luego lee: si no, lo que se está guardando de antes de un conteo se perdería.
 */
async function regresarExistencia(
  { tx, ambito, ahora }: Contexto,
  operacion: repoOperaciones.Operacion,
  contraria: string,
): Promise<void> {
  const { organizacionId, empleoId } = ambito;
  await repoExistencias.apartarLoQueMovio(tx, organizacionId, operacion.id);
  const movido = await repoExistencias.loQueMovio(tx, organizacionId, operacion.id);
  for (const almacenId of new Set(movido.map((uno) => uno.almacenId))) {
    await repoExistencias.moverExistencia(
      tx,
      { organizacionId, almacenId, empleadoId: empleoId, ahora },
      movido
        .filter((uno) => uno.almacenId === almacenId)
        .map((uno) => ({
          insumoId: uno.insumoId,
          tipo: 'ajuste',
          cantidad: uno.cantidad.startsWith('-') ? uno.cantidad.slice(1) : `-${uno.cantidad}`,
          operacionId: contraria,
          ocurrioEn: uno.ocurrioEn,
        })),
    );
  }
}

/** Los costos que movió: cómo estaban y cómo quedaron. */
const conCostos = z.object({
  costos: z.array(
    z.object({ insumoId: id, antes: z.number().int().nullable(), despues: z.number().int().nullable() }),
  ),
});

/** De qué insumos habla una operación, sea lo que sea. */
const loSuyo = conCostos.partial().extend({ seQueda: id.optional(), seVa: id.optional() });

/** Los costos vuelven a como estaban, salvo el que otra compra ya cambió. Devuelve los que no volvieron. */
export async function regresarCostos(
  { tx, ambito }: Contexto,
  { id: operacionId, detalle }: repoOperaciones.Operacion,
): Promise<readonly SeQuedo[]> {
  const costos = conCostos.parse(detalle).costos.filter((uno) => uno.antes !== uno.despues);
  const insumos = await repoInsumos.apartarInsumos(
    tx,
    ambito.organizacionId,
    costos.map((uno) => uno.insumoId),
  );
  const seQuedaron: SeQuedo[] = [];
  for (const { insumoId, despues } of costos) {
    const suyo = insumos.find((uno) => uno.id === insumoId);
    if (suyo?.costo === despues) {
      const antes = await repoOperaciones.costoDeAntes(tx, ambito.organizacionId, operacionId, insumoId);
      await repoInsumos.ponerCosto(tx, ambito.organizacionId, insumoId, antes);
    } else seQuedaron.push({ id: insumoId, nombre: suyo?.nombre ?? 'Ese insumo', porque: 'cambio' });
  }
  return seQuedaron;
}

async function regresarElCosto(
  ctx: Contexto,
  operacion: repoOperaciones.Operacion,
): Promise<readonly SeQuedo[]> {
  const seQuedaron = await regresarCostos(ctx, operacion);
  if (seQuedaron.length === 0) return seQuedaron;
  throw noSePuede('Ese costo ya cambió después. Ponlo otra vez a mano.');
}
