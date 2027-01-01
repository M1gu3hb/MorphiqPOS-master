import { randomUUID } from 'node:crypto';

import type { ErrorComando, Rol } from '@morphiqpos/contracts';
import { conTransaccion, esFalloDeConexion, repoExpo, type Transaccion } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { z, type ZodType } from 'zod';

import { leerAjustes, type Ajustes } from '../../ajustes.ts';
import { crearComando } from '../../comando.ts';
import { definirComando, type DefinicionComando } from '../../definicion.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../../mesas/roles.ts';
import { repositorio } from '../../produccion.ts';
import { CAJAS, type ClaveDeCaja } from './negocio-inventado.ts';

/**
 * Con qué trabaja el guion de la expo: cada paso es una acción de las de siempre, hecha por alguien del equipo a la hora que le
 * toca y con una clave que no cambia. Si se corta, lo que ya quedó se salta y sigue donde iba.
 */

/** El único negocio que se puede llenar. Va escrito aquí, y no en una opción, para que nadie lo apunte a otro. */
export const NEGOCIO_DE_PRUEBA = 'prueba-restaurante';
export const PREFIJO = 'expo:';
/** Las acciones que sólo existen para este guion. */
const SUYAS = 'demostracion.expo_';

export type Persona = repoExpo.DelEquipo;

export interface Equipo {
  readonly duena: Persona;
  readonly gerente: Persona;
  readonly cajera: Persona;
  readonly cocina: Persona;
}

export interface Negocio extends repoExpo.NegocioDePrueba {
  readonly equipo: Equipo;
  readonly aparatos: Readonly<Record<ClaveDeCaja, string>>;
  readonly ajustes: Ajustes;
}

type Accion<E extends ZodType, S> = DefinicionComando<Transaccion, E, S>;

export interface Como {
  readonly quien: Persona;
  /** La hora en que pasó. */
  readonly en: Date;
  /** Quien pone su PIN, si la acción lo pide. */
  readonly autoriza?: Persona;
  readonly caja?: ClaveDeCaja;
}

/** Una acción dijo que no. */
export class NoSalio extends Error {
  /** Lo dijo una regla del negocio. Si no, es una falla: la base, un permiso o algo mal escrito, y nadie la esconde. */
  readonly esRegla: boolean;
  /** Lo mismo para quien mira la ventana: sin la acción ni el código. */
  readonly enPalabras: string;

  constructor(paso: string, accion: string, { codigo, mensaje }: ErrorComando) {
    super(`En «${paso}», ${accion} contestó ${codigo}: ${mensaje}`);
    this.name = 'NoSalio';
    this.esRegla = codigo === 'REGLA_DE_NEGOCIO';
    this.enPalabras = `En «${paso}» no se pudo: ${mensaje}`;
  }
}

/** Algo que hay que arreglar antes de llenarlo: volver a intentarlo no sirve. Su mensaje es para quien corre el guion. */
export class NoSeLlena extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'NoSeLlena';
  }
}

export interface Taller {
  readonly negocio: Negocio;
  /** ¿Ya se hizo ese paso? */
  hecho(paso: string): boolean;
  /** Lo hace, o contesta lo que contestó la primera vez. */
  hace<E extends ZodType, S>(paso: string, accion: Accion<E, S>, entrada: E['_input'], como: Como): Promise<S>;
  /** Guarda un dato para la siguiente corrida, o contesta el que ya se había guardado. */
  apunta<S>(paso: string, datos: S): Promise<S>;
  /** Lo que contestó un paso que ya se hizo. */
  dio<S>(paso: string): S;
  /** Lo que contestaron todos los que empiezan así. */
  dieron<S>(prefijo: string): readonly S[];
  /** Una acción que sólo mira. */
  ve<E extends ZodType, S>(accion: Accion<E, S>, entrada: E['_input'], como: Como): Promise<S>;
  /** Una lectura suelta, con sus reintentos. */
  lee<T>(fn: (tx: Transaccion) => Promise<T>): Promise<T>;
  /** Cuántos pasos se hicieron en esta corrida. */
  cuantos(): number;
}

const INTENTOS = 5;
const ESPERA_MS = 1_500;
const esperar = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

/** Con la conexión a medias no se sabe si quedó: con la misma clave, repetirlo no lo hace dos veces. */
async function insistiendo<T>(fn: () => Promise<T>): Promise<T> {
  for (let intento = 1; ; intento += 1) {
    try {
      return await fn();
    } catch (error) {
      if (intento >= INTENTOS || !esFalloDeConexion(error)) throw error;
      await esperar(ESPERA_MS * intento);
    }
  }
}

/** Los códigos con que el envoltorio dice que no se supo, y que con la misma clave se pueden repetir. */
const SE_REPITE: ReadonlySet<string> = new Set(['ERROR_INTERNO', 'CONFLICTO_ESTADO']);

const apuntar = definirComando({
  nombre: `${SUYAS}apunta`,
  entidad: 'organizacion',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada: z.object({ datos: z.unknown() }),
  ejecutar: async (ctx: Contexto, { datos }): Promise<unknown> => {
    ctx.auditar({ entidadId: ctx.ambito.organizacionId, payload: {} });
    return datos;
  },
});

/** Quien tiene ese puesto. Si se dio de baja o lo cambiaron, alguien de gerencia, que puede hacer lo de los demás. */
const delRol = (equipo: readonly Persona[], rol: Rol): Persona => {
  const suyo = equipo.find((una) => una.rol === rol) ?? equipo.find((una) => esDeGerencia(una.rol));
  if (suyo === undefined) throw new NoSeLlena(`Al negocio de prueba le falta alguien de ${rol}.`);
  return suyo;
};

/** El negocio con su equipo, o un error que dice por qué no se toca. */
export async function abrirNegocio(slug: string, ahora: Date): Promise<Omit<Negocio, 'aparatos'>> {
  if (slug !== NEGOCIO_DE_PRUEBA) throw new NoSeLlena(`Este guion sólo llena «${NEGOCIO_DE_PRUEBA}», y aquí se atiende «${slug}». No se tocó nada.`);
  return insistiendo(() =>
    conTransaccion(async (tx) => {
      const negocio = await repoExpo.leerPorSlug(tx, slug);
      if (negocio === null) throw new NoSeLlena(`En esta base no hay ningún negocio «${slug}».`);
      const equipo = await repoExpo.equipo(tx, negocio.id, negocio.sucursalId, ahora);
      return {
        ...negocio,
        ajustes: await leerAjustes(tx, negocio.id, ahora),
        equipo: {
          duena: delRol(equipo, 'dueno'),
          gerente: delRol(equipo, 'gerente'),
          cajera: delRol(equipo, 'cajero'),
          cocina: delRol(equipo, 'cocina'),
        },
      };
    }),
  );
}

export const aparatosDe = ({ id, sucursalId }: repoExpo.NegocioDePrueba): Promise<Negocio['aparatos']> =>
  insistiendo(() =>
    conTransaccion(async (tx) => ({
      principal: await repoExpo.aparatoLlamado(tx, id, sucursalId, CAJAS.principal.aparato),
      barra: await repoExpo.aparatoLlamado(tx, id, sucursalId, CAJAS.barra.aparato),
    })),
  );

export async function abrirTaller(negocio: Negocio, pimienta: string): Promise<Taller> {
  const ya = new Map(await insistiendo(() => conTransaccion((tx) => repoExpo.hechos(tx, negocio.id, PREFIJO))));
  let cuantos = 0;

  async function pedir<E extends ZodType, S>(paso: string, accion: Accion<E, S>, entrada: E['_input'], como: Como, clave: string): Promise<S> {
    const { quien, en, autoriza = null, caja = 'principal' } = como;
    const ejecutar = crearComando<Transaccion>({
      // El rastro lleva la hora en que pasó: si no, Registros diría que todo fue hoy.
      repositorio: {
        ...repositorio,
        escribirAuditoria: (tx, fila) =>
          tx === null
            ? repositorio.escribirAuditoria(null, fila)
            : // Los pasos del guion no son de nadie: en Registros sólo va lo que habría hecho la gente.
              repoExpo.anotar(tx, fila.organizacionId, fila.accion.startsWith(SUYAS) ? [] : [{ ...fila, en }]),
      },
      conTransaccion,
      ahora: () => en,
    });
    const ambito = {
      organizacionId: negocio.id,
      sucursalId: negocio.sucursalId,
      terminalId: negocio.aparatos[caja],
      identidadId: quien.identidadId,
      empleoId: quien.empleoId,
      rol: quien.rol,
    };
    for (let intento = 1; ; intento += 1) {
      const salida = await insistiendo(() =>
        ejecutar(accion, {
          entrada,
          ambito,
          autoriza,
          pimienta,
          correlationId: randomUUID(),
          idempotencyKey: clave,
        }),
      );
      if (salida.ok) return salida.datos;
      if (!SE_REPITE.has(salida.error.codigo) || intento >= INTENTOS) throw new NoSalio(paso, accion.nombre, salida.error);
      await esperar(ESPERA_MS * intento);
    }
  }

  async function hace<E extends ZodType, S>(paso: string, accion: Accion<E, S>, entrada: E['_input'], como: Como): Promise<S> {
    const clave = PREFIJO + paso;
    if (ya.has(clave)) return ya.get(clave) as S;
    const datos = await pedir(paso, accion, entrada, como, clave);
    ya.set(clave, datos);
    cuantos += 1;
    return datos;
  }

  return {
    negocio,
    cuantos: () => cuantos,
    hecho: (paso) => ya.has(PREFIJO + paso),
    dio<S>(paso: string): S {
      if (!ya.has(PREFIJO + paso)) throw new Error(`Falta hacer «${paso}».`);
      return ya.get(PREFIJO + paso) as S;
    },
    dieron: <S>(prefijo: string) => [...ya].filter(([clave]) => clave.startsWith(PREFIJO + prefijo)).map(([, dio]) => dio as S),
    lee: (fn) => insistiendo(() => conTransaccion(fn)),
    // La clave de lo que sólo mira no se guarda; la de lo suelto que escribe no se repite.
    ve: (accion, entrada, como) => pedir(accion.nombre, accion, entrada, como, randomUUID()),
    hace,
    async apunta<S>(paso: string, datos: S): Promise<S> {
      return (await hace(paso, apuntar, { datos }, { quien: negocio.equipo.duena, en: new Date() })) as S;
    },
  };
}
