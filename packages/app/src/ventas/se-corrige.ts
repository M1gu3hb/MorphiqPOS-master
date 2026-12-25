import type { FormaCobrada } from '@morphiqpos/contracts';
import { repoCajas, type repoCobros } from '@morphiqpos/data';
import { permisoParaCorregirPago } from '@morphiqpos/domain/caja';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';

import type { Contexto } from '../mesas/apartar.ts';

/** Lo que se regresa desde una venta. Con otras formas cobraba el motor de antes. */
const FORMAS: readonly string[] = repoCajas.FORMAS;
export type PagoVigente = repoCobros.PagoCobrado & { readonly metodo: FormaCobrada };
export const esForma = (pago: repoCobros.PagoCobrado): pago is PagoVigente => FORMAS.includes(pago.metodo);

interface ComoSeCorrige {
  readonly como: 'toque' | 'permiso' | 'no';
  /** Por qué no. */
  readonly no: string | null;
}

/**
 * Sólo mientras la caja donde entró siga abierta: su corte cambia solo, sin una devolución y una venta que nunca
 * pasaron. Uno ya firmado no se mueve.
 */
export function comoSeCorrige(
  { ambito, ahora }: Pick<Contexto, 'ambito' | 'ahora'>,
  estado: string,
  pago: repoCobros.PagoCobrado,
  caja: Pick<repoCajas.CajaGuardada, 'cierre'> | null,
): ComoSeCorrige {
  const no = porQueNo(estado, pago, caja);
  if (no !== null) return { como: 'no', no };
  const permiso = permisoParaCorregirPago(ambito.rol, {
    esSuyo: pago.cobraId === ambito.empleoId,
    hace: ahora.getTime() - pago.cobradoEn.getTime(),
  });
  if (permiso === 'no') return { como: 'no', no: 'Eso lo corrige quien cobra.' };
  return { como: permiso === 'libre' ? 'toque' : 'permiso', no: null };
}

function porQueNo(
  estado: string,
  pago: repoCobros.PagoCobrado,
  caja: Pick<repoCajas.CajaGuardada, 'cierre'> | null,
): string | null {
  if (cuentaPorCobrar(estado)) return 'Todavía se está cobrando: el pago se quita desde la cuenta.';
  if (estado !== 'pagada') return 'Esa venta ya no está cobrada.';
  if (pago.metodo === 'anticipo') return 'Es su anticipo: no entró por la caja.';
  if (!esForma(pago)) return 'Ese pago no entró en efectivo, tarjeta ni transferencia.';
  if (pago.enParte) return 'De ese pago ya se devolvió algo.';
  if (caja === null) return 'No se sabe en qué caja entró.';
  return caja.cierre === null ? null : 'Su caja ya hizo el corte.';
}
