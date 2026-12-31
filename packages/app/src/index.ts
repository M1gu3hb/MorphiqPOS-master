import { conTransaccion, leyendoConReintento, migracionesQueFaltan } from '@morphiqpos/data';

import { crearArranque } from './arranque.ts';
import { leerEntorno } from './entorno.ts';
import { crearPuerta } from './http/puerta.ts';
import { SIN_PROVEEDORES } from './publico/proveedores.ts';
import { crearPuertaPublica } from './publico/puerta.ts';
import { RUTAS_PUBLICAS } from './publico/rutas.ts';
import { RUTAS } from './rutas.ts';

/** @morphiqpos/app: lo que usan `api/motor/` y `api/publico/`. Lo que hace falta se comprueba una vez. */
const arrancar = crearArranque(
  () => leerEntorno(process.env),
  () => leyendoConReintento(() => conTransaccion(migracionesQueFaltan)),
);
export const atender = crearPuerta(RUTAS, arrancar);
/** Las páginas de los clientes: otra puerta, con su propia lista. */
export const atenderPublica = crearPuertaPublica(RUTAS_PUBLICAS, arrancar, SIN_PROVEEDORES);
export type { PeticionHttp, RespuestaHttp } from './http/puerta.ts';
export type { RespuestaPublicaHttp } from './publico/puerta.ts';
