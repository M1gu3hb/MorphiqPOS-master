import { CODIGOS_ERROR, ErrorDominio, esErrorDominio } from '@morphiqpos/contracts';
import { repoCuentas, repoReservas, repoSala } from '@morphiqpos/data';
import { exigirMesaDisponible } from '@morphiqpos/domain/sala';
import { z } from 'zod';

import type { Ajustes } from '../ajustes.ts';
import { apartarParaPedir } from '../caja/elegir.ts';
import { definirComando } from '../definicion.ts';
import { id, personasEntrada } from '../entradas.ts';
import { seguirLaCuenta } from '../portal/seguir.ts';
import { hoyEnLinea, type EnLinea } from '../reservas/estorba.ts';
import {
  apartarMesas,
  comoDeSala,
  grupoDe,
  principalDe,
  quien,
  type Apartado,
  type Contexto,
  type EnServicio,
} from './apartar.ts';
import { exigirQueAtienda } from './atiende.ts';
import { aNombreDeQuien, quienLaTieneDeFijo } from './de-fijo.ts';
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
  /** Ya era suya desde antes: se les da aunque hayan cerrado su sección. */
  readonly yaEraSuya?: boolean;
  /** A nombre de quién queda. Sin decirlo, lo dice `aNombreDeQuien`. */
  readonly atiendeId?: string | undefined;
  /** Se abre al confirmar lo que pidieron: la caja o la gerencia no se quedan con ella, y puede no ser de nadie. */
  readonly dePaso?: boolean;
}

/**
 * Sienta gente en una mesa libre o reservada y le abre su cuenta. En un grupo de mesas vacías, la abre
 * para todo el grupo. No revisa cuántos caben: la gente se aprieta, y eso lo decide quien los sienta.
 */
export const abrirPara = async (ctx: Contexto, quienes: QuienSeSienta) =>
  abrirApartada(ctx, await apartarMesas(ctx, [quienes.mesaId]), quienes);

/** Con la mesa ya apartada. También dice cuáles eran, qué reserva traía y a nombre de quién quedó, si no es de quien la abrió. */
export async function abrirApartada(
  ctx: Contexto,
  { mesas, ajustes }: Apartado,
  { mesaId, personas, nombre, enLinea, yaEraSuya = false, atiendeId: pedido, dePaso = false }: QuienSeSienta,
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
  if (pedido !== undefined) await exigirQueAtienda(ctx, pedido, principal.sucursalId);
  const grupo = grupoDe(mesas, principal);
  const deLaCasa = nombre === undefined ? grupo.flatMap((mesa) => mesa.reserva ?? []) : [];
  const laEsperaban = yaEraSuya || deLaCasa.length > 0;
  for (const mesa of grupo) {
    // La reserva no estorba: es a quien se está sentando. Y a quien la esperaba no le cierra su sección.
    const suya = { ...comoDeSala(mesa), reserva: null, ...(laEsperaban && { cerrada: null }) };
    exigirMesaDisponible(suya, 0, ajustes.hoy);
    enLinea?.(mesa.id, { personas });
  }

  const atiendeId = pedido ?? (await aNombreDeQuien(ctx, principal, grupo, dePaso));
  const cuentaId = await crearSuCuenta(ctx, ajustes, {
    principal,
    personas,
    atiendeId,
    terminalId: ambito.terminalId,
    nombre: nombre ?? deLaCasa[0]?.nombre ?? null,
  });
  await ctx.paso('ocupar_mesa', async () => {
    await ocuparlas(ctx, grupo, { principal, personas, atiendeId, cuentaId });
    for (const reserva of deLaCasa) {
      await repoReservas.cerrar(tx, ambito.organizacionId, reserva.id, 'sentada', ahora);
    }
  });
  await siguenLosDelPortal(ctx, ajustes, grupo, { principal, cuentaId });
  return {
    cuentaId,
    mesaId: principal.id,
    mesas: grupo.map((mesa) => mesa.numero),
    reserva: deLaCasa[0]?.id ?? null,
    ...(atiendeId !== ambito.empleoId && { atiendeId }),
  };
}

interface SeSientan {
  readonly principal: repoSala.MesaApartada;
  readonly personas: number;
  readonly atiendeId: string | null;
}

async function crearSuCuenta(
  { tx, ambito, ahora }: EnServicio,
  ajustes: Ajustes,
  {
    principal,
    personas,
    atiendeId,
    terminalId,
    nombre,
  }: SeSientan & { readonly terminalId: string | null; readonly nombre: string | null },
): Promise<string> {
  const { organizacionId } = ambito;
  const unionId = await repoSala.unionAbierta(tx, organizacionId, principal.id);
  const cuentaId = await repoCuentas.crearCuenta(tx, {
    organizacionId,
    sucursalId: principal.sucursalId,
    terminalId,
    mesaId: principal.id,
    personas,
    atiendeId,
    nombre,
    unionId,
    iva: ajustes.impuesto,
    ahora,
  });
  if (unionId !== null) await repoSala.ponerCuentaALaUnion(tx, organizacionId, unionId, cuentaId);
  return cuentaId;
}

async function ocuparlas(
  ctx: EnServicio,
  grupo: readonly repoSala.MesaApartada[],
  { principal, personas, atiendeId, cuentaId }: SeSientan & { readonly cuentaId: string },
): Promise<void> {
  for (const mesa of grupo) {
    const esLaPrincipal = mesa.id === principal.id;
    await repoSala.escribirMesa(
      ctx.tx,
      mesa,
      {
        estado: 'esperando_orden',
        cuentaId: esLaPrincipal ? cuentaId : null,
        personas: esLaPrincipal ? personas : 0,
        ocupadaDesde: ctx.ahora,
        atiendeId,
      },
      quien(ctx),
    );
  }
}

/** Quien ya pedía desde su teléfono, con la mesa sin abrir, sigue en esta cuenta. */
const siguenLosDelPortal = (
  ctx: EnServicio,
  ajustes: Ajustes,
  grupo: readonly repoSala.MesaApartada[],
  { principal, cuentaId }: { readonly principal: repoSala.MesaApartada; readonly cuentaId: string },
) =>
  seguirLaCuenta(ctx, ajustes, {
    cuentas: [],
    mesas: grupo.map(({ id: mesaId }) => mesaId),
    hacia: { cuentaId, mesaId: principal.id, sucursalId: principal.sucursalId },
    dice: null,
  });

/**
 * La abre la mesa misma, con lo que pidió desde su teléfono. Sólo si cualquiera podría sentarse ahí en ese momento: la reservada, la
 * que está por limpiar o la de una sección cerrada espera a que la abra alguien del restaurante. Queda a nombre de quien la tiene de
 * fijo, si alguien la tiene. Devuelve su cuenta, o nulo si no la abrió.
 *
 * `enLinea` se toma antes que la mesa (`hoyEnLinea`), y la caja, después de ella y antes que su gente.
 */
export async function abrirDesdeElTelefono(
  ctx: EnServicio,
  { mesas, ajustes }: Apartado,
  { mesaId, personas, enLinea }: { readonly mesaId: string; readonly personas: number; readonly enLinea: EnLinea },
): Promise<string | null> {
  const principal = principalDe(mesas, mesaId);
  if (principal.cuentaId !== null) return null;
  const grupo = grupoDe(mesas, principal);
  if (!sePuedenSentar(grupo, ajustes, enLinea, personas)) return null;
  await apartarParaPedir(ctx, ajustes, principal.sucursalId);
  const quienes = { principal, personas, atiendeId: await quienLaTieneDeFijo(ctx, principal, grupo) };
  const cuentaId = await crearSuCuenta(ctx, ajustes, { ...quienes, terminalId: null, nombre: null });
  await ocuparlas(ctx, grupo, { ...quienes, cuentaId });
  await siguenLosDelPortal(ctx, ajustes, grupo, { principal, cuentaId });
  return cuentaId;
}

function sePuedenSentar(
  grupo: readonly repoSala.MesaApartada[],
  ajustes: Ajustes,
  enLinea: EnLinea,
  personas: number,
): boolean {
  try {
    for (const mesa of grupo) {
      exigirMesaDisponible(comoDeSala(mesa), 0, ajustes.hoy);
      enLinea(mesa.id, { personas });
    }
    return true;
  } catch (error) {
    if (esErrorDominio(error) && error.codigo === CODIGOS_ERROR.MESA_NO_DISPONIBLE) return false;
    throw error;
  }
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
    const { mesas, reserva, atiendeId, ...abierta } = await abrirPara(ctx, { mesaId, personas, enLinea, atiendeId: meseroId });
    ctx.auditar({
      entidadId: abierta.mesaId,
      payload: { cuentaId: abierta.cuentaId, mesas, reserva, aunqueReservada, meseroId, atiendeId },
    });
    return abierta;
  },
});
