import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoAnticipos, repoCuentas, repoRenglones, repoSala } from '@morphiqpos/data';
import { exigirMesaDisponible } from '@morphiqpos/domain/sala';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarMesas, comoDeSala, grupoDe, principalDe, quien, type Contexto } from './apartar.ts';
import { cerrarLosQueEsperan, seAcaboSuVisita } from '../portal/seguir.ts';
import { DEL_PISO } from './roles.ts';

/** Deja vacías las mesas de una cuenta que ya se acabó: sin cuenta, sin gente y sin unir. */
export async function vaciarMesas(
  ctx: Contexto,
  mesas: readonly repoSala.MesaApartada[],
  estado: 'libre' | 'limpieza',
): Promise<void> {
  const principal = mesas.find((mesa) => mesa.unidaA === null);
  if (mesas.length > 1 && principal !== undefined) {
    await repoSala.cerrarUnion(ctx.tx, principal.id, quien(ctx));
  }
  for (const mesa of mesas) {
    await repoSala.escribirMesa(
      ctx.tx,
      mesa,
      { estado, cuentaId: null, personas: 0, ocupadaDesde: null, atiendeId: null, unidaA: null },
      quien(ctx),
    );
  }
  await seAcaboSuVisita(ctx, mesas.flatMap(({ cuentaId }) => cuentaId ?? []));
}

/**
 * Cancela la cuenta de unas mesas donde no consumieron, y las deja vacías. Con algo por cobrar no: se cobra o se cancela
 * platillo por platillo, con su motivo.
 */
export async function levantarSinConsumo(
  ctx: Contexto,
  { id: cuentaId, numero, mesas }: {
    readonly id: string;
    readonly numero: number;
    readonly mesas: readonly repoSala.MesaApartada[];
  },
  hacia: 'libre' | 'limpieza',
): Promise<void> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId, empleoId } = ambito;
  const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuentaId);
  if (renglones.some((renglon) => !renglon.anulada)) {
    throw new ErrorDominio(
      CODIGOS_ERROR.MESA_NO_LIBERABLE,
      `La mesa ${String(numero)} tiene una cuenta por cobrar.`,
      { cuentaId },
    );
  }
  await repoCuentas.cancelarCuenta(
    tx,
    organizacionId,
    cuentaId,
    'Mesa liberada sin consumo',
    empleoId,
    ahora,
  );
  await repoAnticipos.nadaUsado(tx, organizacionId, cuentaId, ahora);
  // Si algo salió de cocina y se canceló, la mesa se usó: hay que limpiarla.
  await vaciarMesas(ctx, mesas, renglones.some((r) => r.enviado) ? 'limpieza' : hacia);
}

/**
 * Suelta una mesa que ya no tiene gente. Si se abrió y no consumieron, su cuenta se cancela; con algo
 * por cobrar no se suelta: se cobra o se cancela platillo por platillo, con su motivo.
 *
 * Devuelve las mesas que soltó, o ninguna si ya estaba así.
 */
export async function soltar(
  ctx: Contexto,
  mesaId: string,
  hacia: 'libre' | 'limpieza',
): Promise<{ readonly mesaId: string }> {
  const { mesas, ajustes } = await apartarMesas(ctx, [mesaId]);
  const principal = principalDe(mesas, mesaId);
  const grupo = grupoDe(mesas, principal);
  const auditar = (soltadas: readonly repoSala.MesaApartada[], cuentaId: string | null) => {
    ctx.auditar({
      entidadId: mesaId,
      payload: { hacia, cuentaId, mesas: soltadas.map((mesa) => mesa.numero) },
    });
    return { mesaId };
  };

  if (principal.cuentaId === null) {
    // Un doble toque: ya está como se pide.
    if (grupo.every((mesa) => mesa.estado === hacia)) return auditar([], null);
    if (hacia === 'limpieza') {
      // Ensuciarla no quita su reserva: la espera limpia. Tampoco es darla, aunque su sección esté cerrada.
      for (const mesa of grupo) {
        exigirMesaDisponible({ ...comoDeSala(mesa), reserva: null, cerrada: null }, 0, ajustes.hoy);
      }
    }
    await vaciarMesas(ctx, grupo, hacia);
    await cerrarLosQueEsperan(ctx, grupo.map((mesa) => mesa.id));
    return auditar(grupo, null);
  }

  const { cuentaId, numero } = principal;
  await levantarSinConsumo(ctx, { id: cuentaId, numero, mesas: grupo }, hacia);
  return auditar(grupo, cuentaId);
}

const soloLaMesa = z.object({ mesaId: id });

export const liberarMesa = definirComando({
  nombre: 'mesa.liberar',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas' },
  entrada: soloLaMesa,
  ejecutar: async (ctx: Contexto, { mesaId }) => soltar(ctx, mesaId, 'libre'),
});

export const mesaPorLimpiar = definirComando({
  nombre: 'mesa.por_limpiar',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas' },
  entrada: soloLaMesa,
  ejecutar: async (ctx: Contexto, { mesaId }) => soltar(ctx, mesaId, 'limpieza'),
});
