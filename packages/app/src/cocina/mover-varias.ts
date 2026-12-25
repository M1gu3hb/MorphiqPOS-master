import { CODIGOS_ERROR, ErrorDominio, type PlatillosDeVarias } from '@morphiqpos/contracts';
import { repoCocina, type repoCuentas } from '@morphiqpos/data';
import {
  avanzarPlatillo,
  cuentaAbierta,
  cuentaPorCobrar,
  estadoAlTerminar,
  regresarPlatillo,
  type EstadoDePlatillo,
} from '@morphiqpos/domain/cocina';

import { apartarVariasCuentas, type CuentaConSusMesas, type EnServicio } from '../mesas/apartar.ts';
import { exigirQueSePuedaEntregar } from '../para-llevar/reglas.ts';
import { ponerAlDia } from './al-dia.ts';

/** Mueve platillos de una o de varias cuentas. Lo usan la pantalla de cocina y el teléfono de una estación. */

export interface PlatillosDeUna {
  readonly cuentaId: string;
  readonly ids: readonly string[];
}
interface Cambio {
  readonly id: string;
  readonly desde: EstadoDePlatillo;
  readonly estado: EstadoDePlatillo;
}
/** Lo que se contesta, y lo que cambió de verdad, para el rastro. */
export interface Hecho extends PlatillosDeVarias {
  readonly cambios: readonly { readonly cuentaId: string; readonly platillos: readonly Cambio[] }[];
}

type Regla = (desde: EstadoDePlatillo, cuenta: repoCuentas.CuentaApartada) => EstadoDePlatillo;

export function moverVarias(
  ctx: EnServicio,
  platillos: readonly PlatillosDeUna[],
  hacia: 'en_preparacion' | 'listo' | 'entregado',
  hechoEn?: string | null,
): Promise<Hecho> {
  // El reloj del aparato puede ir adelantado: nada salió después de ahora.
  const cuando = new Date(Math.min(ctx.ahora.getTime(), Date.parse(hechoEn ?? '') || Infinity));
  return enCadaCuenta(ctx, platillos, cuando, (desde, cuenta) => {
    const estado = avanzarPlatillo(desde, hacia);
    if (estado === 'entregado') exigirQueSePuedaEntregar(cuenta);
    if (estado !== 'listo' || desde === 'listo') return estado;
    return estadoAlTerminar({
      cobrada: !cuentaPorCobrar(cuenta.estado),
      paraLlevar: cuenta.mesaId === null,
    });
  });
}

export const regresarVarias = (ctx: EnServicio, platillos: readonly PlatillosDeUna[]): Promise<Hecho> =>
  enCadaCuenta(ctx, platillos, ctx.ahora, (desde, cuenta) =>
    regresarPlatillo(desde, cuentaAbierta(cuenta.estado)),
  );

/** En cada cuenta, todo o nada; la que no se puede no detiene a las demás. Si no se pudo ninguna, es un rechazo. */
async function enCadaCuenta(
  ctx: EnServicio,
  platillos: readonly PlatillosDeUna[],
  cuando: Date,
  regla: Regla,
): Promise<Hecho> {
  const porCuenta = new Map<string, ReadonlySet<string>>();
  for (const { cuentaId, ids } of platillos) {
    porCuenta.set(cuentaId, new Set([...(porCuenta.get(cuentaId) ?? []), ...ids]));
  }
  const hechos: Hecho['cambios'][number][] = [];
  const rechazos: { readonly ids: readonly string[]; readonly error: ErrorDominio }[] = [];
  for (const apartada of await apartarVariasCuentas(ctx, [...porCuenta.keys()])) {
    const ids = [...(porCuenta.get(apartada.cuenta.id) ?? [])];
    try {
      const suyos = await mover(ctx, apartada, ids, cuando, regla);
      hechos.push({ cuentaId: apartada.cuenta.id, platillos: suyos });
    } catch (error) {
      // La regla se revisa antes de escribir: de una cuenta rechazada no se guardó nada.
      if (!(error instanceof ErrorDominio)) throw error;
      rechazos.push({ ids, error });
    }
  }
  const [primero] = rechazos;
  if (hechos.length === 0 && primero !== undefined) throw primero.error;
  return {
    movidos: hechos.flatMap((una) => una.platillos.map(({ id, estado }) => ({ id, estado }))),
    noSePudo: rechazos.flatMap(({ ids, error }) => ids.map((id) => ({ id, porque: error.message }))),
    cambios: hechos.map(({ cuentaId, platillos: suyos }) => ({
      cuentaId,
      platillos: suyos.filter(({ desde, estado }) => desde !== estado),
    })),
  };
}

async function mover(
  ctx: EnServicio,
  { cuenta, mesas }: CuentaConSusMesas,
  ids: readonly string[],
  cuando: Date,
  regla: Regla,
): Promise<readonly Cambio[]> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const todos = await repoCocina.platillosDeLaCuenta(tx, organizacionId, cuenta.id);
  const movidos = ids.map((platilloId) => {
    const platillo = todos.find((uno) => uno.id === platilloId);
    if (platillo === undefined) {
      throw new ErrorDominio(
        CODIGOS_ERROR.COMANDA_NO_ENCONTRADA,
        'Ese platillo ya no está en la comanda.',
      );
    }
    return { id: platillo.id, desde: platillo.estado, estado: regla(platillo.estado, cuenta) };
  });
  const cambian = movidos.filter((uno) => uno.estado !== uno.desde);
  for (const estado of new Set(cambian.map((uno) => uno.estado))) {
    const suyos = cambian.filter((uno) => uno.estado === estado).map((uno) => uno.id);
    await repoCocina.escribirPlatillos(tx, organizacionId, suyos, estado, ahora, cuando);
  }
  if (cambian.length > 0) await ponerAlDia(ctx, cuenta.id, mesas);
  return movidos;
}
