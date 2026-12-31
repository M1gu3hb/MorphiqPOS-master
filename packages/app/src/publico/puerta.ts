import type { NoPublico, PorqueNoPublico } from '@morphiqpos/contracts';
import { conTransaccion, repoPublico } from '@morphiqpos/data';
import { sirveEnlace } from '@morphiqpos/domain/publico';

import { ErrorDeEntorno, type Entorno } from '../entorno.ts';
import { direccionDe, redDe } from '../http/cabeceras.ts';
import type { PeticionHttp } from '../http/puerta.ts';
import { claseDelFallo, correlationIdDe, registrar } from '../observabilidad.ts';
import { Negado, respetar, type AccionPublica, type SalidaPublica } from './accion.ts';
import type { Proveedores } from './proveedores.ts';

/**
 * La puerta de las páginas de los clientes. Es otra que la del punto de venta, con su propia lista: no lee la sesión de
 * ningún empleado y desde aquí no se llega a ninguna de sus acciones.
 *
 * Cerrada de fábrica. Sin su dirección y su secreto en el servidor, ninguna acción existe.
 */

export interface RespuestaPublicaHttp {
  readonly estado: number;
  readonly cuerpo: NoPublico | (object & { readonly ok: true });
  readonly cabeceras: Readonly<Record<string, string | readonly string[]>>;
}

const ESTADO: Readonly<Record<PorqueNoPublico, number>> = {
  cerrada: 404,
  datos: 400,
  telefono: 400,
  'codigo-malo': 400,
  'codigo-vencido': 400,
  'sin-comprobar': 401,
  espera: 429,
  robot: 403,
  ticket: 409,
  'no-encontrada': 404,
  fallo: 503,
  'dia-cerrado': 409,
  'muy-pronto': 409,
  'muy-lejos': 409,
  lleno: 409,
  ganada: 409,
  'no-cabe': 409,
  llama: 409,
  'ya-tienes': 409,
  'ya-no-se-puede': 409,
  pago: 502,
};

const MAXIMO_BYTES = 16 * 1024;
/** Caben varias personas a la vez: en el restaurante todos salen por la misma red. Lo que cuesta dinero tiene además los suyos. */
const POR_RED = [
  { intentos: 120, ventanaSegundos: 60 },
  { intentos: 600, ventanaSegundos: 600 },
];
/** Se cuenta antes de buscar de quién es el enlace. */
const LA_PUERTA = { organizacionId: 'puerta' };
/** Las redes que ya se pasaron, y hasta cuándo: mientras, se les contesta sin ir a la base. La cuenta de verdad la lleva la base. */
const LAS_QUE_SE_RECUERDAN = 5_000;

export function crearPuertaPublica(
  acciones: Readonly<Record<string, AccionPublica>>,
  arrancar: () => Entorno | Promise<Entorno>,
  proveedores: Proveedores,
  reloj: () => Date = () => new Date(),
) {
  const lista = new Map(Object.entries(acciones));
  const pasadas = new Map<string, number>();

  async function contarLaRed(secreto: string, red: string): Promise<void> {
    const faltan = Math.ceil(((pasadas.get(red) ?? 0) - Date.now()) / 1_000);
    if (faltan > 0) throw new Negado('espera', { espera: faltan });
    pasadas.delete(red);
    try {
      await respetar({ secreto, negocio: LA_PUERTA }, POR_RED.map((tope) => ({ ...tope, de: `red:${red}` })));
    } catch (error) {
      if (error instanceof Negado) {
        if (pasadas.size >= LAS_QUE_SE_RECUERDAN) pasadas.clear();
        pasadas.set(red, Date.now() + (error.no.espera ?? 1) * 1_000);
      }
      throw error;
    }
  }

  async function correr(accion: string, enlace: string, peticion: PeticionHttp, correlationId: string) {
    const suya = lista.get(accion);
    const { secretoDeClientes: secreto, origenDeClientes: origen, organizacion } = await arrancar();
    if (suya === undefined || secreto === null || origen === null) throw new Negado('cerrada');
    const { cabeceras, metodo } = peticion;
    const porGet = suya.seGuarda !== undefined;
    if (metodo !== (porGet ? 'GET' : 'POST')) throw new Negado('datos');
    if (!porGet) exigirQueSeaDeAhi(peticion, origen);

    if (!sirveEnlace(enlace)) throw new Negado('cerrada');
    const direccion = direccionDe(cabeceras);
    await contarLaRed(secreto, redDe(direccion));
    const negocio = await conTransaccion((tx) => repoPublico.leerDelEnlace(tx, organizacion, enlace));
    if (negocio === null) throw new Negado('cerrada');

    const crudo = porGet ? {} : await peticion.leerCuerpo().catch(() => undefined);
    const entrada = suya.entrada.safeParse(crudo);
    if (!entrada.success) throw new Negado('datos');
    const cookies = porGet ? null : cabeceras.get('cookie');
    const ahora = reloj();
    const ctx = { negocio, enlace, secreto, origen, proveedores, direccion, cookies, ahora, correlationId };
    return suya.ejecutar(ctx, entrada.data);
  }

  return async function atenderPublica(
    accion: string,
    enlace: string,
    peticion: PeticionHttp,
  ): Promise<RespuestaPublicaHttp> {
    const correlationId = correlationIdDe(peticion.cabeceras.get('x-correlation-id'));
    const seGuarda = lista.get(accion)?.seGuarda;
    try {
      return responder(await correr(accion, enlace, peticion, correlationId), seGuarda);
    } catch (error) {
      if (error instanceof Negado) return negar(error.no, error.no.porque === 'cerrada' ? seGuarda : undefined);
      registrar({
        nivel: 'error',
        modulo: 'publico',
        correlationId,
        organizacionId: null,
        mensaje: error instanceof ErrorDeEntorno ? error.message : `${accion} falló. ${claseDelFallo(error)}`,
      });
      return negar({ ok: false, porque: 'fallo' });
    }
  };
}

/** Otra página no puede poner esa cabecera sin que el navegador pida permiso, y no se le da. */
function exigirQueSeaDeAhi({ cabeceras }: PeticionHttp, origen: string): void {
  const viene = cabeceras.get('x-morphiqpos-request') === '1' && cabeceras.get('origin') === origen;
  const esJson = /^application\/json\b/i.test(cabeceras.get('content-type') ?? '');
  const bytes = cabeceras.get('content-length')?.trim() ?? '';
  if (!viene || !esJson || !/^\d{1,9}$/.test(bytes) || Number(bytes) > MAXIMO_BYTES) throw new Negado('datos');
}

const cabecerasDe = (seGuarda: number | undefined) => ({
  'cache-control': seGuarda === undefined ? 'no-store' : `public, max-age=${String(seGuarda)}`,
  'content-type': 'application/json; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
});

const responder = (
  { datos, cookies = [] }: SalidaPublica<object>,
  seGuarda: number | undefined,
): RespuestaPublicaHttp => ({
  estado: 200,
  cuerpo: { ...datos, ok: true },
  cabeceras: { ...cabecerasDe(seGuarda), ...(cookies.length > 0 && { 'set-cookie': cookies }) },
});

const negar = (no: NoPublico, seGuarda?: number): RespuestaPublicaHttp => ({
  estado: ESTADO[no.porque],
  cuerpo: no,
  cabeceras: { ...cabecerasDe(seGuarda), ...(no.espera !== undefined && { 'retry-after': String(no.espera) }) },
});
