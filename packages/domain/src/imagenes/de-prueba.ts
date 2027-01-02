/** Imágenes armadas a mano, sólo con su esqueleto: para probar cómo se leen. No se ven. */

export const texto = (dice: string) => Uint8Array.from(dice, (letra) => letra.charCodeAt(0));
export const unidos = (...partes: readonly (Uint8Array | readonly number[])[]) => Uint8Array.from(partes.flatMap((parte) => [...parte]));
const u32 = (numero: number) => [0, 8, 16, 24].map((corre) => (numero >>> corre) & 255);
const u32be = (numero: number) => u32(numero).reverse();

// ─── webp ───

export const trozoWebp = (nombre: string, datos: Uint8Array) =>
  unidos(texto(nombre), u32(datos.length), datos, new Uint8Array(datos.length % 2));
const riff = (...trozos: readonly Uint8Array[]) => {
  const dentro = unidos(texto('WEBP'), ...trozos);
  return unidos(texto('RIFF'), u32(dentro.length), dentro);
};
const vp8 = (ancho: number, alto: number) =>
  trozoWebp('VP8 ', unidos([0x10, 0, 0, 0x9d, 0x01, 0x2a, ancho & 255, ancho >> 8, alto & 255, alto >> 8, 7, 7, 7]));
export const webp = (ancho: number, alto: number) => riff(vp8(ancho, alto));
export const webpSinPerdida = (ancho: number, alto: number) =>
  riff(trozoWebp('VP8L', unidos([0x2f], u32((ancho - 1) | ((alto - 1) << 14)), [7, 7])));
/** Con cabecera larga. `dice`: el tamaño que declara, si no es el suyo. */
export const webpExtendido = (
  ancho: number, alto: number, trozos: readonly Uint8Array[], banderas = 0, conImagen = true, dice: readonly [number, number] = [ancho, alto],
) => riff(trozoWebp('VP8X', unidos([banderas, 0, 0, 0], u32(dice[0] - 1).slice(0, 3), u32(dice[1] - 1).slice(0, 3))), ...trozos, ...(conImagen ? [vp8(ancho, alto)] : []));
export const webpConAlfa = (ancho: number, alto: number) => webpExtendido(ancho, alto, [trozoWebp('ALPH', unidos([0, 9, 9]))], 0x10);

// ─── png ───

/** Sin la cuenta de control de verdad: nadie la mira aquí. */
export const trozoPng = (nombre: string, datos: Uint8Array) => unidos(u32be(datos.length), texto(nombre), datos, new Uint8Array(4));
export function png(ancho: number, alto: number, demas: readonly Uint8Array[] = [], { sinDatos = false, alReves = false } = {}) {
  const firma = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const tamano = trozoPng('IHDR', unidos(u32be(ancho), u32be(alto), [8, 6, 0, 0, 0]));
  const datos = sinDatos ? [] : [trozoPng('IDAT', texto('los puntos'))];
  const fin = trozoPng('IEND', new Uint8Array());
  return alReves ? unidos(firma, ...datos, tamano, fin) : unidos(firma, tamano, ...demas, ...datos, fin);
}

// ─── jpeg ───

const marca = (cual: number, datos: Uint8Array) => unidos([0xff, cual, (datos.length + 2) >> 8, (datos.length + 2) & 255], datos);
interface DeJpeg {
  readonly marco?: number | null;
  readonly pasadas?: number;
  readonly antes?: readonly (readonly [marca: number, dice: string])[];
}
export function jpeg(ancho: number, alto: number, { marco = 0xc0, pasadas = 1, antes = [] }: DeJpeg = {}) {
  const suMarco = marco === null ? [] : [marca(marco, unidos([8, alto >> 8, alto & 255, ancho >> 8, ancho & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]))];
  // Dentro de la pasada, un 0xff va seguido de cero; y cada tanto viene una marca de reinicio.
  const pasada = unidos(marca(0xda, unidos([3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0])), [1, 2, 0xff, 0, 3, 0xff, 0xd0, 4, 5]);
  return unidos(
    [0xff, 0xd8],
    ...antes.map(([cual, dice]) => marca(cual, texto(dice))),
    marca(0xdb, new Uint8Array(65)),
    ...suMarco,
    marca(0xc4, new Uint8Array(20)),
    ...Array.from({ length: pasadas }, () => pasada),
    [0xff, 0xd9],
  );
}
