import type { MovimientoDeInsumo, MovimientosDeInsumo, TipoDeMovimiento } from '@morphiqpos/contracts';
import { repoInventario } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { insumoEnPantalla } from './insumos.ts';
import { DEL_ALMACEN } from './roles.ts';

const POR_PAGINA = 40;
/** Dos instantes de la base, cuándo pasó y cuándo se guardó, y la clave de un renglón. */
const LUGAR = /^(?:\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?[+-]\d{2}(?::\d{2})?\|){2}.{1,80}$/;

/** Cómo se llama en la pantalla cada tipo de la base. Los del motor viejo caen en el que más se parece. */
const TIPOS: Readonly<Record<string, TipoDeMovimiento>> = {
  salida_venta: 'venta',
  consumo_servicio: 'venta',
  cancelacion: 'cancelacion',
  devolucion: 'devolucion',
  entrada_compra: 'compra',
  merma: 'merma',
  salida_consumo_interno: 'consumo',
  inventario_inicial: 'entrada',
  traspaso_entrada: 'entrada',
  traspaso_salida: 'consumo',
};
const DE_UNA_OPERACION: Readonly<Record<string, TipoDeMovimiento>> = {
  compra: 'compra',
  conteo: 'conteo',
  merma: 'merma',
  consumo: 'consumo',
  entrada: 'entrada',
  devolucion: 'devolucion',
};

const tipoDe = (uno: repoInventario.MovimientoGuardado): TipoDeMovimiento =>
  uno.esDeshacer
    ? 'deshecho'
    : (DE_UNA_OPERACION[uno.deQue ?? ''] ?? TIPOS[uno.tipo] ?? 'conteo');

/** Un ajuste que hizo el motor viejo es un conteo: así corregía lo que había. */
function deDonde(uno: repoInventario.MovimientoGuardado): MovimientoDeInsumo['de'] {
  const tipo = tipoDe(uno);
  const que = uno.esDeshacer ? DE_UNA_OPERACION[uno.deQue ?? ''] : tipo;
  if (que === 'venta' || que === 'cancelacion' || que === 'devolucion') {
    if (uno.cuentas !== 1) return { texto: `${String(uno.cuentas)} cuentas`, tipo: 'cuenta', id: null };
    const texto = uno.mesa === null ? 'Una cuenta' : `Mesa ${String(uno.mesa)}`;
    return { texto, tipo: 'cuenta', id: uno.cuentaId };
  }
  if (que === 'compra') {
    const nota = uno.nota === null ? 'Una nota' : `Nota ${uno.nota}`;
    const texto = uno.proveedor === null ? nota : `${nota} de ${uno.proveedor}`;
    return { texto, tipo: 'compra', id: uno.compraId };
  }
  if (que === 'conteo') return { texto: 'Conteo', tipo: 'conteo', id: uno.operacionId };
  const texto = uno.motivo ?? uno.escrito ?? (que === 'entrada' ? 'Llegó sin nota' : 'Sin motivo');
  return { texto, tipo: 'motivo', id: null };
}

const enPantalla = (uno: repoInventario.MovimientoGuardado): MovimientoDeInsumo => ({
  id: uno.clave,
  operacionId: uno.operacionId,
  cuando: uno.cuando.toISOString(),
  tipo: tipoDe(uno),
  cantidad: uno.cantidad,
  quedo: uno.quedo,
  valorCentavos: uno.valorCentavos === null ? null : aNumero(uno.valorCentavos),
  quien: uno.quien,
  de: deDonde(uno),
  deshecho: uno.deshecho,
});

/** Todo lo que le ha pasado a un insumo, de lo más nuevo a lo más viejo. */
export const verMovimientos = definirComando({
  nombre: 'inventario.movimientos',
  entidad: 'insumo',
  escribe: false,
  roles: DEL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({
    insumoId: id,
    /** Lo que trajo la página anterior en `sigue`. */
    sigue: z.string().regex(LUGAR).nullable().default(null),
  }),
  ejecutar: async (ctx: Contexto, { insumoId, sigue }): Promise<MovimientosDeInsumo> => {
    const { tx, ambito, ahora } = ctx;
    const insumo = await insumoEnPantalla(ctx, insumoId);
    const filas = await repoInventario.historiaDe(
      tx,
      ambito.organizacionId,
      sucursalDe(ambito),
      insumoId,
      { dia: await leerAjustes(tx, ambito.organizacionId, ahora), sigue, cuantos: POR_PAGINA + 1 },
    );
    const pagina = filas.slice(0, POR_PAGINA);
    return {
      insumo,
      movimientos: pagina.map(enPantalla),
      sigue: filas.length > POR_PAGINA ? (pagina.at(-1)?.lugar ?? null) : null,
    };
  },
});
