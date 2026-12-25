import { cuentaPorSumarDelPase } from '../fidelidad/pase.ts';
import { leerPrograma } from '../fidelidad/programa.ts';
import { apartar, cambiar, cancelar } from '../reservas/apartar.ts';
import { leerCasa } from '../reservas/casa.ts';
import { mia as miReserva, mias } from '../reservas/mia.ts';
import { pagar } from '../reservas/pagar.ts';
import { casaDeReservas, diasLibres, horasLibres, lugaresLibres } from '../reservas/paginas.ts';
import type { AccionPublica } from './accion.ts';
import { alta, borrar, casa, mia, ticket } from './tarjeta.ts';
import { comprobarTelefono, mandarCodigo, olvidarTelefono } from './telefono.ts';

/** Todo lo que se puede pedir sin ser del equipo. Lo que no está aquí no existe para nadie de afuera. */

/** Se comprueba un teléfono sólo si hay para qué: su tarjeta, reservar, o ver la que ya se tiene aunque esté en pausa. */
const codigo = mandarCodigo(
  async (tx, negocio) =>
    (await leerPrograma(tx, negocio.organizacionId)).programa.encendido ||
    (await leerCasa(tx, negocio, new Date())).estado !== 'apagada',
  cuentaPorSumarDelPase,
);

const DE_LA_TARJETA = [casa, alta, mia, ticket, borrar];
const DE_LAS_RESERVAS = [
  casaDeReservas, diasLibres, horasLibres, lugaresLibres, apartar, miReserva, mias, cambiar, cancelar, pagar,
];

export const RUTAS_PUBLICAS: Readonly<Record<string, AccionPublica>> = Object.fromEntries(
  [codigo, comprobarTelefono, olvidarTelefono, ...DE_LA_TARJETA, ...DE_LAS_RESERVAS].map((una) => [una.nombre, una]),
);
