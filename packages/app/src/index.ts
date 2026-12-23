import { conTransaccion, leyendoConReintento, migracionesQueFaltan } from '@morphiqpos/data';

import { crearArranque } from './arranque.ts';
import { leerEntorno } from './entorno.ts';
import { crearPuerta } from './http/puerta.ts';
import { RUTAS } from './rutas.ts';

/** @morphiqpos/app: lo que usa `api/motor/`. Una sola función; lo que hace falta se comprueba una vez. */
export const atender = crearPuerta(
  RUTAS,
  crearArranque(
    () => leerEntorno(process.env),
    () => leyendoConReintento(() => conTransaccion(migracionesQueFaltan)),
  ),
);
export type { PeticionHttp, RespuestaHttp } from './http/puerta.ts';
