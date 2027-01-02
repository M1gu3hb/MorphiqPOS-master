import { createHmac, randomBytes } from 'node:crypto';

import {
  conTransaccion,
  obtenerDb,
  repoComandos,
  repoIdentidad,
  repoLimite,
  repoPareja,
  repoSesion,
} from '@morphiqpos/data';

import { ErrorDeEntorno, type Entorno } from '../entorno.ts';
import { claseDelFallo, registrar } from '../observabilidad.ts';
import { olvidarAQuienSeFue } from '../portal/olvidar.ts';
import { politicaDeSesion } from '../sesion/politica.ts';
import { firmarSesion, nuevoIdDeSesion } from '../sesion/token.ts';
import { comprobarPin } from './comprobar-pin.ts';
import { VENTANA_MAS_LARGA_SEGUNDOS } from './limites.ts';

/**
 * Entrar escribiendo sólo el PIN. El negocio sale de la configuración del servidor; el aparato, de su
 * cookie; y el PIN se comprueba en `comprobar-pin.ts`.
 */

export interface PeticionDeEntrada {
  readonly pin: string;
  /** Lo que trae la cookie del aparato, si trae algo. */
  readonly aparato: string | undefined;
  readonly direccion: string;
  readonly correlationId: string;
}

export type ResultadoDeEntrada =
  | {
      readonly ok: true;
      /** El token de la sesión y cuánto se recuerda (nulo: hasta cerrar el navegador). */
      readonly sesion: string;
      readonly recordarSegundos: number | null;
      /** El token del aparato, o nulo si no se pudo saber de qué sucursal es. */
      readonly aparato: string | null;
    }
  | { readonly ok: false; readonly motivo: 'pin' }
  | { readonly ok: false; readonly motivo: 'espera'; readonly esperaSegundos: number };

const DIA_MS = 24 * 60 * 60 * 1000;
const DIAS_QUE_SE_GUARDA_UNA_VENCIDA = 7;

export async function entrarConPin(
  peticion: PeticionDeEntrada,
  { pimienta, secretoSesion, organizacion }: Entorno,
  ahora: Date = new Date(),
): Promise<ResultadoDeEntrada> {
  const db = obtenerDb();
  const configurado = await repoIdentidad.negocioPorSlug(db, organizacion);
  if (configurado === null) {
    throw new ErrorDeEntorno('ORGANIZACION no es un restaurante activo de esta base.');
  }

  const conocido =
    peticion.aparato === undefined
      ? null
      : await repoPareja.ultimoAparato(
          db,
          configurado,
          huellaDelAparato(peticion.aparato, pimienta),
        );
  // En la demostración se vuelve al negocio donde se quedó ese aparato: apagar el modo automático no se pierde al salir.
  const organizacionId = conocido?.organizacionId ?? configurado;
  const terminalId = conocido?.terminalId ?? null;

  const { direccion, correlationId, pin } = peticion;
  const comprobado = await comprobarPin(
    { pin, organizacionId, terminalId, direccion, correlationId, identidadId: null },
    pimienta,
    ahora,
  );
  if (!comprobado.ok) return comprobado;
  const { persona } = comprobado;

  const politica = politicaDeSesion(persona.rol);
  const sid = nuevoIdDeSesion();
  const sucursalId = conocido?.sucursalId ?? persona.sucursalId;
  const tokenNuevo = randomBytes(32).toString('base64url');

  const aparatoDeLaSesion = await conTransaccion(async (tx) => {
    await repoLimite.devolverIntento(tx, comprobado.intentos);
    await repoLimite.purgarCuentas(tx, VENTANA_MAS_LARGA_SEGUNDOS);
    await repoSesion.purgarSesiones(
      tx,
      new Date(ahora.getTime() - DIAS_QUE_SE_GUARDA_UNA_VENCIDA * DIA_MS),
    );

    let id = terminalId;
    if (id !== null) await repoIdentidad.tocarAparato(tx, id, ahora, true);
    // Hoy un aparato nuevo queda dado de alta con el primer PIN bueno. Cuando el alta la dé el dueño,
    // se crea allá, aquí no se crea nada, y a uno desconocido ni siquiera se le compara el PIN.
    else if (sucursalId !== null) {
      const tokenHash = huellaDelAparato(tokenNuevo, pimienta);
      id = await repoIdentidad.crearAparato(tx, { organizacionId, sucursalId, tokenHash, ahora });
    }

    await repoSesion.crearSesion(tx, {
      sid,
      organizacionId,
      empleoId: persona.empleoId,
      terminalId: id,
      creadaEn: ahora,
      expiraEn: new Date(ahora.getTime() + politica.vigenciaSegundos * 1000),
    });
    await repoComandos.escribirAuditoria(tx, {
      organizacionId,
      identidadId: persona.identidadId,
      terminalId: id,
      accion: 'sesion.entrar',
      entidad: 'sesion',
      entidadId: null,
      payload: { v: 1, rol: persona.rol, aparatoNuevo: terminalId === null },
      correlationId,
    });
    return id;
  });
  await limpiarElPortal(organizacionId, correlationId, ahora);

  const { identidadId, empleoId } = persona;
  const exp = Math.floor(ahora.getTime() / 1000) + politica.topeSegundos;
  return {
    ok: true,
    sesion: firmarSesion(
      { sid, identidadId, empleoId, terminalId: aparatoDeLaSesion, exp },
      secretoSesion,
    ),
    recordarSegundos: politica.cookieRecordada ? politica.topeSegundos : null,
    aparato: conocido !== null ? (peticion.aparato ?? null) : aparatoDeLaSesion && tokenNuevo,
  };
}

/** Aparte de la entrada: si no se puede, se queda anotado y se intenta con la siguiente. Nadie deja de entrar por esto. */
async function limpiarElPortal(organizacionId: string, correlationId: string, ahora: Date): Promise<void> {
  try {
    await conTransaccion((tx) => olvidarAQuienSeFue(tx, organizacionId, ahora));
  } catch (error) {
    registrar({
      nivel: 'alerta',
      modulo: 'portal',
      correlationId,
      organizacionId,
      mensaje: `No se pudo borrar lo de los clientes que ya se fueron: ${claseDelFallo(error)}.`,
    });
  }
}

/** En la base queda la huella del token del aparato: con la tabla en la mano no se puede imitar a ninguno. */
export function huellaDelAparato(token: string, pimienta: string): string {
  return createHmac('sha256', pimienta).update(`dispositivo:${token}`, 'utf8').digest('hex');
}
