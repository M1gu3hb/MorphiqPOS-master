import { cuentaPorSumarDelPase } from '../fidelidad/pase.ts';
import { leerPrograma } from '../fidelidad/programa.ts';
import type { AccionPublica } from './accion.ts';
import { alta, borrar, casa, mia, ticket } from './tarjeta.ts';
import { comprobarTelefono, mandarCodigo, olvidarTelefono } from './telefono.ts';

/** Todo lo que se puede pedir sin ser del equipo. Lo que no está aquí no existe para nadie de afuera. */

const codigo = mandarCodigo(
  async (tx, { organizacionId }) => (await leerPrograma(tx, organizacionId)).programa.encendido,
  cuentaPorSumarDelPase,
);

export const RUTAS_PUBLICAS: Readonly<Record<string, AccionPublica>> = Object.fromEntries(
  [codigo, comprobarTelefono, olvidarTelefono, casa, alta, mia, ticket, borrar].map((una) => [una.nombre, una]),
);
