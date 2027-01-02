import { describe, expect, it } from 'vitest';

import { jpeg, png, texto, trozoPng, trozoWebp, unidos as junta, webp, webpConAlfa, webpExtendido, webpSinPerdida } from './de-prueba.ts';
import { limpiarImagen } from './limpiar.ts';

/** De lo que llega sólo se guarda la imagen: se reconoce por lo que trae, y lo demás se tira. */

const contiene = (bytes: Uint8Array, que: string) => String.fromCharCode(...bytes).includes(que);
const medidas = (bytes: Uint8Array) => {
  const limpia = limpiarImagen(bytes);
  return limpia && [limpia.formato, limpia.ancho, limpia.alto];
};

describe('la reconoce por lo que trae y dice cuánto mide', () => {
  it.each([
    ['webp', webp(1200, 900), ['webp', 1200, 900]],
    ['webp sin pérdida', webpSinPerdida(512, 300), ['webp', 512, 300]],
    ['webp con transparencia', webpConAlfa(512, 128), ['webp', 512, 128]],
    ['png', png(512, 300), ['png', 512, 300]],
    ['jpeg', jpeg(1200, 900), ['jpeg', 1200, 900]],
    ['jpeg por pasadas', jpeg(640, 480, { marco: 0xc2, pasadas: 3 }), ['jpeg', 640, 480]],
  ] as const)('%s', (_, bytes, dice) => {
    expect(medidas(bytes)).toEqual(dice);
  });

  it('la que no trae nada de más queda idéntica', () => {
    for (const bytes of [webp(40, 30), webpSinPerdida(40, 30), webpConAlfa(40, 30), png(40, 30), jpeg(40, 30)]) {
      expect(limpiarImagen(bytes)?.bytes).toEqual(bytes);
    }
  });

  it('limpiar dos veces da lo mismo', () => {
    const una = limpiarImagen(junta(png(40, 30, [trozoPng('tEXt', texto('hola'))]), texto('cola')));
    expect(limpiarImagen(una?.bytes ?? new Uint8Array())).toEqual(una);
  });
});

describe('lo que no es la imagen se tira', () => {
  const SECRETO = 'GPS 19.4,-99.1';
  it('lo que el teléfono le apunta a la foto: dónde, cuándo y con qué', () => {
    const casos = [
      jpeg(40, 30, { antes: [[0xe1, `Exif\0\0${SECRETO}`], [0xfe, SECRETO], [0xe2, SECRETO]] }),
      png(40, 30, [trozoPng('tEXt', texto(SECRETO)), trozoPng('eXIf', texto(SECRETO)), trozoPng('iCCP', texto(SECRETO))]),
      webpExtendido(40, 30, [trozoWebp('EXIF', texto(SECRETO)), trozoWebp('XMP ', texto(SECRETO)), trozoWebp('ICCP', texto(SECRETO))]),
    ];
    for (const bytes of casos) {
      expect(contiene(bytes, SECRETO)).toBe(true);
      const limpia = limpiarImagen(bytes);
      expect(limpia).toMatchObject({ ancho: 40, alto: 30 });
      expect(contiene(limpia?.bytes ?? bytes, SECRETO)).toBe(false);
    }
  });

  it('de cómo van los colores de un jpeg, sólo eso', () => {
    const colores = 'Adobe\x00\x64\x00\x00\x00\x00\x01';
    const bien = jpeg(40, 30, { antes: [[0xee, colores]] });
    expect(limpiarImagen(bien)?.bytes).toEqual(bien);
    expect(limpiarImagen(jpeg(40, 30, { antes: [[0xee, `${colores}${SECRETO}`]] }))?.bytes).toEqual(jpeg(40, 30));
  });

  it('lo que venga pegado después', () => {
    for (const bytes of [webp(40, 30), png(40, 30), jpeg(40, 30)]) {
      const limpia = limpiarImagen(junta(bytes, texto('algo que no es de la foto')));
      expect(limpia?.bytes).toEqual(bytes);
    }
  });

  it('un png que se mueve se queda en su primer cuadro', () => {
    const limpia = limpiarImagen(png(40, 30, [trozoPng('acTL', new Uint8Array(8)), trozoPng('fcTL', new Uint8Array(26)), trozoPng('fdAT', texto('otro cuadro'))]));
    expect(limpia?.bytes).toEqual(png(40, 30));
  });
});

describe('lo que no es una imagen de éstas no pasa', () => {
  it.each([
    ['nada', new Uint8Array()],
    ['un svg', texto('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['una página', texto('<!doctype html><p>Hola</p>')],
    ['un gif', texto('GIF89a\x01\x00\x01\x00\x00\x00\x00;')],
    ['un webp que se mueve', webpExtendido(40, 30, [trozoWebp('ANIM', new Uint8Array(6))], 0x02)],
    ['un riff que no es webp', junta(texto('RIFF'), new Uint8Array([4, 0, 0, 0]), texto('WAVE'))],
    ['un webp sin imagen', webpExtendido(40, 30, [], 0, false)],
    ['un jpeg sin imagen', new Uint8Array([0xff, 0xd8, 0xff, 0xd9])],
    ['un jpeg sin su marco', jpeg(40, 30, { marco: null })],
    ['un jpeg de los que no se ven en la web', jpeg(40, 30, { marco: 0xc3 })],
    ['un jpeg sin su contenido', jpeg(40, 30, { pasadas: 0 })],
    ['un jpeg que dice dos tamaños', jpeg(40, 30, { antes: [[0xc0, '\x08\x00\x50\x00\x50\x01\x01\x11\x00']] })],
    ['un jpeg con el marco cortado', jpeg(40, 30, { marco: null, antes: [[0xc0, '\x08\x00\x50']] })],
    ['un png sin contenido', png(40, 30, [], { sinDatos: true })],
    ['un png que no empieza por su tamaño', png(40, 30, [], { alReves: true })],
    ['uno de cero', png(0, 30)],
    ['uno de cero', jpeg(40, 0)],
  ])('%s', (_, bytes) => {
    expect(limpiarImagen(bytes)).toBeNull();
  });

  it('un webp que dice medir una cosa y mide otra', () => {
    expect(limpiarImagen(webpExtendido(40, 30, [], 0x10, true, [4000, 3000]))).toBeNull();
  });

  it('uno cortado, se corte donde se corte', () => {
    for (const bytes of [webp(40, 30), webpSinPerdida(40, 30), webpConAlfa(40, 30), png(40, 30), jpeg(40, 30)]) {
      for (let hasta = 0; hasta < bytes.length; hasta += 1) expect(limpiarImagen(bytes.slice(0, hasta)), String(hasta)).toBeNull();
    }
  });

  it('una cuenta que se pasa no lo deja dando vueltas', () => {
    const enorme = webp(40, 30);
    enorme.set([0xff, 0xff, 0xff, 0xff], 16);
    expect(limpiarImagen(enorme)).toBeNull();
    const delPng = png(40, 30);
    delPng.set([0xff, 0xff, 0xff, 0xff], 33);
    expect(limpiarImagen(delPng)).toBeNull();
    const delJpeg = jpeg(40, 30, { antes: [[0xe1, 'x']] });
    delJpeg.set([0, 0], 4);
    expect(limpiarImagen(delJpeg)).toBeNull();
  });
});
