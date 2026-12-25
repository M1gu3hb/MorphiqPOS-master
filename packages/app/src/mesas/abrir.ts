import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoCuentas, repoReservas, repoSala } from '@morphiqpos/data';
import { exigirMesaDisponible } from '@morphiqpos/domain/sala';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id, personasEntrada } from '../entradas.ts';
import { seguirLaCuenta } from '../portal/seguir.ts';
import { hoyEnLinea, type EnLinea } from '../reservas/estorba.ts';
import { apartarMesas, comoDeSala, grupoDe, principalDe, quien, type Apartado, type Contexto } from './apartar.ts';
import { exigirQueAtienda } from './atiende.ts';
import { DEL_PISO } from './roles.ts';

export interface MesaAbierta {
  readonly cuentaId: string;
  readonly mesaId: string;
}

interface QuienSeSienta {
  readonly mesaId: string;
  readonly personas: number;
  /** De quien reservó en línea. Sin decirlo, se sienta a quien el equipo le apartó esa mesa. */
  readonly nombre?: string | null;
  /** Sin decirlo, no se revisa si alguien la reservó en línea. */
  readonly enLinea?: EnLinea | undefined;
  /** A nombre de quién queda. Sin decirlo, de quien la abre. */
  readonly atiendeId?: string | undefined;
}

/**
 * Sienta gente en una mesa libre o reservada y le abre su cuenta. En un grupo de mesas vacías, la abre
 * para todo el grupo. No revisa cuántos caben: la gente se aprieta, y eso lo decide quien los sienta.
 */
export const abrirPara = async (ctx: Contexto, quienes: QuienSeSienta) =>
  abrirApartada(ctx, await apartarMesas(ctx, [quienes.mesaId]), quienes);

/** Con la mesa ya apartada. También dice cuáles eran y qué reserva traía. */
export async function abrirApartada(
  ctx: Contexto,
  { mesas, ajustes }: Apartado,
  { mesaId, personas, nombre, enLinea, atiendeId = ctx.ambito.empleoId }: QuienSeSienta,
) {
  const { tx, ambito, ahora } = ctx;
  const principal = principalDe(mesas, mesaId);
  if (principal.cuentaId !== null) {
    throw new ErrorDominio(
      CODIGOS_ERROR.MESA_YA_ABIERTA,
      `La mesa ${String(principal.numero)} ${await deQuienEs(ctx, principal.atiendeId)}.`,
      { cuentaId: principal.cuentaId },
    );
  }
  if (atiendeId !== ambito.empleoId) await exigirQueAtienda(ctx, atiendeId, principal.sucursalId);
  const grupo = grupoDe(mesas, principal);
  for (const mesa of grupo) {
    // La reserva no estorba: es a quien se está sentando.
    exigirMesaDisponible({ ...comoDeSala(mesa), reserva: null }, 0, ajustes.hoy);
    enLinea?.(mesa.id, { personas });
  }

  const deLaCasa = nombre === undefined ? grupo.flatMap((mesa) => mesa.reserva ?? []) : [];
  const unionId = await repoSala.unionAbierta(tx, ambito.organizacionId, principal.id);
  const cuentaId = await repoCuentas.crearCuenta(tx, {
    organizacionId: ambito.organizacionId,
    sucursalId: principal.sucursalId,
    terminalId: ambito.terminalId,
    mesaId: principal.id,
    personas,
    atiendeId,
    nombre: nombre ?? deLaCasa[0]?.nombre ?? null,
    unionId,
    iva: ajustes.impuesto,
    ahora,
  });
  if (unionId !== null) {
    await repoSala.ponerCuentaALaUnion(tx, ambito.organizacionId, unionId, cuentaId);
  }
  await ctx.paso('ocupar_mesa', async () => {
    for (const mesa of grupo) {
      await repoSala.escribirMesa(
        tx,
        mesa,
        {
          estado: 'esperando_orden',
          cuentaId: mesa.id === principal.id ? cuentaId : null,
          personas: mesa.id === principal.id ? personas : 0,
          ocupadaDesde: ahora,
          atiendeId,
        },
        quien(ctx),
      );
    }
    for (const reserva of deLaCasa) {
      await repoReservas.cerrar(tx, ambito.organizacionId, reserva.id, 'sentada', ahora);
    }
  });
  // Quien ya pedía desde su teléfono, con la mesa sin abrir, sigue en esta cuenta.
  await seguirLaCuenta(ctx, ajustes, {
    cuentas: [],
    mesas: grupo.map((mesa) => mesa.id),
    hacia: { cuentaId, mesaId: principal.id, sucursalId: principal.sucursalId },
    dice: null,
  });
  return {
    cuentaId,
    mesaId: principal.id,
    mesas: grupo.map((mesa) => mesa.numero),
    reserva: deLaCasa[0]?.id ?? null,
  };
}

/** Para quien llegó tarde: «ya la abrió Ana». */
async function deQuienEs({ tx, ambito }: Contexto, atiendeId: string | null): Promise<string> {
  if (atiendeId === ambito.empleoId) return 'ya está abierta a tu nombre';
  const nombre = atiendeId && (await repoSala.nombreDelEmpleo(tx, ambito.organizacionId, atiendeId));
  return `ya la abrió ${nombre || 'alguien más'}`;
}

export const abrirMesa = definirComando({
  nombre: 'mesa.abrir',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas', meseroId: 'empleos' },
  /**
   * `aunqueReservada`: alguien la reservó en línea y se decidió sentar a otros. A los que reservaron se les pone otra mesa.
   * `meseroId`: queda a nombre de otra persona del piso.
   */
  entrada: z.object({
    mesaId: id,
    personas: personasEntrada,
    meseroId: id.optional(),
    aunqueReservada: z.literal(true).optional(),
  }),
  ejecutar: async (
    ctx: Contexto,
    { mesaId, personas, meseroId, aunqueReservada },
  ): Promise<MesaAbierta> => {
    const enLinea = aunqueReservada === true ? undefined : await hoyEnLinea(ctx, mesaId);
    const quienes = { mesaId, personas, enLinea, atiendeId: meseroId };
    const { mesas, reserva, ...abierta } = await abrirPara(ctx, quienes);
    ctx.auditar({
      entidadId: abierta.mesaId,
      payload: { cuentaId: abierta.cuentaId, mesas, reserva, aunqueReservada, meseroId },
    });
    return abierta;
  },
});
