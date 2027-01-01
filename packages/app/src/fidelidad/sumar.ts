import type { CuentaPorSumar, MovimientoDeTarjeta } from '@morphiqpos/contracts';
import { repoCuentas, repoFidelidad } from '@morphiqpos/data';
import {
  esDeCuenta,
  loQueFalta,
  loQueSuma,
  permisoParaSumar,
  permisoParaSumarAMano,
  TOPES,
  type CuentaPagada,
} from '@morphiqpos/domain/fidelidad';
import { folioVisible } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { esDeAlguienDeAqui, esDeLaUnicaQueAutoriza } from './de-quien-es.ts';
import { subir, tomarTarjeta, type EnLaMano, type QuienMueve } from './en-la-mano.ts';
import { noSuma } from './no-suma.ts';
import { leerPrograma } from './programa.ts';

const comoCuenta = ({ consumo, rebaja, llevar, por }: repoFidelidad.CuentaCobrada): CuentaPagada => ({
  consumo: aNumero(consumo),
  rebaja: aNumero(rebaja),
  llevar,
  por,
});

/** Las que se pueden sumar en esta sucursal: cobradas hace poco y sin tarjeta. La última, primero. */
export const verCuentasPorSumar = definirComando({
  nombre: 'fidelidad.cuentas',
  entidad: 'orden',
  escribe: false,
  roles: DEL_PISO,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<readonly CuentaPorSumar[]> => {
    const { organizacionId } = ambito;
    const { programa } = await leerPrograma(tx, organizacionId);
    if (!programa.encendido) throw noSuma('apagado');
    const { prefijo } = await leerAjustes(tx, organizacionId, ahora);
    const cuentas = await repoFidelidad.cuentasPagadas(tx, organizacionId, {
      sucursalId: sucursalDe(ambito),
      desde: new Date(ahora.getTime() - TOPES.cuentaVieja),
      cuantas: 60,
    });
    return cuentas
      .filter(({ consumo }) => consumo > 0n)
      .map((una) => ({
        cuentaId: una.cuentaId,
        folio: una.folio === null ? null : folioVisible(una.serie, una.folio, prefijo),
        mesa: una.mesa,
        cuando: una.cuando.toISOString(),
        consumoCentavos: aNumero(una.consumo),
        suma: loQueSuma(programa, comoCuenta(una)).cuanto,
      }));
  },
});

/** Cuánto se consumió sale de la cuenta, que ya está apartada; nunca de la pantalla. */
export async function sumarCuenta(
  ctx: QuienMueve,
  mano: EnLaMano,
  cuentaId: string,
  fue: { readonly como?: 'codigo' | 'fijo' | 'telefono' | 'ticket'; readonly autorizaId?: string | null },
): Promise<MovimientoDeTarjeta> {
  const { organizacionId } = ctx.ambito;
  const { programa, deHoy, donde } = mano;
  const [cuenta] = await repoFidelidad.cuentasPagadas(ctx.tx, organizacionId, { cuentaId });
  if (cuenta === undefined || cuenta.consumo === 0n) throw noSuma('sin-cuenta');
  if (cuenta.usada) throw noSuma('cuenta-usada');
  if (ctx.ahora.getTime() - cuenta.cuando.getTime() > TOPES.cuentaVieja) throw noSuma('cuenta-vieja');
  const { porDia } = programa.topes;
  if (deHoy.filter(esDeCuenta).length >= porDia) throw noSuma('tope-dia', porDia);
  const { cuanto, consumo, regla } = loQueSuma(programa, comoCuenta(cuenta));
  if (consumo === 0) throw noSuma('no-cuenta');
  if (cuanto === 0) throw noSuma('no-llega', loQueFalta(programa, consumo));

  // Pasó donde se cobró, aunque la sume alguien desde otra sucursal.
  const aqui = { ...mano, donde: { ...donde, sucursalId: cuenta.sucursalId } };
  const base = { que: programa.como === 'puntos' ? 'puntos' : 'visita', de: programa.como } as const;
  const hecho = await subir(ctx, aqui, { ...base, cuanto, cuentaId, consumo, cobrado: aNumero(cuenta.consumo), regla }, fue);
  await repoFidelidad.usar(ctx.tx, organizacionId, cuentaId, hecho.movimiento);
  return hecho;
}

/**
 * Suma una cuenta ya cobrada a la tarjeta de su cliente. En la de alguien del equipo, lo autoriza gerencia; en la de la
 * dueña, si no hay nadie más, ella con su PIN.
 */
export const sumar = definirComando({
  nombre: 'fidelidad.sumar',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ tarjeta: id, cuentaId: id, lectura: id.optional() }),
  ejecutar: async (ctx: Contexto, { tarjeta, cuentaId, lectura }): Promise<MovimientoDeTarjeta> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    await repoCuentas.apartarCuentas(tx, organizacionId, [cuentaId]);
    const mano = await tomarTarjeta(ctx, tarjeta, sucursalDe(ambito));
    const suya = await esDeLaUnicaQueAutoriza(ctx, tarjeta);
    const permiso = suya ? 'con_pin' : permisoParaSumar(rol, await esDeAlguienDeAqui(ctx, tarjeta));
    const responde = exigirPermiso(ctx, permiso);
    const autorizaId = permiso === 'libre' ? null : responde;

    const leida =
      lectura === undefined
        ? null
        : await repoFidelidad.lecturaVigente(tx, { tarjetaId: tarjeta, empleadoId: empleoId, ahora }, { id: lectura });
    const como = leida === null ? 'telefono' : leida.fijo ? 'fijo' : 'codigo';
    const hecho = await ctx.paso('sumar', () => sumarCuenta(ctx, mano, cuentaId, { como, autorizaId }));
    ctx.auditar({ entidadId: tarjeta, payload: { ...hecho, ...(suya && { enLaSuya: true }) } });
    return hecho;
  },
});

/** Sin cuenta: con motivo, con tope y con el nombre de quien lo hizo. */
export const sumarAMano = definirComando({
  nombre: 'fidelidad.sumar_a_mano',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  entrada: z.object({
    tarjeta: id,
    cuanto: z.number().int().min(1).max(100_000),
    motivo: z.string().trim().min(4).max(140),
  }),
  ejecutar: async (ctx: Contexto, { tarjeta, cuanto, motivo }): Promise<MovimientoDeTarjeta> => {
    const { tx, ambito } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    const mano = await tomarTarjeta(ctx, tarjeta, sucursalDe(ambito));
    const { como: de } = mano.programa;
    if (cuanto > TOPES.mano[de].tope) throw noSuma('tope-mano', TOPES.mano[de].tope);
    const permiso = permisoParaSumarAMano(rol, {
      de,
      cuanto,
      enLaTarjeta: mano.deHoy.filter(({ que }) => que === 'mano').length,
      deEstaPersona: await repoFidelidad.vecesAMano(tx, organizacionId, empleoId, mano.donde.hoy),
      delEquipo: await esDeAlguienDeAqui(ctx, tarjeta),
    });
    const responde = exigirPermiso(ctx, permiso);
    const autorizaId = permiso === 'libre' ? null : responde;
    const hecho = await subir(ctx, mano, { que: 'mano', de, cuanto }, { motivo, autorizaId });
    ctx.auditar({ entidadId: tarjeta, payload: { ...hecho } });
    return hecho;
  },
});
