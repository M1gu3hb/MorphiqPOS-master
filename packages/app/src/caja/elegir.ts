import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoCajas } from '@morphiqpos/data';
import { conPinDeGerencia } from '@morphiqpos/domain';
import type { CajaDelTurno } from '@morphiqpos/domain/caja';
import { cajaPendienteDeCorte } from '@morphiqpos/domain/tiempo';

import type { Ajustes } from '../ajustes.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto, EnServicio } from '../mesas/apartar.ts';

/** La caja como la entienden sus reglas. */
export function comoCajaDelTurno(caja: repoCajas.CajaGuardada): CajaDelTurno {
  return { nombre: caja.nombre, abiertaEn: caja.abiertaEn, cerradaEn: caja.cierre?.cerradaEn ?? null };
}

/** ¿Se quedó abierta de otro día? Ya no cobra: espera su corte. */
export function esperaSuCorte(
  caja: repoCajas.CajaGuardada,
  ahora: Date,
  ajustes: Ajustes,
): boolean {
  return caja.cierre === null && cajaPendienteDeCorte(caja.abiertaEn, ahora, ajustes);
}

/**
 * En cuáles podría trabajar este aparato: la suya de hoy; si no, la suya aunque espere su corte; y si no
 * tiene, las de la sucursal. Una que espera su corte nunca le estorba a una que sí cobra.
 */
export function cajasPosibles(
  { ambito, ahora }: Contexto,
  ajustes: Ajustes,
  abiertas: readonly repoCajas.CajaGuardada[],
): readonly repoCajas.CajaGuardada[] {
  const deHoy = abiertas.filter((caja) => !esperaSuCorte(caja, ahora, ajustes));
  const suya = [...deHoy, ...abiertas].find((caja) => caja.terminalId === ambito.terminalId);
  if (suya !== undefined) return [suya];
  return deHoy.length > 0 ? deHoy : abiertas;
}

/**
 * En qué caja se trabaja: la que se pidió o, sin pedir ninguna, la única posible. Con varias hay que decir
 * cuál: el dinero se cuenta en un cajón, no en la sucursal.
 *
 * Nula si no hay ninguna abierta.
 */
export function elegirCaja(
  abiertas: readonly repoCajas.CajaGuardada[],
  posibles: readonly repoCajas.CajaGuardada[],
  cajaId?: string,
): repoCajas.CajaGuardada | null {
  if (cajaId !== undefined) return abiertas.find((caja) => caja.id === cajaId) ?? null;
  if (posibles.length > 1) {
    throw new ErrorDominio(
      CODIGOS_ERROR.CAJA_SIN_ELEGIR,
      'Hay más de una caja abierta: elige cuál.',
      { cajas: posibles.length },
    );
  }
  return posibles[0] ?? null;
}

/** La caja de otro aparato es dinero ajeno: sacar de ella lleva el PIN de gerencia, igual que traerla. */
export function exigirSiEsAjena(ctx: Contexto, caja: repoCajas.CajaGuardada): void {
  const { rol, terminalId } = ctx.ambito;
  if (caja.terminalId !== terminalId) exigirPermiso(ctx, conPinDeGerencia(rol));
}

/**
 * Elige la caja y la aparta. Va después de la cuenta y sus mesas, y antes de los folios.
 *
 * Se vuelve a leer ya apartada: si alguien la cerró mientras tanto, aquí se ve cerrada. `tambien`: otras de las que hace falta sacar;
 * se apartan juntas y en orden, para que dos que sacan de las mismas no se esperen uno al otro.
 */
export async function apartarCaja(
  ctx: Contexto,
  ajustes: Ajustes,
  sucursalId: string,
  cajaId: string | undefined,
  para: 'cobrar' | 'mover',
  tambien: readonly string[] = [],
): Promise<repoCajas.CajaGuardada | null> {
  const { tx } = ctx;
  const { organizacionId } = ctx.ambito;
  const abiertas = await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId);
  const posibles = cajasPosibles(ctx, ajustes, abiertas);
  const caja = elegirCaja(abiertas, posibles, cajaId);
  if (caja === null) {
    if (cajaId === undefined) return null;
    // Se pidió una que no está abierta: se lee igual, para poder decir que ya se cerró. La de otra sucursal, no.
    const pedida = await repoCajas.leerCaja(tx, organizacionId, cajaId);
    return pedida?.sucursalId === sucursalId ? pedida : null;
  }
  await repoCajas.apartarCajas(tx, organizacionId, [caja.id, ...tambien], para);
  const apartada = await repoCajas.leerCaja(tx, organizacionId, caja.id);
  // Quien no tiene caja cobra en la que diga: meter dinero no lleva permiso. Sacarlo, sí.
  const leToca = para === 'cobrar' && posibles.includes(caja);
  if (apartada?.cierre === null && !leToca) exigirSiEsAjena(ctx, apartada);
  return apartada;
}

/**
 * Para agregar consumo a una mesa: con la última caja del día ya cerrada, no se puede hasta abrir otra. Antes
 * de abrir la primera sí: hay quien atiende antes.
 *
 * Aparta las abiertas compartidas: dos órdenes no se estorban, y el corte, que las quiere para él solo,
 * espera a que la orden termine y ve la mesa.
 */
export async function apartarParaPedir(
  { tx, ambito, ahora }: EnServicio,
  ajustes: Ajustes,
  sucursalId: string,
): Promise<void> {
  const { organizacionId } = ambito;
  const vistas = await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId);
  const ids = vistas.map((caja) => caja.id);
  await repoCajas.apartarCajas(tx, organizacionId, ids, 'cobrar');
  const abiertas = await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId);
  if (abiertas.some((caja) => !esperaSuCorte(caja, ahora, ajustes))) return;
  const ultima = await repoCajas.ultimaApertura(tx, organizacionId, sucursalId);
  if (ultima !== null && !cajaPendienteDeCorte(ultima, ahora, ajustes)) {
    throw new ErrorDominio(
      CODIGOS_ERROR.CAJA_CERRADA,
      'La caja de hoy ya se cerró: abre una para seguir pidiendo.',
    );
  }
}

/** Si la regla la dejó pasar, hay caja. */
export function exigirCaja(caja: repoCajas.CajaGuardada | null): repoCajas.CajaGuardada {
  if (caja === null) throw new ErrorDominio(CODIGOS_ERROR.CAJA_CERRADA, 'Primero abre la caja.');
  return caja;
}
