import { createHmac } from 'node:crypto';

import type { repoLimite } from '@morphiqpos/data';

/** Cuántas veces se puede pedir, por red, por mesa y por teléfono. Todo el restaurante puede salir por la misma red. */
const MINUTO = 60;
const RATO = 10 * MINUTO;

const GESTOS_DEL_TELEFONO = { intentos: 240, ventanaSegundos: MINUTO };
const GESTOS_DE_LA_RED = { intentos: 6000, ventanaSegundos: RATO };
/** Tres veces los que caben sentados. */
const SENTARSE_EN_LA_MESA = { intentos: 60, ventanaSegundos: RATO };
const SENTARSE_DE_LA_RED = { intentos: 300, ventanaSegundos: RATO };

const clave = (pimienta: string, organizacionId: string, de: string) =>
  createHmac('sha256', pimienta).update(`limite-del-portal:${organizacionId}:${de}`).digest('hex');

export interface DeDonde {
  readonly organizacionId: string;
  readonly red: string;
}

export function topesDeSentarse(
  { organizacionId, red }: DeDonde,
  codigo: string,
  pimienta: string,
): readonly repoLimite.Tope[] {
  return [
    {
      ...SENTARSE_DE_LA_RED,
      clave: clave(pimienta, organizacionId, `sentarse:red:${red}`),
    },
    { ...SENTARSE_EN_LA_MESA, clave: clave(pimienta, organizacionId, `sentarse:codigo:${codigo}`) },
  ];
}

export function topesDeLosGestos(
  { organizacionId, red }: DeDonde,
  huella: string,
  pimienta: string,
): readonly repoLimite.Tope[] {
  return [
    { ...GESTOS_DEL_TELEFONO, clave: clave(pimienta, organizacionId, `gestos:telefono:${huella}`) },
    {
      ...GESTOS_DE_LA_RED,
      clave: clave(pimienta, organizacionId, `gestos:red:${red}`),
    },
  ];
}
