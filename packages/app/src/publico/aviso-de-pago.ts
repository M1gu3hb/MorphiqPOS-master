import { conTransaccion, repoPublico, repoReservasPagos } from '@morphiqpos/data';
import { sirveEnlace } from '@morphiqpos/domain/publico';

import type { Entorno } from '../entorno.ts';
import { direccionDe, redDe, type Cabeceras } from '../http/cabeceras.ts';
import { claseDelFallo, correlationIdDe, registrar } from '../observabilidad.ts';
import { ponerAlCorriente } from '../reservas/dinero.ts';
import { enTransaccion, Negado, respetar } from './accion.ts';
import type { Proveedores } from './proveedores.ts';

/**
 * Por aquí avisa el proveedor de pagos. Es una puerta aparte: no la llama ninguna página, y necesita el cuerpo tal como llegó
 * para revisar su firma. Contesta 200 en cuanto quedó guardado; si no se pudo guardar, 503, para que lo repita.
 */

export interface AvisoHttp {
  readonly cabeceras: Cabeceras;
  readonly cuerpo: Uint8Array;
}

const MAXIMO_BYTES = 64 * 1024;
const POR_RED = { intentos: 600, ventanaSegundos: 60 };

export function crearPuertaDelCobrador(
  arrancar: () => Entorno | Promise<Entorno>,
  { cobrar }: Proveedores,
  reloj: () => Date = () => new Date(),
) {
  return async function atenderAvisoDePago(enlace: string, { cabeceras, cuerpo }: AvisoHttp): Promise<{ readonly estado: number }> {
    const correlationId = correlationIdDe(cabeceras.get('x-correlation-id'));
    let organizacionId: string | null = null;
    const alerta = (que: string, error: unknown) =>
      registrar({ nivel: 'error', modulo: 'publico', correlationId, organizacionId, mensaje: `${que}. ${claseDelFallo(error)}` });
    const ahora = reloj();
    try {
      const { secretoDeClientes: secreto, origenDeClientes: origen, organizacion } = await arrancar();
      if (cobrar === null || secreto === null || origen === null || !sirveEnlace(enlace)) return { estado: 404 };
      const negocio = await conTransaccion((tx) => repoPublico.leerDelEnlace(tx, organizacion, enlace));
      if (negocio === null) return { estado: 404 };
      if (cuerpo.byteLength > MAXIMO_BYTES) return { estado: 413 };
      await respetar({ secreto, negocio }, [{ ...POR_RED, de: `avisos:${redDe(direccionDe(cabeceras))}` }]);
      const aviso = await cobrar.aviso(cuerpo, cabeceras, ahora);
      if (aviso === null) return { estado: 400 };
      const deQuien = negocio.organizacionId;
      organizacionId = deQuien;
      await enTransaccion((tx) => repoReservasPagos.guardarAviso(tx, deQuien, aviso, ahora));
      // Ya está guardado: si algo falla de aquí en adelante, se aplica en la siguiente vuelta.
      await ponerAlCorriente(cobrar, { organizacionId: deQuien, correlationId, ahora }).catch((error: unknown) => alerta('no se aplicó un aviso', error));
      return { estado: 200 };
    } catch (error) {
      if (error instanceof Negado) return { estado: 429 };
      alerta('no se guardó un aviso de pago', error);
      return { estado: 503 };
    }
  };
}
