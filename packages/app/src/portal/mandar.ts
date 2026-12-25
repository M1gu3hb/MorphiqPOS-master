import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoCarta, repoPortalEnPiso, repoRenglones } from '@morphiqpos/data';
import { permisoParaCambiar } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id, personasEntrada, piezasEntrada } from '../entradas.ts';
import { Rechazo } from '../fallos.ts';
import { apartarParaPedir } from '../caja/elegir.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { abrirApartada } from '../mesas/abrir.ts';
import {
  apartarCuenta,
  apartarMesas,
  principalDe,
  type Contexto,
  type CuentaConSusMesas,
} from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { hoyEnLinea } from '../reservas/estorba.ts';
import { mandarLoNuevo, type EnviadoACocina } from '../orden/enviar.ts';
import { cuentaEnPantalla } from '../venta/ver-cuenta.ts';
import { aceptarLoDeAparte } from './aparte.ts';

/** Los renglones del portal que nadie ha visto. Con el portal apagado no hay dónde verlos: van con lo demás. */
export async function loQueNadieHaVisto(
  { tx }: Contexto,
  { cuenta, ajustes }: CuentaConSusMesas,
): Promise<ReadonlySet<string | null>> {
  return new Set(ajustes.portal.encendido ? await repoPortalEnPiso.sinVer(tx, cuenta.id) : []);
}

const yaNoEsEso = () =>
  new Rechazo('CONFLICTO_ESTADO', 'conflicto', {
    codigo: 'CONFLICTO_ESTADO',
    mensaje: 'Lo que pidieron cambió mientras lo veías. Revísalo otra vez.',
  });

/**
 * Manda a la cocina lo que pidió la mesa desde sus teléfonos: esos renglones y sólo ésos. Lo manda una persona: a la segunda
 * se le dice quién fue. Si la mesa estaba sin abrir, abrirla y mandar es una sola operación: o las dos o ninguna. Lo que
 * esperaba aparte por estar la cuenta ya pedida entra a ella en ese momento, y sólo eso.
 */
export const mandarLoQuePidieron = definirComando({
  nombre: 'portal.mandar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({
    mesaId: id,
    /** Los que se vieron, y cuántos de cada uno. */
    renglones: z
      .array(z.strictObject({ renglonId: id, cantidad: piezasEntrada }))
      .min(1)
      .max(240),
    /** Para cuántos, si la mesa está sin abrir. Si ya la abrió alguien, no se toca. */
    abrirPara: personasEntrada.optional(),
    /** Alguien la reservó en línea y se decidió sentar a estos. */
    aunqueReservada: z.literal(true).optional(),
  }),
  ejecutar: async (ctx: Contexto, { mesaId, renglones, abrirPara, aunqueReservada }): Promise<EnviadoACocina> => {
    // El día se aparta antes que las cuentas y las mesas.
    const enLinea = abrirPara === undefined || aunqueReservada === true ? undefined : await hoyEnLinea(ctx, mesaId);
    const apartado = await apartarMesas(ctx, [mesaId]);
    const abierta = principalDe(apartado.mesas, mesaId).cuentaId;
    if (abierta === null && abrirPara === undefined) {
      throw new ErrorDominio(
        CODIGOS_ERROR.CARRITO_SIN_CUENTA,
        'Esa mesa no se ha abierto: falta decir cuántos son.',
      );
    }
    const cuentaId =
      abierta ?? (await abrirApartada(ctx, apartado, { mesaId, personas: abrirPara ?? 1, enLinea })).cuentaId;
    const cuenta = await apartarCuenta(ctx, cuentaId);
    exigirPermiso(
      ctx,
      permisoParaCambiar(ctx.ambito.rol, 'agregar', {
        estadoDeLaCuenta: cuenta.cuenta.estado,
        enviado: false,
        esCortesia: false,
      }),
    );
    await entrarLoAceptado(ctx, cuenta, renglones);
    const salen = await losQueSeVieron(ctx, cuentaId, renglones);
    const { ronda, piezas } = await mandarLoNuevo(ctx, cuenta, ({ portalId }) => salen.has(portalId));
    ctx.auditar({
      entidadId: cuentaId,
      payload: { ronda, piezas, renglones: [...salen], abrio: abierta === null },
    });
    return { ronda, piezas, cuenta: await cuentaEnPantalla(ctx, cuentaId, cuenta.ajustes) };
  },
});

interface Visto {
  readonly renglonId: string;
  readonly cantidad: number;
}

/** De lo que se vio, lo que todavía no está en la comanda. Es agregarle platillos: vale la misma regla de la caja. */
async function entrarLoAceptado(
  ctx: Contexto,
  apartada: CuentaConSusMesas,
  vistos: readonly Visto[],
): Promise<void> {
  const { id: cuentaId, sucursalId } = apartada.cuenta;
  const enLaComanda = new Set(
    (await repoRenglones.leerRenglones(ctx.tx, ctx.ambito.organizacionId, cuentaId)).map(
      ({ portalId }) => portalId,
    ),
  );
  const faltan = vistos.map(({ renglonId }) => renglonId).filter((renglonId) => !enLaComanda.has(renglonId));
  if (faltan.length === 0) return;
  await apartarParaPedir(ctx, apartada.ajustes, sucursalId);
  await aceptarLoDeAparte(ctx, apartada, faltan);
}

/** Revisa que lo que se vio siga siendo lo que hay. */
async function losQueSeVieron(
  ctx: Contexto,
  cuentaId: string,
  vistos: readonly Visto[],
): Promise<ReadonlySet<string | null>> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const vivos = (await repoRenglones.leerRenglones(tx, organizacionId, cuentaId)).filter(
    ({ anulada }) => !anulada,
  );
  const suyos = vistos.map(({ renglonId, cantidad }) => {
    const renglon = vivos.find(({ portalId }) => portalId === renglonId);
    if (renglon === undefined) throw yaNoEsEso();
    return { renglon, cantidad };
  });
  const [mandado] = suyos.filter(({ renglon }) => renglon.enviado);
  if (mandado !== undefined) throw await yaSalio(ctx, mandado.renglon.id);
  if (suyos.some(({ renglon, cantidad }) => Number(renglon.cantidad) !== cantidad)) throw yaNoEsEso();

  const platillos = await repoCarta.leerPlatillos(
    tx,
    organizacionId,
    suyos.flatMap(({ renglon }) => renglon.productoId ?? []),
    ahora,
  );
  const agotados = platillos.filter(({ agotado }) => agotado).map(({ nombre }) => nombre);
  if (agotados.length > 0) {
    throw new ErrorDominio(
      CODIGOS_ERROR.PRODUCTO_AGOTADO,
      `Se agotó: ${agotados.join(', ')}. Quítalo o cámbialo antes de mandar.`,
    );
  }
  return new Set(suyos.map(({ renglon }) => renglon.portalId));
}

async function yaSalio({ tx }: Contexto, renglonId: string): Promise<ErrorDominio> {
  const mando = await repoPortalEnPiso.quienLoMando(tx, renglonId);
  const quien = mando?.nombre ?? null;
  return new ErrorDominio(
    CODIGOS_ERROR.PEDIDO_YA_SALIO,
    quien === null ? 'Ya se mandó.' : `Ya lo mandó ${quien}.`,
    { quien, cuando: mando?.cuando.toISOString() ?? null },
  );
}
