import { repoFidelidad, repoPublico, type Transaccion } from '@morphiqpos/data';
import { GERENCIA } from '@morphiqpos/domain';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { noSuma } from './no-suma.ts';

/** Quita quién era de la tarjeta y de los aparatos donde comprobó su teléfono. Contesta si seguía ahí. */
export async function borrarLoSuyo(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
  ahora: Date,
): Promise<boolean> {
  const suya = await repoFidelidad.apartarTarjeta(tx, organizacionId, tarjetaId);
  if (suya === null) return false;
  await repoPublico.olvidarTelefono(tx, organizacionId, suya.telefono, ahora);
  return repoFidelidad.borrarTarjeta(tx, organizacionId, tarjetaId, ahora);
}

/** Lo pidió su dueño en persona. Se va quién era y su código deja de servir; lo que pasó se queda, sin nombre. */
export const borrarTarjeta = definirComando({
  nombre: 'fidelidad.borrar_tarjeta',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada: z.object({ tarjeta: id }),
  ejecutar: async (ctx: Contexto, { tarjeta }): Promise<{ readonly tarjeta: string }> => {
    const { tx, ambito, ahora } = ctx;
    if (!(await borrarLoSuyo(tx, ambito.organizacionId, tarjeta, ahora))) throw noSuma('sin-tarjeta');
    ctx.auditar({ entidadId: tarjeta, payload: {} });
    return { tarjeta };
  },
});

/**
 * ¿La tarjeta es de alguien que trabaja aquí? Entonces lo que se haga con ella nunca lo responde su dueño: ni como quien
 * lo hace, ni como quien lo autoriza.
 */
export async function esDeAlguienDeAqui(
  { tx, ambito, autoriza }: Pick<Contexto, 'tx' | 'ambito' | 'autoriza'>,
  tarjeta: string,
): Promise<boolean> {
  const { organizacionId, empleoId } = ambito;
  if (!(await repoFidelidad.esDelEquipo(tx, organizacionId, tarjeta, null))) return false;
  const quienes = [empleoId, ...(autoriza === null ? [] : [autoriza.empleoId])];
  if (await repoFidelidad.esDelEquipo(tx, organizacionId, tarjeta, quienes)) throw noSuma('es-tuya');
  return true;
}

/**
 * ¿Es la de la dueña, y nadie más de gerencia trabaja aquí? Entonces no hay quien más se lo autorice: suma una cuenta
 * pagada, canjea y deshace ese canje con su PIN, también desde su sesión. Si lo hace otra persona, la tarjeta no puede ser también de ella.
 */
export async function esDeLaUnicaQueAutoriza(
  { tx, ambito, autoriza, ahora }: Pick<Contexto, 'tx' | 'ambito' | 'autoriza' | 'ahora'>,
  tarjeta: string,
): Promise<boolean> {
  const { organizacionId, empleoId, rol } = ambito;
  const responde = autoriza ?? { empleoId, rol };
  if (responde.rol !== 'dueno') return false;
  const esDe = (quien: string) => repoFidelidad.esDelEquipo(tx, organizacionId, tarjeta, [quien]);
  if (!(await esDe(responde.empleoId))) return false;
  if (empleoId !== responde.empleoId && (await esDe(empleoId))) return false;
  return repoFidelidad.esLaUnica(tx, organizacionId, { empleoId: responde.empleoId, puestos: GERENCIA, ahora });
}

/**
 * Lo juntado cambia de tarjeta, y ésta puede ser la de quien lo hace. Si `llevan` (las que tienen algo) no eran ya suyas,
 * es como sumarse: que lo haga alguien más. `cambiar` contesta cuál se quedó; se revisa después, ya con sus datos nuevos.
 */
export async function sinQuedarseLoDeOtro(
  ctx: Contexto,
  llevan: readonly string[],
  cambiar: () => Promise<string>,
): Promise<void> {
  const { tx, ambito } = ctx;
  const esSuya = (tarjeta: string) => repoFidelidad.esDelEquipo(tx, ambito.organizacionId, tarjeta, [ambito.empleoId]);
  let hayDeOtro = false;
  for (const tarjeta of llevan) hayDeOtro ||= !(await esSuya(tarjeta));
  const queda = await cambiar();
  if (hayDeOtro && (await esSuya(queda)) && !(await esDeLaUnicaQueAutoriza(ctx, queda))) throw noSuma('es-tuya');
}

/** Dice de quién del equipo es una tarjeta, para que gerencia autorice lo que se haga con ella. Nulo: de nadie. */
export const ponerDelEquipo = definirComando({
  nombre: 'fidelidad.del_equipo',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DE_LA_DIRECCION,
  sucursal: { empleadoId: 'empleos' },
  entrada: z.object({ tarjeta: id, empleadoId: id.nullable() }),
  ejecutar: async (ctx: Contexto, { tarjeta, empleadoId }): Promise<{ readonly tarjeta: string }> => {
    const { tx, ambito } = ctx;
    if (!(await repoFidelidad.ponerDelEquipo(tx, ambito.organizacionId, tarjeta, empleadoId))) {
      throw noSuma('sin-tarjeta');
    }
    ctx.auditar({ entidadId: tarjeta, payload: {} });
    return { tarjeta };
  },
});
