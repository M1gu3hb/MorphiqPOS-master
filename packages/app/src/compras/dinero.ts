import { CODIGOS_ERROR, ErrorDominio, FORMAS_DE_PAGAR, type CajaQuePaga } from '@morphiqpos/contracts';
import { repoCajas, repoPapeles } from '@morphiqpos/data';
import {
  deshacerMovimiento as contrario,
  exigirCajaAbierta,
  permisoParaPagar,
  prepararMovimiento,
} from '@morphiqpos/domain/caja';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { comoMovimiento, corteDe, seCuentaACiegas } from '../caja/corte.ts';
import { apartarCaja, comoCajaDelTurno, exigirCaja, exigirSiEsAjena } from '../caja/elegir.ts';
import { deSalida } from '../caja/mover.ts';
import { aNumero, centavosEntrada, id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';

/** De dónde sale el dinero de una nota, y cómo regresa si se deshace. */

const centavosPagados = centavosEntrada.refine((centavos) => centavos > 0);
const textoCorto = z.string().trim().min(1).max(80);

export const pagoEntrada = z.discriminatedUnion('forma', [
  z.object({ forma: z.literal('efectivo'), cajaId: id, centavos: centavosPagados }),
  z.object({
    forma: z.enum(['transferencia', 'tarjeta']),
    centavos: centavosPagados,
    referencia: textoCorto.nullable(),
  }),
  z.object({ forma: z.literal('de_su_bolsa'), centavos: centavosPagados, quien: textoCorto }),
]);
export type PagoPedido = z.infer<typeof pagoEntrada>;
/** Una nota se paga con lo que haga falta, pero no con más de unas cuantas partes. */
export const pagosEntrada = z.array(pagoEntrada).max(FORMAS_DE_PAGAR.length + 2);

export const sumaDePagos = (pagos: readonly PagoPedido[]): bigint =>
  pagos.reduce((suma, pago) => suma + BigInt(pago.centavos), 0n);

type Cajas = ReadonlyMap<string, repoCajas.CajaGuardada>;

/**
 * Aparta las cajas de las que va a salir efectivo. Van antes que los insumos.
 *
 * La de otro aparato lleva el PIN de gerencia, como todo lo que saca de una caja ajena. Al almacén no: nunca
 * tiene caja, y si el negocio lo dejó pagar es para esto.
 */
export async function apartarCajasQuePagan(
  ctx: Contexto,
  ajustes: Ajustes,
  pagos: readonly PagoPedido[],
): Promise<Cajas> {
  const { tx, ambito } = ctx;
  const { organizacionId, rol } = ambito;
  const salen = new Map<string, bigint>();
  for (const pago of pagos) {
    if (pago.forma !== 'efectivo') continue;
    salen.set(pago.cajaId, (salen.get(pago.cajaId) ?? 0n) + BigInt(pago.centavos));
  }
  if (salen.size === 0) return new Map();
  await repoCajas.apartarCajas(tx, organizacionId, [...salen.keys()], 'mover');
  const cajas = new Map<string, repoCajas.CajaGuardada>();
  for (const [cajaId, centavos] of salen) {
    const caja = await repoCajas.leerCaja(tx, organizacionId, cajaId);
    if (caja?.sucursalId !== sucursalDe(ambito)) {
      throw new ErrorDominio(CODIGOS_ERROR.CAJA_CERRADA, 'Esa caja no es de esta sucursal.');
    }
    exigirCajaAbierta(comoCajaDelTurno(caja));
    // Con la caja ya apartada: dos pagos a la vez no se brincan el límite.
    exigirPermiso(ctx, permisoParaPagar(rol, centavos, await deSalida(ctx, ajustes, cajaId)));
    if (rol !== 'almacen') exigirSiEsAjena(ctx, caja);
    cajas.set(cajaId, caja);
  }
  return cajas;
}

type Papel = Pick<repoPapeles.PapelGuardado, 'tipo' | 'id'>;

/** Anota un pago y lo que le toca a cada nota. Si es en efectivo, sale de su caja y se ve en su corte. */
export async function anotarPago(
  ctx: Contexto,
  cajas: Cajas,
  operacionId: string,
  pago: PagoPedido,
  reparto: readonly (Papel & { readonly centavos: bigint })[],
  { motivo, es }: { readonly motivo: string; readonly es: 'gasto' | 'pago_proveedor' },
): Promise<void> {
  const { tx, ambito, autoriza, ahora } = ctx;
  let movimientoId: string | null = null;
  if (pago.forma === 'efectivo') {
    const caja = exigirCaja(cajas.get(pago.cajaId) ?? null);
    const { esperadoCentavos } = await corteDe(ctx, caja);
    movimientoId = await repoCajas.anotarMovimiento(tx, {
      ...prepararMovimiento({ tipo: 'gasto', montoCentavos: pago.centavos, motivo }, esperadoCentavos),
      organizacionId: ambito.organizacionId,
      cajaId: caja.id,
      empleadoId: ambito.empleoId,
      autorizaId: autoriza?.empleoId ?? null,
      deshaceId: null,
      ahora,
      referencia: { tipo: es, id: operacionId },
    });
  }
  await repoPapeles.anotarPagos(
    tx,
    ambito.organizacionId,
    operacionId,
    {
      forma: pago.forma,
      movimientoId,
      referencia: 'referencia' in pago ? pago.referencia : null,
      quien: 'quien' in pago ? pago.quien : null,
      ahora,
    },
    reparto,
  );
}

/** Las cajas abiertas de la sucursal, con lo que debería haber en cada una, si quien pregunta lo puede ver. */
export async function cajasQuePagan(ctx: Contexto): Promise<readonly CajaQuePaga[]> {
  const { tx, ambito, ahora } = ctx;
  const ajustes = await leerAjustes(tx, ambito.organizacionId, ahora);
  const abiertas = await repoCajas.cajasAbiertas(tx, ambito.organizacionId, sucursalDe(ambito));
  const cajas: CajaQuePaga[] = [];
  for (const caja of abiertas) {
    const efectivoCentavos = (await seCuentaACiegas(ctx, caja, ajustes))
      ? null
      : Math.max(0, aNumero((await corteDe(ctx, caja)).esperadoCentavos));
    cajas.push({ id: caja.id, nombre: caja.nombre, efectivoCentavos });
  }
  return cajas;
}

/**
 * Regresa el efectivo que sacó una operación. Si su caja sigue abierta, vuelve a ella. Si ya se cortó, ese corte
 * está firmado y no se toca: el dinero entra a una abierta, y se devuelve cómo se llama para decirlo.
 */
export async function regresarEfectivo(
  ctx: Contexto,
  operacion: { readonly id: string },
  contraria: string,
  cajaId: string | undefined,
): Promise<string | null> {
  const { tx, ambito, autoriza, ahora } = ctx;
  const { organizacionId, empleoId } = ambito;
  const salieron = await repoPapeles.efectivoDe(tx, organizacionId, operacion.id);
  if (salieron.length === 0) return null;
  await repoCajas.apartarCajas(tx, organizacionId, [...new Set(salieron.map((uno) => uno.cajaId))], 'mover');

  let dineroEn: string | null = null;
  for (const { cajaId: suya, movimientoId } of salieron) {
    const caja = exigirCaja(await repoCajas.leerCaja(tx, organizacionId, suya));
    const movimiento = (await repoCajas.movimientosDe(tx, organizacionId, suya)).find((uno) => uno.id === movimientoId);
    if (movimiento === undefined) throw new Error('El pago dice que salió de una caja que no lo tiene.');
    const entra = contrario(comoMovimiento(movimiento), movimiento.deshecho, 0n);
    const cortada = caja.cierre !== null;
    const donde = cortada ? await laAbierta(ctx, cajaId) : caja;
    await repoCajas.anotarMovimiento(tx, {
      ...entra,
      // En otra caja es dinero que entra. No corrige nada de esa caja.
      tipo: cortada ? 'deposito' : entra.tipo,
      organizacionId,
      cajaId: donde.id,
      empleadoId: empleoId,
      autorizaId: autoriza?.empleoId ?? null,
      deshaceId: cortada ? null : movimientoId,
      ahora,
      referencia: { tipo: 'gasto', id: contraria },
    });
    if (cortada) dineroEn = donde.nombre;
  }
  return dineroEn;
}

/** La caja abierta donde entra el dinero de una que ya se cortó. */
async function laAbierta(ctx: Contexto, cajaId: string | undefined): Promise<repoCajas.CajaGuardada> {
  const { tx, ambito, ahora } = ctx;
  const ajustes = await leerAjustes(tx, ambito.organizacionId, ahora);
  const caja = await apartarCaja(ctx, ajustes, sucursalDe(ambito), cajaId, 'cobrar');
  if (caja === null || caja.cierre !== null) {
    throw new ErrorDominio(
      CODIGOS_ERROR.CAJA_CERRADA,
      'La caja que lo pagó ya se cortó. Abre una para que ahí entre el dinero.',
    );
  }
  return caja;
}
