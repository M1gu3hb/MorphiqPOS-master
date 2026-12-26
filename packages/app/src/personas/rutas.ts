import type { Transaccion } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import type { DefinicionComando } from '../definicion.ts';
import { Rechazo } from '../fallos.ts';
import { COOKIE_SESION, leerCookie } from '../http/cookies.ts';
import type { Llamada, Ruta } from '../http/puerta.ts';
import { rutaDeComando } from '../http/ruta.ts';
import { siSePasa } from '../http/sin-sesion.ts';
import { separarElPin } from '../identidad/gerencia.ts';
import { esDeLaDireccion } from '../mesas/roles.ts';
import { claveDeLimite } from '../portal/limites.ts';
import { resolverSesion } from '../sesion/resolver.ts';
import { verificarSesion } from '../sesion/token.ts';
import { anadirPersona, darPin } from './cambiar.ts';
import { regresarPersona } from './irse.ts';
import { pinesCon, type Pines } from './pines.ts';
import { verPin } from './ver-pin.ts';
import { verPersonas } from './ver.ts';

/** Las que ven o dan un PIN se arman en cada petición, con lo secreto del servidor. */
const conPines =
  <E extends ZodType, S>(armar: (pines: Pines) => DefinicionComando<Transaccion, E, S>): Ruta =>
  (llamada) =>
    rutaDeComando(armar(pinesCon(llamada.entorno)))(llamada);

export const rutaPersonas = conPines(verPersonas);
export const rutaAnadirPersona = conPines(anadirPersona);
export const rutaRegresarPersona = conPines(regresarPersona);
export const rutaVerPin = conPines(verPin);

const HORA = 60 * 60;
/**
 * Al escribir uno, «ése no se puede» dice que es de alguien: probándolos todos se sabrían los de la casa, también el de la dueña.
 * Con esto, eso tardaría casi un año.
 */
const ELEGIDOS = [
  { intentos: 10, ventanaSegundos: HORA },
  { intentos: 30, ventanaSegundos: 24 * HORA },
];

const suCookie = ({ cabeceras }: Llamada) => leerCookie(cabeceras.get('cookie'), COOKIE_SESION);

/** La sesión con la que se pide. */
function desdeCual(llamada: Llamada): string | null {
  const sesion = verificarSesion(suCookie(llamada), llamada.entorno.secretoSesion, new Date());
  return sesion.ok ? sesion.carga.sid : null;
}

async function demasiados(llamada: Llamada) {
  const { entorno, correlationId } = llamada;
  const sesion = await resolverSesion(suCookie(llamada), entorno.secretoSesion, new Date(), false);
  // A quien no puede se le contesta que no puede, sin gastarle nada a nadie.
  if (!sesion.ok || !esDeLaDireccion(sesion.ambito.rol)) return null;
  const { identidadId } = sesion.ambito;
  const topes = ELEGIDOS.map((tope) => ({
    ...tope,
    clave: claveDeLimite(
      entorno.pimienta,
      entorno.organizacion,
      `elegir-pin:${identidadId}:${String(tope.ventanaSegundos)}`,
    ),
  }));
  return siSePasa(topes, correlationId);
}

/** Con `pin`, el que alguien escribió; sin él, uno libre. */
export const rutaDarPin: Ruta = async (llamada) => {
  try {
    const { entrada, pin } = separarElPin(llamada.entrada, 'pin');
    const seFrena = pin === null ? null : await demasiados(llamada);
    if (seFrena !== null) return seFrena;
    const comando = darPin(pinesCon(llamada.entorno, pin), desdeCual(llamada));
    return await rutaDeComando(comando)({ ...llamada, entrada });
  } catch (error) {
    if (!(error instanceof Rechazo)) throw error;
    return { resultado: { ok: false, error: error.error, correlationId: llamada.correlationId } };
  }
};
