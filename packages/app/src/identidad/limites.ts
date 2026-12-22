import { createHmac } from 'node:crypto';

import type { repoLimite } from '@morphiqpos/data';

/**
 * Cuántos PIN malos se aguantan. Sin elegir a la persona, un PIN malo no dice contra quién iba: lo único
 * que se puede frenar es a quien los escribe. Las cuentas y lo que tardaría un ataque están en la bitácora.
 */
const MINUTO = 60;
const HORA = 60 * MINUTO;

/** El aparato que ya se conoce tiene su propia cuenta: un ataque desde fuera no frena a la caja. */
const APARATO = [
  { intentos: 10, ventanaSegundos: 5 * MINUTO },
  { intentos: 60, ventanaSegundos: 4 * HORA },
  { intentos: 120, ventanaSegundos: 24 * HORA },
];
const DIRECCION = { intentos: 5, ventanaSegundos: 15 * MINUTO };
/** Todos los aparatos nuevos de un negocio juntos: contra quien reparte el ataque entre direcciones. */
const NUEVOS = { intentos: 40, ventanaSegundos: 24 * HORA };

/** Pasado este tiempo, ninguna cuenta sirve ya. */
export const VENTANA_MAS_LARGA_SEGUNDOS = 24 * HORA;

export type Motivo = 'aparato' | 'direccion' | 'aparatos_nuevos';
export type TopeDelPin = repoLimite.Tope & { readonly motivo: Motivo };

/**
 * Los topes que le tocan a un intento, en orden. La dirección va antes que el negocio: quien ya topó por
 * dirección no gasta la cuenta de todos, y así una sola máquina no les cierra la puerta.
 */
export function topesDelPin(
  quien: {
    readonly organizacionId: string;
    readonly terminalId: string | null;
    readonly direccion: string;
  },
  pimienta: string,
): readonly TopeDelPin[] {
  const { organizacionId, terminalId, direccion } = quien;
  const clave = (de: string) =>
    createHmac('sha256', pimienta).update(`limite-del-pin:${organizacionId}:${de}`).digest('hex');

  if (terminalId !== null) {
    return APARATO.map((tope) => ({
      ...tope,
      motivo: 'aparato',
      clave: clave(`aparato:${terminalId}:${String(tope.ventanaSegundos)}`),
    }));
  }
  return [
    { ...DIRECCION, motivo: 'direccion', clave: clave(`direccion:${direccion}`) },
    { ...NUEVOS, motivo: 'aparatos_nuevos', clave: clave('aparatos-nuevos') },
  ];
}
