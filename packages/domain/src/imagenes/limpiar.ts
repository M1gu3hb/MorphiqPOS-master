/**
 * De un archivo que dice ser una imagen, sólo la imagen.
 *
 * Se reconoce por lo que trae adentro, no por su nombre, y se vuelve a armar con lo que hace falta para pintarla. Lo demás se
 * tira: dónde y cuándo se tomó, comentarios y lo que venga pegado después. Lo que no se entiende entero no pasa.
 */

export type FormatoDeImagen = 'webp' | 'png' | 'jpeg';
export interface ImagenLimpia {
  readonly formato: FormatoDeImagen;
  readonly ancho: number;
  readonly alto: number;
  readonly bytes: Uint8Array;
}
type Medida = Pick<ImagenLimpia, 'ancho' | 'alto'>;

/** Cómo empieza cada una. */
const ES_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const ES_JPEG = [0xff, 0xd8];

const empieza = (bytes: Uint8Array, con: readonly number[]) => con.every((uno, i) => bytes[i] === uno);
const letras = (bytes: Uint8Array, desde: number) => String.fromCharCode(...bytes.subarray(desde, desde + 4));
const deLetras = (nombre: string) => Uint8Array.from(nombre, (letra) => letra.charCodeAt(0));
const vista = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
function unir(partes: readonly Uint8Array[]): Uint8Array {
  const todo = new Uint8Array(partes.reduce((suma, parte) => suma + parte.length, 0));
  let va = 0;
  for (const parte of partes) {
    todo.set(parte, va);
    va += parte.length;
  }
  return todo;
}

export function limpiarImagen(bytes: Uint8Array): ImagenLimpia | null {
  const limpia = empieza(bytes, ES_PNG) ? limpiarPng(bytes) : empieza(bytes, ES_JPEG) ? limpiarJpeg(bytes) : limpiarWebp(bytes);
  return limpia !== null && limpia.ancho > 0 && limpia.alto > 0 ? limpia : null;
}

// ─── webp: trozos con nombre y largo ───

const LARGO_CABEZA = 8;
const conAlfa = 0x10;

interface TrozoWebp {
  readonly nombre: string;
  readonly datos: Uint8Array;
}
/** Nulo si alguno dice medir más de lo que hay. */
function trozosWebp(bytes: Uint8Array): readonly TrozoWebp[] | null {
  if (bytes.length < 12 || letras(bytes, 0) !== 'RIFF' || letras(bytes, 8) !== 'WEBP') return null;
  const ver = vista(bytes);
  const fin = ver.getUint32(4, true) + LARGO_CABEZA;
  if (fin > bytes.length) return null;
  const trozos: TrozoWebp[] = [];
  for (let va = 12; va < fin; ) {
    if (va + LARGO_CABEZA > fin) return null;
    const largo = ver.getUint32(va + 4, true);
    const desde = va + LARGO_CABEZA;
    if (desde + largo > fin) return null;
    trozos.push({ nombre: letras(bytes, va), datos: bytes.subarray(desde, desde + largo) });
    va = desde + largo + (largo % 2);
  }
  return trozos;
}

function medidaVp8(datos: Uint8Array): Medida | null {
  const esImagenSuelta = datos.length >= 10 && ((datos[0] ?? 1) & 1) === 0 && empieza(datos.subarray(3), [0x9d, 0x01, 0x2a]);
  if (!esImagenSuelta) return null;
  const ver = vista(datos);
  return { ancho: ver.getUint16(6, true) & 0x3fff, alto: ver.getUint16(8, true) & 0x3fff };
}
function medidaVp8l(datos: Uint8Array): Medida | null {
  if (datos.length < 5 || datos[0] !== 0x2f) return null;
  const junto = vista(datos).getUint32(1, true);
  return { ancho: (junto & 0x3fff) + 1, alto: ((junto >>> 14) & 0x3fff) + 1 };
}
const medidaVp8x = (datos: Uint8Array): Medida | null =>
  datos.length < 10 ? null : { ancho: (vista(datos).getUint32(4, true) & 0xffffff) + 1, alto: (vista(datos).getUint32(6, true) >>> 8) + 1 };

function trozoWebp({ nombre, datos }: TrozoWebp): Uint8Array {
  const cabeza = new Uint8Array(LARGO_CABEZA);
  cabeza.set(deLetras(nombre));
  vista(cabeza).setUint32(4, datos.length, true);
  return unir([cabeza, datos, new Uint8Array(datos.length % 2)]);
}
/** La cabecera larga sólo hace falta cuando la transparencia va aparte. */
function cabeceraLarga({ ancho, alto }: Medida): TrozoWebp {
  const datos = new Uint8Array(10);
  const ver = vista(datos);
  datos[0] = conAlfa;
  ver.setUint32(4, ancho - 1, true);
  ver.setUint16(7, (alto - 1) & 0xffff, true);
  return { nombre: 'VP8X', datos };
}

function limpiarWebp(bytes: Uint8Array): ImagenLimpia | null {
  const trozos = trozosWebp(bytes);
  if (trozos === null || trozos.some(({ nombre }) => nombre === 'ANIM' || nombre === 'ANMF')) return null;
  const [imagen, otra] = trozos.filter(({ nombre }) => nombre === 'VP8 ' || nombre === 'VP8L');
  if (imagen === undefined || otra !== undefined) return null;
  const medida = imagen.nombre === 'VP8 ' ? medidaVp8(imagen.datos) : medidaVp8l(imagen.datos);
  if (medida === null) return null;
  const larga = trozos.find(({ nombre }) => nombre === 'VP8X');
  const dice = larga === undefined ? medida : medidaVp8x(larga.datos);
  if (dice?.ancho !== medida.ancho || dice.alto !== medida.alto) return null;
  const alfa = imagen.nombre === 'VP8 ' ? trozos.find(({ nombre }) => nombre === 'ALPH') : undefined;
  const dentro = unir([deLetras('WEBP'), ...(alfa === undefined ? [imagen] : [cabeceraLarga(medida), alfa, imagen]).map(trozoWebp)]);
  return { formato: 'webp', ...medida, bytes: trozoWebp({ nombre: 'RIFF', datos: dentro }) };
}

// ─── png: trozos con largo, nombre y cuenta de control ───

/** Su tamaño, sus colores, lo transparente, los puntos y el final. Lo que se mueve no está. */
const DEL_PNG = new Set(['IHDR', 'PLTE', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'IDAT', 'IEND']);
const LARGO_IHDR = 13;

function limpiarPng(bytes: Uint8Array): ImagenLimpia | null {
  const ver = vista(bytes);
  const quedan: Uint8Array[] = [bytes.subarray(0, ES_PNG.length)];
  let medida: Medida | null = null;
  let conPuntos = false;
  for (let va = ES_PNG.length; va + 12 <= bytes.length; ) {
    const largo = ver.getUint32(va);
    const fin = va + 12 + largo;
    if (fin > bytes.length) return null;
    const nombre = letras(bytes, va + 4);
    // El tamaño va primero y una sola vez.
    if ((nombre === 'IHDR') !== (medida === null)) return null;
    if (nombre === 'IHDR') {
      if (largo !== LARGO_IHDR) return null;
      medida = { ancho: ver.getUint32(va + 8), alto: ver.getUint32(va + 12) };
    }
    if (DEL_PNG.has(nombre)) quedan.push(bytes.subarray(va, fin));
    conPuntos ||= nombre === 'IDAT';
    if (nombre === 'IEND') return medida !== null && conPuntos ? { formato: 'png', ...medida, bytes: unir(quedan) } : null;
    va = fin;
  }
  return null;
}

// ─── jpeg: marcas, y entre ellas los puntos ───

/** Los tres marcos que pinta un navegador: simple, ampliado y por pasadas. Los demás de la familia no. */
const MARCOS = new Set([0xc0, 0xc1, 0xc2]);
/** Cómo van los colores, según Adobe. Siempre mide lo mismo: con más, trae otra cosa. */
const COLORES = 0xee;
const LARGO_COLORES = 14;
const PASADA = 0xda;
const FINAL = 0xd9;
/** Las tablas, el marco, cada cuánto reinicia y cómo van los colores. Lo que apuntan el teléfono y los programas no está. */
const DEL_JPEG = new Set([...MARCOS, 0xc4, 0xdb, 0xdd, COLORES, PASADA]);
const PROHIBIDAS = new Set([0xc3, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xcb, 0xcc, 0xcd, 0xce, 0xcf]);
/** Entre los puntos: un cero después del 0xff, o un reinicio. */
const siguenLosPuntos = (marca: number) => marca === 0 || (marca >= 0xd0 && marca <= 0xd7);

/** Dónde acaban los puntos que empiezan en `desde`: en la marca que sigue. */
function trasLosPuntos(bytes: Uint8Array, desde: number): number {
  let va = desde;
  while (va + 1 < bytes.length && (bytes[va] !== 0xff || siguenLosPuntos(bytes[va + 1] ?? 0))) va += 1;
  return va;
}

function limpiarJpeg(bytes: Uint8Array): ImagenLimpia | null {
  const ver = vista(bytes);
  const quedan: Uint8Array[] = [bytes.subarray(0, ES_JPEG.length)];
  let medida: Medida | null = null;
  let conPuntos = false;
  for (let va = ES_JPEG.length; va + 2 <= bytes.length; ) {
    const marca = bytes[va + 1] ?? 0;
    if (bytes[va] !== 0xff || PROHIBIDAS.has(marca)) return null;
    if (marca === FINAL) {
      quedan.push(bytes.subarray(va, va + 2));
      return medida !== null && conPuntos ? { formato: 'jpeg', ...medida, bytes: unir(quedan) } : null;
    }
    if (va + 4 > bytes.length) return null;
    const largo = ver.getUint16(va + 2);
    let fin = va + 2 + largo;
    if (largo < 2 || fin > bytes.length) return null;
    if (MARCOS.has(marca)) {
      if (medida !== null || largo < 8) return null;
      medida = { ancho: ver.getUint16(va + 7), alto: ver.getUint16(va + 5) };
    }
    if (marca === PASADA) {
      if (medida === null) return null;
      fin = trasLosPuntos(bytes, fin);
      conPuntos = true;
    }
    if (DEL_JPEG.has(marca) && (marca !== COLORES || largo === LARGO_COLORES)) quedan.push(bytes.subarray(va, fin));
    va = fin;
  }
  return null;
}
