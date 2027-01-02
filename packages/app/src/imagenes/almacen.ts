import { createHash, createHmac } from 'node:crypto';

/**
 * El almacén de imágenes: el de Supabase, por su puerta compatible con S3. Sólo el servidor tiene la llave; quien ve una imagen la pide
 * directo de ahí, sin pasar por el motor.
 */

export interface AlmacenDeImagenes {
  /** A dónde se mandan: la puerta del almacén con su cubeta. */
  readonly escribe: string;
  /** Desde dónde se ven: la dirección pública de la misma cubeta. */
  readonly seVen: string;
  readonly region: string;
  readonly llaveId: string;
  readonly llave: string;
}

const ESPERA_MS = 20_000;
/** Nunca cambian: una imagen nueva lleva otra dirección. */
const PARA_SIEMPRE = 'public, max-age=31536000, immutable';

const huellaDe = (que: string | Uint8Array) => createHash('sha256').update(que).digest('hex');
const sellar = (con: string | Buffer, que: string) => createHmac('sha256', con).update(que).digest();

export interface PorFirmar {
  readonly metodo: 'PUT' | 'DELETE' | 'GET';
  readonly url: string;
  readonly cabeceras: Readonly<Record<string, string>>;
  readonly cuerpo: Uint8Array;
}

/** La firma que pide S3 (versión 4): con qué llave, de cuándo y de qué petición. Devuelve las cabeceras con ella. */
export function firmar(
  { region, llaveId, llave }: Pick<AlmacenDeImagenes, 'region' | 'llaveId' | 'llave'>,
  { metodo, url, cabeceras, cuerpo }: PorFirmar,
  ahora: Date,
): Readonly<Record<string, string>> {
  const { host, pathname } = new URL(url);
  const cuando = ahora.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const dia = cuando.slice(0, 8);
  const todas: Readonly<Record<string, string>> = { ...cabeceras, host, 'x-amz-content-sha256': huellaDe(cuerpo), 'x-amz-date': cuando };
  const nombres = Object.keys(todas).toSorted();
  const firmadas = nombres.join(';');
  const peticion = [metodo, pathname, '', ...nombres.map((nombre) => `${nombre}:${todas[nombre] ?? ''}`), '', firmadas, huellaDe(cuerpo)].join('\n');
  const alcance = `${dia}/${region}/s3/aws4_request`;
  const porSellar = ['AWS4-HMAC-SHA256', cuando, alcance, huellaDe(peticion)].join('\n');
  const delDia = [region, 's3', 'aws4_request'].reduce(sellar, sellar(`AWS4${llave}`, dia));
  const firma = sellar(delDia, porSellar).toString('hex');
  // `host` la pone quien manda la petición.
  const { host: _, ...van } = todas;
  return { ...van, authorization: `AWS4-HMAC-SHA256 Credential=${llaveId}/${alcance}, SignedHeaders=${firmadas}, Signature=${firma}` };
}

const NADA = new Uint8Array();

async function pedir(almacen: AlmacenDeImagenes, metodo: 'PUT' | 'DELETE', archivo: string, cabeceras: Readonly<Record<string, string>> = {}, cuerpo: Uint8Array = NADA) {
  const url = `${almacen.escribe}/${archivo}`;
  const respuesta = await fetch(url, {
    method: metodo,
    headers: firmar(almacen, { metodo, url, cabeceras, cuerpo }, new Date()),
    ...(metodo === 'PUT' && { body: Uint8Array.from(cuerpo) }),
    redirect: 'error',
    signal: AbortSignal.timeout(ESPERA_MS),
  });
  await respuesta.body?.cancel();
  return respuesta.status;
}

/** El almacén no contestó lo que se esperaba. Sólo lleva su número: lo demás puede traer señas de la cubeta. */
export class ElAlmacenNo extends Error {
  readonly code: string;
  constructor(estado: number) {
    super('el almacén de imágenes no lo hizo');
    this.name = 'ElAlmacenNo';
    this.code = String(estado);
  }
}

export async function ponerArchivo(almacen: AlmacenDeImagenes, archivo: string, tipo: string, bytes: Uint8Array): Promise<void> {
  const estado = await pedir(almacen, 'PUT', archivo, { 'cache-control': PARA_SIEMPRE, 'content-type': tipo }, bytes);
  if (estado !== 200) throw new ElAlmacenNo(estado);
}

/** Uno que ya no está cuenta como quitado. */
export async function quitarArchivo(almacen: AlmacenDeImagenes, archivo: string): Promise<void> {
  const estado = await pedir(almacen, 'DELETE', archivo);
  if (![200, 204, 404].includes(estado)) throw new ElAlmacenNo(estado);
}
