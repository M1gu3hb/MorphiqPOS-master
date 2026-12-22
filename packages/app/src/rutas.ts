import type { Ruta } from './http/puerta.ts';
import { rutaDeComando } from './http/ruta.ts';
import { rutaEntrar, rutaSalir, rutaSesion } from './identidad/rutas.ts';
import { verSalon } from './salon/ver-salon.ts';

/** Todo lo que se le puede pedir al motor por HTTP. Lo que no está aquí contesta 404. */
export const RUTAS: Readonly<Record<string, Ruta>> = {
  entrar: rutaEntrar,
  salir: rutaSalir,
  sesion: rutaSesion,
  mesas: rutaDeComando(verSalon),
};
