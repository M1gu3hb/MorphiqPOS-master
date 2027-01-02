import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';

import type { AlmacenDeImagenes } from '../imagenes/almacen.ts';

/** Un almacén de imágenes de mentira, en esta computadora. Revisa la firma por su cuenta, como el de verdad, y guarda lo que le llega. */

export interface Guardado {
  readonly bytes: Buffer;
  readonly tipo: string | undefined;
  readonly cache: string | undefined;
}
export interface AlmacenDeMentira {
  readonly senas: AlmacenDeImagenes;
  /** Por nombre, con su carpeta. */
  readonly tiene: ReadonlyMap<string, Guardado>;
  /** Cuántas peticiones le llegaron de cada clase. */
  readonly cuantas: { PUT: number; DELETE: number };
  /** Las siguientes tantas contestan que no. */
  falla(cuantas: number, conQue?: 'PUT' | 'DELETE'): void;
  cerrar(): Promise<void>;
}

const CUBETA = '/storage/v1/s3/imagenes/';
const sha = (que: string | Buffer) => createHash('sha256').update(que).digest('hex');

async function cuerpoDe(peticion: IncomingMessage): Promise<Buffer> {
  const partes: Buffer[] = [];
  for await (const parte of peticion) partes.push(parte as Buffer);
  return Buffer.concat(partes);
}

/** Vuelve a hacer la firma con lo que de verdad llegó. */
function bienFirmada({ method = '', url = '', headers }: IncomingMessage, cuerpo: Buffer, { llave, llaveId, region }: AlmacenDeImagenes): boolean {
  const partes = /^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request, SignedHeaders=([a-z0-9;-]+), Signature=([0-9a-f]{64})$/.exec(headers.authorization ?? '');
  if (partes === null) return false;
  const [, id, dia = '', donde, nombres = '', firma] = partes;
  if (id !== llaveId || donde !== region || headers['x-amz-content-sha256'] !== sha(cuerpo)) return false;
  const lineas = nombres.split(';').map((nombre) => `${nombre}:${String(headers[nombre] ?? '')}\n`).join('');
  const pedido = `${method}\n${url}\n\n${lineas}\n${nombres}\n${sha(cuerpo)}`;
  const sello = `AWS4-HMAC-SHA256\n${String(headers['x-amz-date'])}\n${dia}/${region}/s3/aws4_request\n${sha(pedido)}`;
  let con: Buffer | string = `AWS4${llave}`;
  for (const paso of [dia, region, 's3', 'aws4_request', sello]) con = createHmac('sha256', con).update(paso).digest();
  return (con as Buffer).toString('hex') === firma;
}

export async function almacenDeMentira(): Promise<AlmacenDeMentira> {
  const tiene = new Map<string, Guardado>();
  const cuantas = { PUT: 0, DELETE: 0 };
  const fallan = { PUT: 0, DELETE: 0 };
  const servidor = createServer((peticion, respuesta) => {
    void cuerpoDe(peticion).then((bytes) => {
      const contesta = (estado: number) => respuesta.writeHead(estado).end();
      const { method, url = '', headers } = peticion;
      if ((method !== 'PUT' && method !== 'DELETE') || !url.startsWith(CUBETA)) return contesta(405);
      cuantas[method] += 1;
      if (!bienFirmada(peticion, bytes, senas)) return contesta(403);
      if (fallan[method] > 0) return (fallan[method] -= 1), contesta(503);
      const nombre = url.slice(CUBETA.length);
      if (method === 'DELETE') return tiene.delete(nombre), contesta(204);
      tiene.set(nombre, { bytes, tipo: headers['content-type'], cache: headers['cache-control'] });
      return contesta(200);
    });
  });
  await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));
  const puerto = (servidor.address() as { port: number }).port;
  const senas: AlmacenDeImagenes = {
    escribe: `http://127.0.0.1:${String(puerto)}${CUBETA.slice(0, -1)}`,
    seVen: 'https://prueba.supabase.co/storage/v1/object/public/imagenes',
    region: 'us-east-1',
    llaveId: randomBytes(8).toString('hex'),
    llave: randomBytes(16).toString('hex'),
  };
  return {
    senas,
    tiene,
    cuantas,
    falla: (veces, conQue = 'PUT') => void (fallan[conQue] = veces),
    cerrar: () => new Promise((listo) => void servidor.close(() => listo())),
  };
}

// ─── Imágenes sólo con su esqueleto. No se ven. ───

const trozo = (nombre: string, datos: Buffer) => {
  const largo = Buffer.alloc(4);
  largo.writeUInt32LE(datos.length);
  return Buffer.concat([Buffer.from(nombre), largo, datos, Buffer.alloc(datos.length % 2)]);
};
/** Un webp. `dice`: algo que trae escrito adentro, y que no debe guardarse. `relleno`: para que pese. */
export function unWebp(ancho: number, alto: number, { dice, relleno = 3 }: { readonly dice?: string; readonly relleno?: number } = {}): Buffer {
  const cabeza = Buffer.from([0x10, 0, 0, 0x9d, 0x01, 0x2a, ancho & 255, ancho >> 8, alto & 255, alto >> 8]);
  const imagen = trozo('VP8 ', Buffer.concat([cabeza, randomBytes(relleno)]));
  return trozo('RIFF', Buffer.concat([Buffer.from('WEBP'), imagen, ...(dice === undefined ? [] : [trozo('EXIF', Buffer.from(dice))])]));
}
const enTexto = (piezas: Readonly<Record<string, Buffer>>) =>
  Object.fromEntries(Object.entries(piezas).map(([cual, bytes]) => [cual, bytes.toString('base64')]));

export const fotoDePrueba = (cambia: Readonly<Record<string, Buffer>> = {}) => ({
  uso: 'platillo',
  piezas: enTexto({ grande: unWebp(1200, 900), chica: unWebp(480, 360), dia: unWebp(96, 72), noche: unWebp(96, 72), ...cambia }),
});
export const logoDePrueba = () => ({ uso: 'logo', piezas: enTexto({ claro: unWebp(512, 200), oscuro: unWebp(512, 200), tinta: unWebp(512, 180) }) });
export const portadaDePrueba = () => ({ uso: 'portada', piezas: enTexto({ grande: unWebp(1200, 800) }) });
