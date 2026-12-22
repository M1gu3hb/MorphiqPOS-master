import { leerEntorno, type Entorno } from './entorno.ts';
import { crearPuerta } from './http/puerta.ts';
import { RUTAS } from './rutas.ts';

/** @morphiqpos/app: lo que usa `api/motor/`. Una sola función, con la configuración leída una vez. */
let entorno: Entorno | undefined;

export const atender = crearPuerta(RUTAS, () => (entorno ??= leerEntorno(process.env)));
export type { PeticionHttp, RespuestaHttp } from './http/puerta.ts';
