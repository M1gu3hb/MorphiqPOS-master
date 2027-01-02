import { ESTADO_HTTP, type CodigoComando, type Resultado } from '@morphiqpos/contracts';

import { ErrorDeEntorno, type Entorno } from '../entorno.ts';
import { fallo } from '../errores.ts';
import { claseDelFallo, correlationIdDe, registrar } from '../observabilidad.ts';
import { cuerpoCabe, vieneDeLaApp, type Cabeceras } from './cabeceras.ts';

/**
 * La única puerta HTTP del motor. Aquí se comprueba, una vez y para todas las acciones, que exista, que
 * la pida nuestra página y que lo que trae quepa. No sabe nada de Vercel: recibe y devuelve objetos.
 */

export interface PeticionHttp {
  readonly metodo: string;
  readonly cabeceras: Cabeceras;
  /** El cuerpo ya interpretado. Lanza si no es JSON. */
  leerCuerpo(): Promise<unknown>;
}

export interface RespuestaHttp {
  readonly estado: number;
  readonly cuerpo: Resultado<unknown>;
  readonly cabeceras: Readonly<Record<string, string | readonly string[]>>;
}

export interface Llamada {
  readonly entrada: unknown;
  readonly cabeceras: Cabeceras;
  readonly entorno: Entorno;
  readonly correlationId: string;
}

export interface Salida {
  readonly resultado: Resultado<unknown>;
  readonly cookies?: readonly string[];
}

export type Ruta = (llamada: Llamada) => Promise<Salida>;

export function crearPuerta(
  rutas: Readonly<Record<string, Ruta>>,
  arrancar: () => Entorno | Promise<Entorno>,
) {
  const lista = new Map(Object.entries(rutas));

  return async function atender(
    accion: string | undefined,
    peticion: PeticionHttp,
  ): Promise<RespuestaHttp> {
    const { cabeceras } = peticion;
    const correlationId = correlationIdDe(cabeceras.get('x-correlation-id'));
    const rechazar = (estado: number, codigo: CodigoComando, mensaje?: string) => {
      const error = mensaje === undefined ? fallo(codigo) : { codigo, mensaje };
      return responder(estado, { resultado: { ok: false, error, correlationId } });
    };

    const ruta = lista.get(accion ?? '');
    if (ruta === undefined) return rechazar(404, 'NO_ENCONTRADO', 'Esa acción no existe.');

    try {
      const entorno = await arrancar();
      if (peticion.metodo !== 'POST') return rechazar(405, 'ENTRADA_INVALIDA', 'Usa POST.');
      if (!vieneDeLaApp(cabeceras, entorno.origenes)) {
        return rechazar(403, 'SIN_PERMISO', 'Esta petición no viene de la aplicación.');
      }
      if (!/^application\/json\b/i.test(cabeceras.get('content-type') ?? '')) {
        return rechazar(415, 'ENTRADA_INVALIDA', 'El cuerpo tiene que ser JSON.');
      }
      if (!cuerpoCabe(cabeceras, accion)) return rechazar(413, 'ENTRADA_INVALIDA', 'El cuerpo no cabe.');

      let entrada: unknown;
      try {
        entrada = await peticion.leerCuerpo();
      } catch {
        return rechazar(400, 'ENTRADA_INVALIDA');
      }

      const salida = await ruta({ entrada, cabeceras, entorno, correlationId });
      const { resultado } = salida;
      return responder(resultado.ok ? 200 : ESTADO_HTTP[resultado.error.codigo], salida);
    } catch (error) {
      registrar({
        nivel: 'error',
        modulo: 'puerta',
        correlationId,
        organizacionId: null,
        mensaje:
          error instanceof ErrorDeEntorno
            ? error.message
            : `${accion ?? ''} falló. ${claseDelFallo(error)}`,
      });
      return rechazar(500, 'ERROR_INTERNO');
    }
  };
}

function responder(estado: number, { resultado, cookies = [] }: Salida): RespuestaHttp {
  const espera = resultado.ok ? undefined : resultado.error.datos?.['esperaSegundos'];
  return {
    estado,
    cuerpo: resultado,
    cabeceras: {
      'cache-control': 'no-store',
      'content-type': 'application/json; charset=utf-8',
      'x-correlation-id': resultado.correlationId,
      ...(typeof espera === 'number' ? { 'retry-after': String(espera) } : {}),
      ...(cookies.length === 0 ? {} : { 'set-cookie': cookies }),
    },
  };
}
