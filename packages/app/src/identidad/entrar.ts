import { createHmac, randomBytes } from 'node:crypto';

import { esRol, type Rol } from '@morphiqpos/contracts';
import {
  conTransaccion,
  obtenerDb,
  repoComandos,
  repoIdentidad,
  repoLimite,
  repoSesion,
} from '@morphiqpos/data';

import { ErrorDeEntorno, type Entorno } from '../entorno.ts';
import { politicaDeSesion } from '../sesion/politica.ts';
import { firmarSesion, nuevoIdDeSesion } from '../sesion/token.ts';
import { topesDelPin, VENTANA_MAS_LARGA_SEGUNDOS, type TopeDelPin } from './limites.ts';
import { FORMA_PIN, hashearPin, huellaDelPin, verificarPin } from './pin.ts';

/**
 * Entrar escribiendo sólo el PIN.
 *
 *   1. El negocio sale de la configuración del servidor; el aparato, de su cookie.
 *   2. Se cuenta el intento ANTES de mirar el PIN. Si se pasó, se acabó: no se compara nada.
 *   3. La huella encuentra a la persona y Argon2id decide. Si no es de nadie se compara igual, contra un
 *      hash de mentira, para que tarde lo mismo.
 *   4. Todo lo que sale mal contesta igual. Decir «bloqueado» o «de baja» confirmaría que el PIN era bueno.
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
  const organizacionId = await repoIdentidad.negocioPorSlug(db, organizacion);
  if (organizacionId === null) {
    throw new ErrorDeEntorno('ORGANIZACION no es un restaurante activo de esta base.');
  }

  const conocido =
    peticion.aparato === undefined
      ? null
      : await repoIdentidad.aparatoConocido(
          db,
          organizacionId,
          huellaDelAparato(peticion.aparato, pimienta),
        );
  const terminalId = conocido?.terminalId ?? null;

  const { direccion, correlationId, pin } = peticion;
  const topes = topesDelPin({ organizacionId, terminalId, direccion }, pimienta);
  const rebasado = await repoLimite.contarIntento(topes);
  if (rebasado !== null) {
    if (rebasado.primero) {
      await anotarFreno({ organizacionId, terminalId, correlationId }, topes, rebasado);
    }
    return { ok: false, motivo: 'espera', esperaSegundos: rebasado.esperaSegundos };
  }

  const persona = await quienEs(pin, organizacionId, pimienta, ahora);
  if (persona === null) return { ok: false, motivo: 'pin' };

  const politica = politicaDeSesion(persona.rol);
  const sid = nuevoIdDeSesion();
  const sucursalId = conocido?.sucursalId ?? persona.sucursalId;
  const tokenNuevo = randomBytes(32).toString('base64url');

  const aparatoDeLaSesion = await conTransaccion(async (tx) => {
    await repoLimite.devolverIntento(
      tx,
      topes.map((tope) => tope.clave),
    );
    await repoLimite.purgarCuentas(tx, VENTANA_MAS_LARGA_SEGUNDOS);
    await repoSesion.purgarSesiones(
      tx,
      new Date(ahora.getTime() - DIAS_QUE_SE_GUARDA_UNA_VENCIDA * DIA_MS),
    );

    let id = terminalId;
    if (id !== null) await repoIdentidad.tocarAparato(tx, id, ahora);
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

type Persona = repoIdentidad.DuenoDelPin & { readonly rol: Rol };

/** La persona, sólo si el PIN es bueno y puede entrar. Compara siempre, también si no es de nadie. */
async function quienEs(
  pin: string,
  organizacionId: string,
  pimienta: string,
  ahora: Date,
): Promise<Persona | null> {
  const persona = FORMA_PIN.test(pin)
    ? await repoIdentidad.duenoDelPin(
        obtenerDb(),
        organizacionId,
        huellaDelPin(pin, organizacionId, pimienta),
        ahora,
      )
    : null;
  const guardado = persona?.pinHash ?? (await hashDeMentira(pimienta));
  const esBueno = await verificarPin(pin, guardado, pimienta);
  if (persona === null || !esBueno) return null;
  if (persona.bloqueadaHasta !== null && persona.bloqueadaHasta > ahora) return null;
  const { rol } = persona;
  return esRol(rol) ? { ...persona, rol } : null;
}

let mentira: Promise<string> | undefined;

/** Uno por proceso: lo que cuenta es que cueste lo mismo que uno de verdad. */
function hashDeMentira(pimienta: string): Promise<string> {
  mentira ??= hashearPin(randomBytes(16).toString('hex'), pimienta);
  return mentira;
}

/** En la base queda la huella del token del aparato: con la tabla en la mano no se puede imitar a ninguno. */
function huellaDelAparato(token: string, pimienta: string): string {
  return createHmac('sha256', pimienta).update(`dispositivo:${token}`, 'utf8').digest('hex');
}

/** Se anota el primer rechazo de cada ventana, no cada petición: si no, un ataque llenaría la auditoría. */
async function anotarFreno(
  quien: {
    readonly organizacionId: string;
    readonly terminalId: string | null;
    readonly correlationId: string;
  },
  topes: readonly TopeDelPin[],
  { clave, esperaSegundos }: repoLimite.TopeRebasado,
): Promise<void> {
  const motivo = topes.find((tope) => tope.clave === clave)?.motivo ?? null;
  await conTransaccion((tx) =>
    repoComandos.escribirAuditoria(tx, {
      ...quien,
      identidadId: null,
      accion: 'sesion.frenar',
      entidad: 'sesion',
      entidadId: null,
      payload: { v: 1, motivo, esperaSegundos },
    }),
  );
}
