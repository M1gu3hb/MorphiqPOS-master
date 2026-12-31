import type { NoPublico, PorqueNoPublico } from '@morphiqpos/contracts';
import { conTransaccion, repoLimite, type repoPublico, type Transaccion } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import { repitiendoSiSeCruza } from '../cruces.ts';
import { repositorio } from '../produccion.ts';
import { huellaDe } from './llaves.ts';
import type { Proveedores } from './proveedores.ts';

/** Una acción de las páginas de los clientes. No hay empleado: quién pregunta sale, si acaso, de su teléfono comprobado. */

export interface ContextoPublico {
  /** Del enlace de la dirección, nunca del cuerpo. */
  readonly negocio: repoPublico.NegocioDelEnlace;
  /** El de esa dirección. */
  readonly enlace: string;
  readonly secreto: string;
  readonly origen: string;
  readonly proveedores: Proveedores;
  readonly direccion: string;
  readonly cookies: string | null;
  readonly ahora: Date;
  readonly correlationId: string;
}

export interface SalidaPublica<S> {
  readonly datos: S;
  readonly cookies?: readonly string[];
}

export interface AccionPublica<E extends ZodType = ZodType, S extends object = object> {
  readonly nombre: string;
  /** Segundos que cualquiera la puede guardar. Sólo la que contesta lo mismo a todos: se pide por GET y sin cuerpo. */
  readonly seGuarda?: number;
  readonly entrada: E;
  /** Como método, para que todas quepan en una lista: la puerta le pasa lo que su propia `entrada` dejó pasar. */
  ejecutar(ctx: ContextoPublico, entrada: E['_output']): Promise<SalidaPublica<S>>;
}

export const definirPublica = <E extends ZodType, S extends object>(accion: AccionPublica<E, S>): AccionPublica<E, S> =>
  accion;

/** Contesta que no. Si iba dentro de una transacción, la deshace. */
export class Negado extends Error {
  readonly no: NoPublico;
  constructor(porque: PorqueNoPublico, mas: Omit<NoPublico, 'ok' | 'porque'> = {}) {
    super(porque);
    this.name = 'Negado';
    this.no = { ok: false, porque, ...mas };
  }
}

export const enTransaccion = <T>(fn: (tx: Transaccion) => Promise<T>): Promise<T> =>
  repitiendoSiSeCruza(() => conTransaccion(fn));

export interface TopePublico {
  /** De quién se lleva la cuenta: una red, un teléfono, el negocio. */
  readonly de: string;
  readonly intentos: number;
  readonly ventanaSegundos: number;
}

/** De qué negocio es la cuenta. */
export interface DondeSeCuenta {
  readonly secreto: string;
  readonly negocio: Pick<repoPublico.NegocioDelEnlace, 'organizacionId'>;
}

export const clavesDe = ({ secreto, negocio }: DondeSeCuenta, topes: readonly TopePublico[]) =>
  topes.map(({ de, ...tope }) => ({
    ...tope,
    clave: huellaDe(secreto, 'tope', negocio.organizacionId, `${de}:${String(tope.ventanaSegundos)}`),
  }));

/** Cuenta en su propia transacción: así queda contado aunque después se conteste que no. */
export async function respetar(ctx: DondeSeCuenta, topes: readonly TopePublico[]): Promise<void> {
  const rebasado = await repoLimite.contarIntento(clavesDe(ctx, topes));
  if (rebasado !== null) throw new Negado('espera', { espera: rebasado.esperaSegundos });
}

/** El rastro, en la misma transacción. Nunca lleva nombre, teléfono, código ni enlace. */
export const anotar = (
  tx: Transaccion,
  { negocio, correlationId }: {
    readonly negocio: Pick<repoPublico.NegocioDelEnlace, 'organizacionId' | 'sucursalId'>;
    readonly correlationId: string;
  },
  { accion, entidad, entidadId, payload = {} }: {
    readonly accion: string;
    readonly entidad: string;
    readonly entidadId: string;
    readonly payload?: Readonly<Record<string, unknown>>;
  },
): Promise<void> =>
  repositorio.escribirAuditoria(tx, {
    organizacionId: negocio.organizacionId,
    identidadId: null,
    terminalId: null,
    accion,
    entidad,
    entidadId,
    correlationId,
    payload: { v: 1, resultado: 'ok', publico: true, sucursalId: negocio.sucursalId, ...payload },
  });
