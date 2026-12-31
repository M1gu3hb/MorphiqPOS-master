import { repoExistencias, repoGastoVendido, repoVentaEntera } from '@morphiqpos/data';
import { parteDe, veces } from '@morphiqpos/domain/inventario';
import { lasQueFaltan, type ParteDeRenglon } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { id } from '../entradas.ts';
import { cuentaNoEncontrada, type Contexto } from '../mesas/apartar.ts';
import { noSePuede } from './entrada.ts';

/**
 * Lo devuelto y el almacén. Regresar el dinero no regresa la comida: de cada platillo que gastó del almacén se contesta si se puede
 * volver a vender. Con «Sí» vuelve lo que había salido por él; con «No» se perdió, y no se mueve nada.
 */

/**
 * De cada platillo que deja de venderse y salió del almacén, si se puede volver a vender. No se supone: si falta uno, no se hace nada.
 * Sin la lista es la app de antes, que todavía no lo pregunta.
 */
export const seVendenEntrada = z
  .array(z.object({ renglonId: id, si: z.boolean() }))
  .max(300)
  .refine((unas) => new Set(unas.map((una) => una.renglonId)).size === unas.length, { message: 'Ese platillo viene dos veces.' })
  .optional();
export type Respuesta = NonNullable<z.infer<typeof seVendenEntrada>>[number];
/** Nulo: no se preguntó. Ese platillo no salió del almacén, o lo devolvió la app de antes. */
export type SeVende = ReadonlyMap<string, boolean | null>;

const NOTA = 'Se puede volver a vender';

/** Lo que se contestó de cada platillo que se devuelve. Si falta alguno no se supone: se dice cuál. */
export function loQueSeContesto(
  respuestas: readonly Respuesta[] | undefined,
  vendido: Pick<repoVentaEntera.VentaCobrada, 'renglones'>,
  platillos: readonly ParteDeRenglon[],
): SeVende {
  return new Map(
    platillos.map(({ id }) => {
      const renglon = vendido.renglones.find((uno) => uno.id === id);
      if (respuestas === undefined || renglon?.gasto !== true) return [id, null];
      const suya = respuestas.find((una) => una.renglonId === id);
      if (suya === undefined) throw noSePuede(`Falta decir si se puede volver a vender: ${renglon.nombre}.`);
      return [id, suya.si];
    }),
  );
}

/** Lo que deja de venderse al cancelar una cuenta ya pagada: todo lo que no se había devuelto, también lo de cortesía. */
export async function loQueDejaDeVenderse({ tx, ambito }: Contexto, cuentaId: string, respuestas: readonly Respuesta[] | undefined) {
  const vendido = await repoVentaEntera.leerVendido(tx, ambito.organizacionId, cuentaId);
  if (vendido === undefined) throw cuentaNoEncontrada();
  const platillos = lasQueFaltan(vendido.renglones);
  const seVende = loQueSeContesto(respuestas, vendido, platillos);
  return {
    vendido,
    platillos,
    seVende,
    /** Para el rastro: de cuáles se preguntó, y qué se dijo. */
    contestado: platillos.flatMap(({ id: renglonId, cantidad }) => {
      const si = seVende.get(renglonId) ?? null;
      const nombre = vendido.renglones.find((uno) => uno.id === renglonId)?.nombre ?? '';
      return si === null ? [] : [{ id: renglonId, nombre, cantidad, seVende: si }];
    }),
  };
}

/** Vuelve al almacén lo de los que dijeron que sí, al costo con que salió. `operacionId` nulo: se canceló la cuenta entera, y no se deshace. */
export async function regresarAlAlmacen(
  { tx, ambito, ahora }: Contexto,
  { cuentaId, sucursalId, operacionId }: { readonly cuentaId: string; readonly sucursalId: string; readonly operacionId: string | null },
  vendido: Pick<repoVentaEntera.VentaCobrada, 'renglones'>,
  platillos: readonly ParteDeRenglon[],
  seVende: SeVende,
): Promise<void> {
  const { organizacionId, empleoId } = ambito;
  const vuelven = platillos.filter(({ id }) => seVende.get(id) === true);
  if (vuelven.length === 0) return;
  const gastado = await repoGastoVendido.gastoConCosto(tx, organizacionId, vuelven.map(({ id }) => id));
  const movimientos = vuelven.flatMap(({ id, cantidad: estas }) => {
    const renglon = vendido.renglones.find((uno) => uno.id === id);
    if (renglon === undefined) return [];
    const partes = { todas: renglon.cantidad, ya: renglon.devuelta, estas };
    return gastado
      .filter((uno) => uno.renglonId === id)
      .map(({ insumoId, cantidad, costo }) => ({
        insumoId,
        tipo: 'devolucion' as const,
        cantidad: parteDe(veces(cantidad, renglon.cantidad), partes),
        costo,
        operacionId,
        renglonId: id,
        referencia: { tipo: 'orden' as const, id: cuentaId },
        nota: NOTA,
      }));
  });
  const almacenId = await repoExistencias.almacenDe(tx, organizacionId, sucursalId);
  await repoExistencias.moverExistencia(tx, { organizacionId, almacenId, empleadoId: empleoId, ahora }, movimientos);
}

/** Se deshizo la devolución: lo que había vuelto sale otra vez, al mismo costo. Lo que se contó después sigue valiendo. */
export async function volverASacar(
  { tx, ambito, ahora }: Contexto,
  { cuentaId, operacionId, contraria }: { readonly cuentaId: string; readonly operacionId: string; readonly contraria: string },
): Promise<void> {
  const { organizacionId, empleoId } = ambito;
  const vuelto = await repoExistencias.movimientosDe(tx, organizacionId, operacionId);
  for (const almacenId of new Set(vuelto.map((uno) => uno.almacenId))) {
    const suyos = vuelto.filter((uno) => uno.almacenId === almacenId);
    await repoExistencias.moverExistencia(
      tx,
      { organizacionId, almacenId, empleadoId: empleoId, ahora },
      suyos.map(({ insumoId, renglonId, cantidad, costo, ocurrioEn }) => ({
        insumoId,
        tipo: 'ajuste',
        cantidad: veces(cantidad, '-1'),
        costo,
        operacionId: contraria,
        renglonId,
        referencia: { tipo: 'orden', id: cuentaId },
        ocurrioEn,
      })),
    );
  }
}
