import { createHmac } from 'node:crypto';

import type { repoLimite } from '@morphiqpos/data';

/**
 * Cuántas veces se puede pedir. Todo el restaurante puede salir por la misma red, así que cada cosa lleva su propia cuenta: la de
 * quien no está en ninguna mesa nunca gasta la de quien sí está.
 */
const MINUTO = 60;
const RATO = 10 * MINUTO;

const GESTOS_DEL_TELEFONO = { intentos: 30, ventanaSegundos: MINUTO };
const GESTOS_DE_LA_VISITA = { intentos: 200, ventanaSegundos: MINUTO };
const GESTOS_DE_LA_RED = { intentos: 12_000, ventanaSegundos: RATO };
const CONSULTAS_DEL_TELEFONO = { intentos: 120, ventanaSegundos: MINUTO };
const CONSULTAS_DE_LA_RED = { intentos: 6000, ventanaSegundos: MINUTO };
const SIN_LUGAR_DE_LA_RED = { intentos: 600, ventanaSegundos: MINUTO };

const TARJETAS_DE_LA_RED = { intentos: 300, ventanaSegundos: MINUTO };

const CODIGOS_QUE_NO_SON = { intentos: 300, ventanaSegundos: RATO };
const LECTURAS_DE_UN_CODIGO = { intentos: 120, ventanaSegundos: MINUTO };
/** Tres veces los que caben sentados. */
const SENTADOS_CON_UN_CODIGO = { intentos: 60, ventanaSegundos: RATO };
const SENTADOS_DE_LA_RED = { intentos: 300, ventanaSegundos: RATO };

/** La dirección y la llave no se guardan: sólo su seña, con la pimienta del servidor. */
export const claveDeLimite = (pimienta: string, organizacionId: string, de: string) =>
  createHmac('sha256', pimienta).update(`limite-del-portal:${organizacionId}:${de}`).digest('hex');

export interface DeDonde {
  readonly organizacionId: string;
  readonly red: string;
  readonly pimienta: string;
}

type Topes = readonly repoLimite.Tope[];

const tope = (
  { organizacionId, pimienta }: DeDonde,
  cuanto: Omit<repoLimite.Tope, 'clave'>,
  de: string,
): repoLimite.Tope => ({
  ...cuanto,
  clave: claveDeLimite(pimienta, organizacionId, de),
});

export const topesSinLugar = (donde: DeDonde): Topes => [
  tope(donde, SIN_LUGAR_DE_LA_RED, `sin-lugar:red:${donde.red}`),
];

export const topesDeConsultar = (donde: DeDonde, huella: string): Topes => [
  tope(donde, CONSULTAS_DEL_TELEFONO, `consultas:telefono:${huella}`),
  tope(donde, CONSULTAS_DE_LA_RED, `consultas:red:${donde.red}`),
];

export const topesDeLosGestos = (donde: DeDonde, huella: string, visitaId: string): Topes => [
  tope(donde, GESTOS_DEL_TELEFONO, `gestos:telefono:${huella}`),
  tope(donde, GESTOS_DE_LA_VISITA, `gestos:visita:${visitaId}`),
  tope(donde, GESTOS_DE_LA_RED, `gestos:red:${donde.red}`),
];

/** Quien abre la tarjeta con su enlace. Lleva su propia cuenta: no gasta la de las mesas. */
export const topesDeSuTarjeta = (donde: DeDonde): Topes => [
  tope(donde, TARJETAS_DE_LA_RED, `tarjeta-por-enlace:red:${donde.red}`),
];

export const topesDeCodigosQueNoSon = (donde: DeDonde): Topes => [
  tope(donde, CODIGOS_QUE_NO_SON, `codigos-que-no-son:red:${donde.red}`),
];

/** `sentados` se devuelve si la lectura no le dio lugar a nadie. */
export function topesDeSentarse(
  donde: DeDonde,
  codigo: string,
): { readonly lecturas: Topes; readonly sentados: Topes } {
  const { red } = donde;
  return {
    lecturas: [tope(donde, LECTURAS_DE_UN_CODIGO, `lecturas:codigo:${codigo}:red:${red}`)],
    sentados: [
      tope(donde, SENTADOS_CON_UN_CODIGO, `sentados:codigo:${codigo}:red:${red}`),
      tope(donde, SENTADOS_DE_LA_RED, `sentados:red:${red}`),
    ],
  };
}
