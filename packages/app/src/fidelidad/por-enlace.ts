import type { EnlaceDeTarjeta, TarjetaHecha, TarjetaPorEnlace } from '@morphiqpos/contracts';
import { conTransaccion, repoFidelidad, repoPublico, type Transaccion } from '@morphiqpos/data';
import { conPinDeGerencia } from '@morphiqpos/domain';
import { avanceDe, foto, historia } from '@morphiqpos/domain/fidelidad';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { direccionDe, redDe } from '../http/cabeceras.ts';
import type { Ruta } from '../http/puerta.ts';
import { rutaDeComando } from '../http/ruta.ts';
import { bien, elNegocio, leer, siSePasa } from '../http/sin-sesion.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { topesDeSuTarjeta } from '../portal/limites.ts';
import { esLaMisma, huellaDe } from '../publico/llaves.ts';
import { casaDe } from './casa.ts';
import { movimientosDe } from './en-la-mano.ts';
import { nuevaLlave } from './llave.ts';
import { noSuma } from './no-suma.ts';
import { leerPrograma } from './programa.ts';

/**
 * El enlace con que un cliente ve su tarjeta sin cuentas ni contraseñas. Dice cuál es y va firmado con la llave de la
 * tarjeta: nadie hace el de otra, no se guarda en ningún lado y deja de servir al borrarla o al cambiárselo.
 *
 * Lo saca quien atiende, así que sólo enseña: ni el teléfono, ni el código que cambia, que es con el que se canjea.
 */
const LARGO = 32;
const FORMA = /^[\w-]{43}$/;

const firmaDe = (secreto: string, organizacionId: string, tarjeta: string, llave: string) =>
  huellaDe(secreto, 'enlace', organizacionId, `${tarjeta}:${llave}`).slice(0, LARGO);

export function enlaceDe(
  secreto: string,
  organizacionId: string,
  { id: tarjetaId, llave }: { readonly id: string; readonly llave: string },
): string {
  const tarjeta = tarjetaId.replaceAll('-', '').toLowerCase();
  return Buffer.from(tarjeta + firmaDe(secreto, organizacionId, tarjeta, llave), 'hex').toString('base64url');
}

/** La tarjeta de ese enlace, si es de aquí y sigue. */
async function laDelEnlace(tx: Transaccion, secreto: string, organizacionId: string, enlace: string) {
  const crudo = Buffer.from(enlace, 'base64url').toString('hex');
  const [tarjeta, firma] = [crudo.slice(0, LARGO), crudo.slice(LARGO)];
  const suId = tarjeta.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  const suya = await repoFidelidad.leerConLlave(tx, organizacionId, suId);
  return suya !== null && esLaMisma(firma, firmaDe(secreto, organizacionId, tarjeta, suya.llave)) ? suya : null;
}

export const enlaceDeTarjeta = (secreto: string | null) =>
  definirComando({
    nombre: 'fidelidad.enlace',
    entidad: 'tarjeta_de_cliente',
    escribe: false,
    roles: DEL_PISO,
    tope: { intentos: 30, ventanaSegundos: 60 },
    entrada: z.object({ tarjeta: id }),
    ejecutar: async ({ tx, ambito }: Contexto, { tarjeta }): Promise<EnlaceDeTarjeta> => {
      const { organizacionId } = ambito;
      const { programa } = await leerPrograma(tx, organizacionId);
      if (!programa.encendido || secreto === null) throw noSuma('apagado');
      const suya = await repoFidelidad.leerConLlave(tx, organizacionId, tarjeta);
      if (suya === null) throw noSuma('sin-tarjeta');
      return { enlace: enlaceDe(secreto, organizacionId, suya) };
    },
  });

export const rutaEnlaceDeTarjeta: Ruta = (llamada) =>
  rutaDeComando(enlaceDeTarjeta(llamada.entorno.secretoDeClientes))(llamada);

/**
 * Le cambia el enlace, sin tocar lo que lleva: lo perdió, o lo tiene alguien más. El de antes deja de abrir en ese momento, con
 * el código que enseñaba. A quien entra con su teléfono no le cambia nada: la próxima vez que abra ya trae el nuevo.
 */
export const cambiarEnlace = definirComando({
  nombre: 'fidelidad.cambiar_enlace',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  tope: { intentos: 30, ventanaSegundos: 60 },
  entrada: z.object({ tarjeta: id }),
  ejecutar: async (ctx: Contexto, { tarjeta }): Promise<TarjetaHecha> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, rol } = ambito;
    exigirPermiso(ctx, conPinDeGerencia(rol));
    if ((await repoFidelidad.apartarTarjeta(tx, organizacionId, tarjeta)) === null) throw noSuma('sin-tarjeta');
    await repoFidelidad.ponerLlave(tx, organizacionId, tarjeta, nuevaLlave());
    await repoFidelidad.vencerLecturas(tx, tarjeta, ahora);
    ctx.auditar({ entidadId: tarjeta, payload: {} });
    return { tarjeta };
  },
});

/** Lo que ve quien abre ese enlace. Nulo: no es de aquí, ya no sirve o la tarjeta está apagada; se contesta igual. */
export async function verPorEnlace(
  tx: Transaccion,
  { secreto, organizacionId, ahora }: { readonly secreto: string; readonly organizacionId: string; readonly ahora: Date },
  enlace: string,
): Promise<TarjetaPorEnlace | null> {
  const { programa } = await leerPrograma(tx, organizacionId);
  if (!programa.encendido) return null;
  const suya = await laDelEnlace(tx, secreto, organizacionId, enlace);
  const negocio = suya && (await repoPublico.leerNegocio(tx, organizacionId));
  if (suya === null || negocio === null) return null;
  const movimientos = await movimientosDe(tx, organizacionId, suya.id);
  const va = foto(programa, movimientos, ahora.getTime());
  const tieneAlgo = va.saldo > 0 || va.ganados.length > 0;
  return {
    casa: await casaDe(tx, negocio, programa),
    mia: {
      nombre: suya.nombre.split(' ')[0] ?? '',
      alta: suya.alta.toISOString(),
      avance: avanceDe(programa, va),
      vence: tieneAlgo && va.vence !== null ? new Date(va.vence).toISOString() : null,
      historia: historia(movimientos, 40),
      codigo: `MF1.${suya.llave}.A`,
    },
  };
}

const entradaDelEnlace = z.object({ enlace: z.string().regex(FORMA) });

/** Sin PIN: es del teléfono del cliente. */
export const rutaTarjetaPorEnlace: Ruta = async ({ entrada, cabeceras, entorno, correlationId }) => {
  const organizacionId = await elNegocio(entorno);
  const red = redDe(direccionDe(cabeceras));
  const seFrena = await siSePasa(topesDeSuTarjeta({ organizacionId, red, pimienta: entorno.pimienta }), correlationId);
  if (seFrena !== null) return seFrena;
  const { secretoDeClientes: secreto } = entorno;
  const enlace = leer(entradaDelEnlace, entrada)?.enlace;
  const suya =
    secreto === null || enlace === undefined
      ? null
      : await conTransaccion((tx) => verPorEnlace(tx, { secreto, organizacionId, ahora: new Date() }, enlace));
  if (suya !== null) return bien(suya, correlationId);
  const error = { codigo: 'NO_ENCONTRADO', mensaje: 'Ese enlace ya no abre ninguna tarjeta.' } as const;
  return { resultado: { ok: false, error, correlationId } };
};
