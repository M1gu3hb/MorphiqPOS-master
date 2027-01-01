import { randomUUID } from 'node:crypto';

import { esErrorDominio } from '@morphiqpos/contracts';
import { repoCarta, repoGastoVendido, type repoExistencias } from '@morphiqpos/data';
import { gastaUno, type Libro } from '@morphiqpos/domain/inventario';

import { leerLibro } from '../../inventario/libro.ts';
import { Rechazo } from '../../fallos.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { leerDeLaCarta } from '../../orden/lo-de-hoy.ts';
import { RECETA_COMPLETA } from '../../recetas/lo-que-cuesta.ts';
import type { Azar } from './azar.ts';
import type { RenglonHecho } from './filas.ts';
import type { CartaDeHoy, PedidoPlaneado, PlanDeCuenta } from './plan.ts';

/** Lo que vale, cuesta y gasta cada platillo de la carta de hoy. Se lee una vez para muchas cuentas. */
export interface Cocina {
  readonly prepara: (azar: Azar, plan: PlanDeCuenta) => readonly RenglonHecho[] | null;
  /** Lo que decía haber de cada insumo al que se le lleva cuenta. */
  readonly hay: ReadonlyMap<string, number>;
  /** Las recetas, y de qué se hace cada cosa. */
  readonly libro: Libro;
}

/** ¿Se negó una regla del negocio? Lo demás es un error de verdad. */
const loNegoUnaRegla = (error: unknown): boolean => esErrorDominio(error) || error instanceof Rechazo;

export async function leerLaCocina(ctx: Contexto, sucursalId: string, carta: CartaDeHoy): Promise<Cocina> {
  const { tx } = ctx;
  const { organizacionId } = ctx.ambito;
  const platillos = [...carta.orden, ...carta.llevar];
  const ids = [...new Set(platillos.map(({ id }) => id))];
  const opcionIds = [...new Set(platillos.flatMap(({ grupos }) => grupos.flatMap(({ opciones }) => opciones.map(({ id }) => id))))];
  const aqui = await leerDeLaCarta(ctx, { sucursalId, paraLlevar: false }, carta.orden.map(({ id }) => id));
  const llevar = await leerDeLaCarta(ctx, { sucursalId, paraLlevar: true }, carta.llevar.map(({ id }) => id));
  const estaciones = await repoCarta.estacionesDe(tx, organizacionId, ids);
  const { libro } = await leerLibro(tx, organizacionId, sucursalId, ids);
  const { medidas, opciones } = await repoGastoVendido.loQueGastan(tx, organizacionId, { productoIds: ids, opcionIds });
  const hay = new Map(libro.insumos.flatMap(({ id, existencia }) => (existencia === null ? [] : [[id, Number(existencia)] as const])));
  const recetaDe = new Map(medidas.map(({ id, recetaPb }) => [id, recetaPb]));

  const renglon = (pedido: PedidoPlaneado, ronda: number, deMesa: boolean, cancelado: RenglonHecho['cancelado']): RenglonHecho => {
    const { productoId, cantidad, medidaId, peso } = pedido;
    const { deLaCarta, vale } = (deMesa ? aqui : llevar)(productoId);
    const sale = vale({ cantidad, opciones: pedido.opciones, medidaId, peso, paraLlevar: false });
    const gasta = gastaUno(libro, productoId, {
      canal: deMesa ? 'aqui' : 'llevar',
      recetaPb: recetaDe.get(sale.medida?.id ?? '') ?? RECETA_COMPLETA,
      peso: sale.peso?.cuanto ?? null,
      opciones: pedido.opciones.flatMap((id) => opciones.get(id) ?? []),
    });
    return {
      id: randomUUID(),
      productoId,
      nombre: deLaCarta.nombre,
      area: deLaCarta.area,
      estacion: estaciones.get(productoId) ?? null,
      cantidad,
      vale: sale,
      gasta: [...gasta].filter(([insumoId]) => hay.has(insumoId)).map(([insumoId, cuanto]) => ({ insumoId, cantidad: cuanto })),
      ronda,
      cancelado,
    };
  };

  return {
    hay,
    libro,
    prepara: (azar, plan) => {
      const deMesa = plan.clase === 'mesa';
      const cual = loQueSeCancela(azar, plan);
      const estaba = plan.yaEstabaHecho === true ? 'listo' : 'pendiente';
      try {
        return plan.rondas.flatMap((ronda, r) => ronda.map((pedido, i) => renglon(pedido, r, deMesa, r === 0 && i === cual ? estaba : null)));
      } catch (error) {
        // Una combinación que la carta no deja pedir: esa cuenta no llega.
        if (loNegoUnaRegla(error)) return null;
        throw error;
      }
    },
  };
}

/** Cuál de la primera ronda, con el azar de esa cuenta todavía sin usar. Negativo: nada. */
export function loQueSeCancela(azar: Azar, { cancela, rondas: [primera = []] }: PlanDeCuenta): number {
  return cancela === null || primera.length < 2 ? -1 : azar.entre(0, primera.length - 1);
}

/** Cuánto se lleva del almacén una cuenta. Lo que se canceló sin empezar no gasta. */
export function seGasto(renglones: readonly RenglonHecho[]): ReadonlyMap<string, number> {
  const suma = new Map<string, number>();
  for (const { gasta, cantidad, cancelado } of renglones) {
    if (cancelado === 'pendiente') continue;
    for (const uno of gasta) suma.set(uno.insumoId, (suma.get(uno.insumoId) ?? 0) + Number(uno.cantidad) * cantidad);
  }
  return suma;
}

/** Cuánto se fue de cada insumo. */
export function loGastado(movimientos: readonly repoExistencias.MovimientoDeStock[]): ReadonlyMap<string, number> {
  const gastado = new Map<string, number>();
  for (const { insumoId, cantidad } of movimientos) {
    gastado.set(insumoId, (gastado.get(insumoId) ?? 0) - Number(cantidad));
  }
  return gastado;
}
