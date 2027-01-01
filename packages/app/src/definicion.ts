import type { Ambito, Modulo, Rol } from '@morphiqpos/contracts';
import type { ZodType } from 'zod';

import { segmentosDe, type FronteraDelComando } from './sucursal/frontera.ts';

/**
 * Cómo se declara una acción. Lo que se puede comprobar al cargar se comprueba al cargar: una mal
 * declarada no arranca, en vez de fallar en la primera venta.
 */

/** `dominio.verbo`. La base lo exige igual en `comandos_ejecutados`. */
const FORMA_DEL_NOMBRE = /^[a-z][a-z_]*\.[a-z][a-z_]*$/;

/** Lo que ninguna entrada puede pedir: quién eres y dónde estás sale de la sesión. */
const CLAVES_DE_AMBITO = new Set([
  'organizacion_id',
  'organizacionId',
  'sucursal_id',
  'sucursalId',
  'identidad_id',
  'identidadId',
  'empleo_id',
  'empleoId',
  'terminal_id',
  'terminalId',
  'rol',
  'ambito',
]);

/** Alguien de gerencia que puso su PIN para que otro haga algo. */
export interface Autoriza {
  readonly identidadId: string;
  readonly empleoId: string;
  readonly rol: Rol;
}

/** Lo que recibe el cuerpo de una acción. Todo lo que lea o escriba va por `tx`. */
export interface ContextoComando<TX> {
  readonly ambito: Ambito;
  /** Nulo si no se mandó ningún PIN. Se usa con `exigirPermiso`. */
  readonly autoriza: Autoriza | null;
  /** Los que tiene prendidos el negocio. Ya se leyeron para dejarlo pasar: nadie los vuelve a pedir. */
  readonly modulos: ReadonlySet<Modulo>;
  readonly correlationId: string;
  readonly ahora: Date;
  readonly tx: TX;
  /** Un paso con nombre, para que una prueba pueda interrumpirlo ahí. */
  paso<T>(nombre: string, fn: () => Promise<T>): Promise<T>;
  /** El rastro de lo que se hizo. Quien escribe tiene que llamarlo. */
  auditar(datos: {
    readonly entidadId: string | null;
    readonly payload: Readonly<Record<string, unknown>>;
  }): void;
}

/** Algo que ya pasó afuera y que deshacer la transacción no deshace: la terminal ya cobró. */
export interface YaPaso {
  readonly entidadId: string;
  readonly payload: Readonly<Record<string, unknown>>;
  /** Se agrega al motivo del rechazo, si de verdad se pudo anotar. */
  readonly aviso: string;
}

export interface DefinicionComando<TX, E extends ZodType, S> {
  /** `venta.cobrar`: va al permiso, a la auditoría y a la clave de no repetir. */
  readonly nombre: string;
  /** Lo que toca: `orden`, `mesa`… */
  readonly entidad: string;
  /** `true`: pide clave de no repetir y deja rastro. */
  readonly escribe: boolean;
  readonly roles: readonly Rol[];
  /**
   * El módulo que tiene que estar prendido. Se omite en lo que ningún negocio puede apagar (cobrar,
   * abrir caja): una perilla ahí lo dejaría sin vender.
   */
  readonly modulo?: Modulo;
  /**
   * `true`: acepta el PIN de gerencia; `'el_suyo'`: sólo el de quien lo hace, para volver a comprobar que es quien dice. No va
   * en `entrada`: la ruta lo comprueba aparte y no lo pasa.
   */
  readonly pideGerencia?: true | 'el_suyo';
  /** Cuántas veces puede pedirla una persona en ese tiempo, salga bien o mal. Lo cuenta la ruta. */
  readonly tope?: { readonly intentos: number; readonly ventanaSegundos: number };
  /** Qué campos son ids de algo de una sucursal (ver `sucursal/frontera.ts`). */
  readonly sucursal?: FronteraDelComando;
  readonly entrada: E;
  /** Si la acción se rechaza, esto se anota en la auditoría con su clave. Nulo: no pasó nada. */
  readonly yaPaso?: (entrada: E['_output']) => YaPaso | null;
  /** Lo que se guarda para contestar un reintento, si la respuesta lleva algo que sólo se enseña una vez. */
  seGuarda?(salida: S): S;
  readonly ejecutar: (ctx: ContextoComando<TX>, entrada: E['_output']) => Promise<S>;
}

export function definirComando<TX, E extends ZodType, S>(
  definicion: DefinicionComando<TX, E, S>,
): DefinicionComando<TX, E, S> {
  const { nombre, roles, entrada } = definicion;
  if (!FORMA_DEL_NOMBRE.test(nombre)) {
    throw new Error(`La acción «${nombre}» no tiene la forma dominio.verbo, como venta.cobrar.`);
  }
  if (roles.length === 0) {
    throw new Error(`La acción «${nombre}» no la puede usar ningún puesto: falta declararlo.`);
  }
  for (const camino of Object.keys(definicion.sucursal ?? {})) {
    if (tieneElCamino(entrada, segmentosDe(camino))) continue;
    throw new Error(
      `La acción «${nombre}» declara la frontera de «${camino}» y su entrada no tiene ese campo: ` +
        'no protegería nada.',
    );
  }
  const prohibida = clavesDe(entrada).find((clave) => CLAVES_DE_AMBITO.has(clave));
  if (prohibida !== undefined) {
    throw new Error(
      `La acción «${nombre}» pide «${prohibida}» en su entrada. Eso sale de la sesión, nunca de lo ` +
        'que manda la pantalla.',
    );
  }
  if (clavesDe(entrada).includes('pin')) {
    throw new Error(
      `La acción «${nombre}» pide «pin» en su entrada. De ahí pasa a la huella de la petición, que se guarda: son diez mil y se ` +
        'prueban todos. Va aparte, como en `personas/rutas.ts`.',
    );
  }
  return definicion;
}

function clavesDe(esquema: ZodType): readonly string[] {
  return Object.keys((esquema as { shape?: Readonly<Record<string, unknown>> }).shape ?? {});
}

/** ¿Tiene el esquema ese campo? Atraviesa listas y lo que sólo envuelve: opcional, nulo, por omisión… */
function tieneElCamino(esquema: unknown, segmentos: readonly string[]): boolean {
  const def = (esquema as { _zod?: { def?: Readonly<Record<string, unknown>> } } | null)?._zod?.def;
  if (def === undefined) return false;
  if (def['type'] === 'pipe') return tieneElCamino(def['in'], segmentos);
  if (def['innerType'] !== undefined) return tieneElCamino(def['innerType'], segmentos);
  if (def['type'] === 'union') {
    return (def['options'] as readonly unknown[]).some((o) => tieneElCamino(o, segmentos));
  }
  if (def['type'] === 'intersection') {
    return tieneElCamino(def['left'], segmentos) || tieneElCamino(def['right'], segmentos);
  }
  const [primero, ...resto] = segmentos;
  if (primero === undefined) return true;
  if (primero === '[]') return def['type'] === 'array' && tieneElCamino(def['element'], resto);
  if (def['type'] !== 'object') return false;
  const forma = def['shape'] as Readonly<Record<string, unknown>>;
  return Object.hasOwn(forma, primero) && tieneElCamino(forma[primero], resto);
}
