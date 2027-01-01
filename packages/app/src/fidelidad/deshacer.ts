import type { MovimientoDeTarjeta } from '@morphiqpos/contracts';
import { repoCuentas, repoFidelidad } from '@morphiqpos/data';
import { anulados, permisoParaDeshacer, suma, yaSeCanjeo } from '@morphiqpos/domain/fidelidad';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { Rechazo } from '../fallos.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { fronteraDelAmbito } from '../sucursal/frontera.ts';
import { esDeAlguienDeAqui, esDeLaUnicaQueAutoriza } from './de-quien-es.ts';
import { apartarDonde, comoMovimiento, movimientosDe, revertir } from './en-la-mano.ts';
import { noSuma } from './no-suma.ts';
import { regresarLosDeLaCuenta } from './regresar-premio.ts';

const SE_DESHACE: readonly string[] = ['visita', 'puntos', 'mano', 'canje'];

/** En qué cuenta está el premio de ese canje: la de su renglón, que al juntar mesas pudo cambiar. Nulo: en ninguna. */
async function dondeSeUso({ tx, ambito }: Contexto, canjeId: string): Promise<string | null> {
  const [usado] = await repoFidelidad.premiosEnCuenta(tx, ambito.organizacionId, { canjeId });
  return usado?.cuentaId ?? null;
}

/**
 * Deshace algo de una tarjeta, también apagada o borrada: corregir no depende de eso. El premio que se usó en una cuenta
 * vuelve sólo si ya se devolvió completa: antes, el platillo se quedaría gratis y el premio en la tarjeta.
 */
export const deshacerDeTarjeta = definirComando({
  nombre: 'fidelidad.deshacer',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  entrada: z.object({ movimiento: id }),
  ejecutar: async (ctx: Contexto, { movimiento }): Promise<MovimientoDeTarjeta> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    const donde = await repoFidelidad.dondeEsta(tx, organizacionId, movimiento);
    const frontera = fronteraDelAmbito(ambito, true);
    if (donde === null || (frontera !== null && frontera.sucursalId !== donde.sucursalId)) {
      throw new Rechazo('NO_ENCONTRADO', null);
    }
    const { tarjetaId, cuentaId, sucursalId } = donde;
    const suyas = [cuentaId, await dondeSeUso(ctx, movimiento)].filter((una) => una !== null);
    const cuentas = await repoCuentas.apartarCuentas(tx, organizacionId, suyas);
    await repoFidelidad.apartarAunqueNoEste(tx, organizacionId, tarjetaId);
    const guardados = await repoFidelidad.leerMovimientos(tx, organizacionId, [tarjetaId]);
    const movimientos = guardados.map(comoMovimiento);
    const uno = guardados.find((este) => este.id === movimiento);
    if (uno === undefined || !SE_DESHACE.includes(uno.que)) throw new Rechazo('NO_ENCONTRADO', null);
    if (anulados(movimientos).has(uno.id)) throw noSuma('ya-deshecho');
    if (yaSeCanjeo(movimientos, uno.grupo)) throw noSuma('premio-usado');

    const esCanje = uno.que === 'canje';
    const enCuenta = esCanje ? await dondeSeUso(ctx, uno.id) : null;
    const seDevolvio = cuentas.some(({ id: una, estado }) => una === enCuenta && estado === 'reembolsada');
    if (enCuenta !== null && !seDevolvio) throw noSuma('en-una-cuenta');
    const suya = esCanje && (await esDeLaUnicaQueAutoriza(ctx, tarjetaId));
    // El premio vuelve a la tarjeta: tampoco eso lo responde su dueño.
    if (esCanje && !suya) await esDeAlguienDeAqui(ctx, tarjetaId);
    const permiso = suya
      ? 'con_pin'
      : permisoParaDeshacer(rol, {
          esCanje,
          esSuyo: uno.empleadoId === empleoId,
          hace: ahora.getTime() - uno.cuando.getTime(),
        });
    const responde = exigirPermiso(ctx, permiso);
    const { hoy } = await leerAjustes(tx, organizacionId, ahora);
    const autorizaId = permiso === 'libre' ? null : responde;
    const como = { autorizaId, cuentaId: enCuenta };
    const hecho = await revertir(ctx, { tarjetaId, sucursalId, hoy }, movimientos, uno.grupo, 'deshace', como);
    const { de, premio } = comoMovimiento(uno);
    const antes = suma(movimientos, de);
    const saldo = suma(await movimientosDe(tx, organizacionId, tarjetaId), de);
    ctx.auditar({
      entidadId: tarjetaId,
      payload: {
        deshace: uno.id,
        movimiento: hecho,
        saldo,
        ...(enCuenta !== null && { cuentaId: enCuenta, premio: premio?.nombre ?? null }),
        ...(suya && { enLaSuya: true }),
      },
    });
    return { movimiento: hecho, cuanto: saldo - antes, saldo, gano: [] };
  },
});

/**
 * Se canceló el cobro de una cuenta: lo que sumó se regresa, en la misma transacción y con la cuenta ya apartada; y si
 * no se va a volver a cobrar, también los premios que se usaron en ella. No la detiene nunca: apagada, borrada o sin nada
 * que regresar, no hace nada.
 */
export async function regresarLoDeLaCuenta(ctx: Contexto, cuentaId: string, hoy: string): Promise<void> {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  const [cuenta] = await repoCuentas.apartarCuentas(tx, organizacionId, [cuentaId]);
  // La que sigue abierta conserva sus cortesías, y con ellas sus premios.
  if (cuenta?.estado === 'reembolsada') await regresarLosDeLaCuenta(ctx, cuentaId, hoy);
  const sumo = await repoFidelidad.quienUso(tx, organizacionId, cuentaId);
  if (sumo === null) return;
  const donde = await apartarDonde(ctx, () => repoFidelidad.dondeEsta(tx, organizacionId, sumo));
  if (donde === null) return;
  const { tarjetaId, sucursalId } = donde;
  const movimientos = await movimientosDe(tx, organizacionId, tarjetaId);
  await revertir(ctx, { tarjetaId, sucursalId, hoy }, movimientos, sumo, 'regresa');
}
