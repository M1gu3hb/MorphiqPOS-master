import { esErrorDominio, type Ambito, type ErrorComando, type Resultado } from '@morphiqpos/contracts';
import type { ZodType } from 'zod';

import { auditar } from './auditoria.ts';
import type { Autoriza, ContextoComando, DefinicionComando, YaPaso } from './definicion.ts';
import { fallo, validar } from './errores.ts';
import { Cruce, PasoInexistente, Rechazo, Reintento, SinRastro, type Rastro } from './fallos.ts';
import { claseDelFallo, codigoDe, correlationIdDe, registrar } from './observabilidad.ts';
import type { RepositorioComandos } from './repositorio.ts';
import { huella } from './saneado.ts';
import { dentroDeLaSucursal, fronteraDelAmbito } from './sucursal/frontera.ts';

/**
 * El envoltorio de toda acción: permiso, negocio, entrada, clave de no repetir, transacción, rastro y
 * errores, resueltos una sola vez. Ninguna acción repite nada de esto.
 *
 * Todo lo que toca la base va en la MISMA transacción: o queda todo, con su rastro y su respuesta
 * guardada, o no queda nada.
 */

export interface Dependencias<TX> {
  readonly repositorio: RepositorioComandos<TX>;
  readonly conTransaccion: <T>(fn: (tx: TX) => Promise<T>) => Promise<T>;
  readonly ahora?: () => Date;
  readonly nuevoId?: () => string;
  readonly esperar?: (milisegundos: number) => Promise<void>;
}

export interface PeticionComando {
  readonly entrada: unknown;
  /** De la sesión, nunca del cuerpo de la petición. */
  readonly ambito: Ambito;
  /** Quien puso su PIN para autorizarla, ya comprobado. */
  readonly autoriza?: Autoriza | null;
  readonly idempotencyKey?: string;
  readonly correlationId?: string;
  /** Sólo en pruebas: corta la acción en ese paso. */
  readonly interrumpirEn?: string;
}

const CLAVE_MINIMA = 8;
const CLAVE_MAXIMA = 200;

/**
 * Postgres abortó una de dos transacciones que se cruzaron (interbloqueo, serialización, espera de
 * candado). La que pierde no dejó nada, así que repetirla es seguro. Otro error no mejora repitiéndose.
 */
const CRUCES: ReadonlySet<string | null> = new Set(['40P01', '40001', '55P03']);
const INTENTOS = 3;
const SE_CRUZO = 'Alguien más estaba cambiando lo mismo. Vuelve a intentarlo.';

export function crearComando<TX>(deps: Dependencias<TX>) {
  const ahora = deps.ahora ?? (() => new Date());
  const nuevoId = deps.nuevoId ?? (() => crypto.randomUUID());
  const esperar = deps.esperar ?? ((ms) => new Promise<void>((listo) => setTimeout(listo, ms)));
  const { repositorio, conTransaccion } = deps;

  async function repitiendoSiSeCruza<T>(fn: () => Promise<T>): Promise<T> {
    for (let intento = 1; ; intento += 1) {
      try {
        return await fn();
      } catch (error) {
        if (intento >= INTENTOS || !CRUCES.has(codigoDe(error))) throw error;
        // Desigual a propósito: si las dos repiten a la vez, se vuelven a cruzar.
        await esperar(15 * intento + Math.floor(Math.random() * 25));
      }
    }
  }

  return async function ejecutarComando<E extends ZodType, S>(
    definicion: DefinicionComando<TX, E, S>,
    peticion: PeticionComando,
  ): Promise<Resultado<S>> {
    const correlationId = correlationIdDe(peticion.correlationId);
    const { ambito, autoriza = null } = peticion;
    const instante = ahora();
    const { nombre, escribe } = definicion;

    /** Lo que ya pasó afuera. Nulo hasta que la clave es de esta petición: antes, otra lo pudo haber hecho. */
    let pasado: YaPaso | null = null;

    const anotarRechazo = (codigo: string, resultado: Rastro) =>
      auditar(repositorio, null, {
        definicion,
        ambito,
        correlationId,
        entidadId: pasado?.entidadId ?? null,
        payload: {
          resultado,
          codigo,
          ...(pasado !== null && { intento: peticion.idempotencyKey, ...pasado.payload }),
        },
      });

    /** Contesta que no. Si algo ya había pasado afuera, dice que quedó anotado sólo si quedó. */
    async function rechazar(error: ErrorComando, rastro: Rastro | null, codigo: string = error.codigo) {
      const seAnota = rastro ?? (pasado === null ? null : 'rechazado');
      const anotado = seAnota !== null && (await anotarRechazo(codigo, seAnota));
      if (pasado === null || !anotado) return { ok: false, error, correlationId } as const;
      const mensaje = `${error.mensaje} ${pasado.aviso}`;
      const datos = { ...error.datos, quedoAnotado: true };
      return { ok: false, error: { ...error, mensaje, datos }, correlationId } as const;
    }

    // El puesto va antes que todo: si primero se validara la entrada, quien no tiene permiso podría
    // averiguar los campos de una acción de administrador a base de mandar basura.
    if (!definicion.roles.includes(ambito.rol)) {
      await anotarRechazo('SIN_PERMISO', 'denegado');
      return { ok: false, error: fallo('SIN_PERMISO'), correlationId };
    }

    let huellaEntrada = '';

    async function enLaTransaccion(tx: TX): Promise<S> {
      pasado = null;
      await exigirNegocio(tx);

      const validada = validar(definicion.entrada, peticion.entrada);
      if (!validada.ok) throw new Rechazo('ENTRADA_INVALIDA', null, validada.error);
      huellaEntrada = huella(validada.datos);

      // Sólo para lo que escribe: guardar la respuesta de una lectura la congelaría.
      const clave = escribe ? claveValida(peticion.idempotencyKey) : null;
      if (clave !== null) await apartarClave(tx, clave);
      pasado = definicion.yaPaso?.(validada.datos) ?? null;

      const { salida, rastro } = await correrCuerpo(tx, await acotar(tx, validada.datos));

      if (escribe) {
        if (rastro === undefined) throw new SinRastro(nombre);
        await auditar(repositorio, tx, {
          definicion,
          ambito,
          correlationId,
          entidadId: rastro.entidadId,
          payload: {
            resultado: 'ok',
            entrada: validada.datos,
            ...rastro.payload,
            ...(autoriza === null ? {} : { autoriza: { empleoId: autoriza.empleoId, rol: autoriza.rol } }),
          },
        });
      }
      if (clave !== null) {
        await repositorio.completarEjecucion(tx, {
          organizacionId: ambito.organizacionId,
          comando: nombre,
          idempotencyKey: clave,
          respuesta: salida,
          ahora: instante,
        });
      }
      return salida;
    }

    /** Un negocio que no se pudo leer no es uno con todo permitido. */
    async function exigirNegocio(tx: TX): Promise<void> {
      const perfil = await repositorio.leerPerfil(tx, ambito.organizacionId);
      const tieneElModulo =
        definicion.modulo === undefined || perfil?.modulos.has(definicion.modulo) === true;
      if (perfil?.esRestaurante !== true || !tieneElModulo) {
        throw new Rechazo('PAQUETE_NO_INCLUYE', 'denegado');
      }
    }

    async function apartarClave(tx: TX, clave: string): Promise<void> {
      const leer = () => repositorio.leerEjecucion(tx, ambito.organizacionId, nombre, clave);
      const previa = await leer();
      if (previa !== null) throw new Reintento(previa);

      const reclamacion = await repositorio.reclamarClave(tx, {
        organizacionId: ambito.organizacionId,
        comando: nombre,
        idempotencyKey: clave,
        huellaEntrada,
        identidadId: ambito.identidadId,
        correlationId,
      });
      if (reclamacion === 'reclamada') return;
      // Otra terminó mientras ésta esperaba: se contesta lo que contestó aquélla.
      const terminada = reclamacion === 'duplicada' ? await leer() : null;
      if (terminada !== null) throw new Reintento(terminada);
      throw new Rechazo('COMANDO_EN_CURSO', 'conflicto');
    }

    /** Los ids de otra sucursal llegan al cuerpo cambiados por uno que no existe. */
    async function acotar(tx: TX, datos: unknown): Promise<unknown> {
      const frontera = fronteraDelAmbito(ambito, escribe);
      if (definicion.sucursal === undefined || frontera === null) return datos;
      return dentroDeLaSucursal(
        definicion.sucursal,
        datos,
        (tabla, ids) =>
          repositorio.fueraDeLaSucursal(
            tx,
            ambito.organizacionId,
            frontera.sucursalId,
            tabla,
            ids,
          ),
        nuevoId,
      );
    }

    async function correrCuerpo(tx: TX, entrada: unknown) {
      const rastros: Parameters<ContextoComando<TX>['auditar']>[0][] = [];
      const pasos = new Set<string>();
      const { interrumpirEn } = peticion;
      const ctx: ContextoComando<TX> = {
        ambito,
        autoriza,
        correlationId,
        ahora: instante,
        tx,
        async paso(paso, fn) {
          pasos.add(paso);
          if (paso === interrumpirEn) throw new Error(`paso interrumpido a propósito: ${paso}`);
          return fn();
        },
        auditar: (rastro) => void rastros.push(rastro),
      };
      const salida = await definicion.ejecutar(ctx, entrada as E['_output']);
      if (interrumpirEn !== undefined && !pasos.has(interrumpirEn)) {
        throw new PasoInexistente(interrumpirEn);
      }
      return { salida, rastro: rastros[0] };
    }

    /** La clave ya se atendió. Con otros datos no es un reintento: es un error de la pantalla. */
    async function contestarReintento({ previa }: Reintento): Promise<Resultado<S>> {
      if (previa.huellaEntrada !== huellaEntrada) {
        return { ok: false, error: fallo('IDEMPOTENCIA_CONFLICTO'), correlationId };
      }
      try {
        await repositorio.registrarReintento(
          ambito.organizacionId,
          nombre,
          peticion.idempotencyKey ?? '',
        );
      } catch (error) {
        // La venta ya está hecha: no poder contar el reintento no puede contestar «falló».
        anotarFallo('alerta', error);
      }
      return { ok: true, datos: previa.respuesta as S, correlationId, reintento: true };
    }

    function anotarFallo(nivel: 'error' | 'alerta', error: unknown): void {
      registrar({
        nivel,
        modulo: 'comando',
        correlationId,
        organizacionId: ambito.organizacionId,
        mensaje: `${nombre} falló. ${claseDelFallo(error)}`,
      });
    }

    try {
      const datos = await repitiendoSiSeCruza(() => conTransaccion(enLaTransaccion));
      return { ok: true, datos, correlationId, reintento: false };
    } catch (error) {
      if (error instanceof Reintento) return contestarReintento(error);
      if (error instanceof Rechazo) return rechazar(error.error, error.rastro);
      if (esErrorDominio(error)) {
        const datos = { ...error.detalles, regla: error.codigo };
        const regla = { codigo: 'REGLA_DE_NEGOCIO', mensaje: error.message, datos } as const;
        return rechazar(regla, null, error.codigo);
      }
      if (CRUCES.has(codigoDe(error))) {
        anotarFallo('alerta', error);
        const mensaje = error instanceof Cruce ? error.message : SE_CRUZO;
        return rechazar({ codigo: 'CONFLICTO_ESTADO', mensaje }, 'conflicto');
      }
      anotarFallo('error', error);
      return rechazar(fallo('ERROR_INTERNO'), 'error');
    }
  };
}

function claveValida(clave: string | undefined): string {
  if (clave !== undefined && clave.length >= CLAVE_MINIMA && clave.length <= CLAVE_MAXIMA) {
    return clave;
  }
  throw new Rechazo('IDEMPOTENCIA_REQUERIDA', null);
}
