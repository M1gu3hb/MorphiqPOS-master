import type { Rol } from '@morphiqpos/contracts';

/**
 * Cuánto vive una sesión, por puesto.
 *
 *   · Quien manda (dueño, administrador, gerente): media hora que se renueva con el uso, doce de tope.
 *   · Caja y almacén, que mueven dinero o existencias: la jornada, doce horas desde el PIN.
 *   · Mesero y cocina: doce horas que se renuevan con el uso, y se les recuerda al cerrar la app.
 *
 * Manda la fila de `sesiones`; el token y la cookie sólo ponen el tope.
 */
export interface PoliticaDeSesion {
  /** `true`: la cookie sobrevive a cerrar la app. */
  readonly cookieRecordada: boolean;
  /** Lo que vive desde el PIN o desde el último uso. */
  readonly vigenciaSegundos: number;
  readonly seRenueva: boolean;
  /** Nada vive más que esto sin volver a escribir el PIN. */
  readonly topeSegundos: number;
}

const HORA = 60 * 60;

const MANDO: PoliticaDeSesion = {
  cookieRecordada: false,
  vigenciaSegundos: HORA / 2,
  seRenueva: true,
  topeSegundos: 12 * HORA,
};
const CAJA: PoliticaDeSesion = {
  cookieRecordada: false,
  vigenciaSegundos: 12 * HORA,
  seRenueva: false,
  topeSegundos: 12 * HORA,
};
const ESTACION: PoliticaDeSesion = {
  cookieRecordada: true,
  vigenciaSegundos: 12 * HORA,
  seRenueva: true,
  topeSegundos: 7 * 24 * HORA,
};

const POLITICAS: Readonly<Record<Rol, PoliticaDeSesion>> = {
  dueno: MANDO,
  administrador: MANDO,
  gerente: MANDO,
  cajero: CAJA,
  almacen: CAJA,
  mesero: ESTACION,
  cocina: ESTACION,
};

export function politicaDeSesion(rol: Rol): PoliticaDeSesion {
  return POLITICAS[rol];
}

/** Las pantallas preguntan cada pocos segundos: sólo se escribe si el vencimiento corre más que esto. */
const MARGEN_SEGUNDOS = 60;

/** El vencimiento nuevo de una sesión que se acaba de usar, o `null` si no hay nada que escribir. */
export function nuevaExpiracion(datos: {
  readonly rol: Rol;
  readonly ahora: Date;
  readonly expiraEn: Date;
  readonly topeDelToken: Date;
}): Date | null {
  const politica = politicaDeSesion(datos.rol);
  if (!politica.seRenueva) return null;
  const deseada = datos.ahora.getTime() + politica.vigenciaSegundos * 1000;
  const nueva = Math.min(deseada, datos.topeDelToken.getTime());
  return nueva - datos.expiraEn.getTime() < MARGEN_SEGUNDOS * 1000 ? null : new Date(nueva);
}
