import { describe, expect, it } from 'vitest';

import {
  LARGO_DEL_MENSAJE,
  PAPEL_DE_FABRICA,
  leerAjustesDelPapel,
  renglonesQueSalen,
} from './campos-del-papel.ts';

describe('lo que sale en cada papel', () => {
  it('de fábrica, sin dirección, teléfono ni RFC', () => {
    expect(renglonesQueSalen(PAPEL_DE_FABRICA, 'ticket')).toEqual([
      'logo', 'sucursal', 'atendio', 'cliente', 'desglose', 'pago', 'qr', 'mensaje',
    ]);
    expect(renglonesQueSalen(PAPEL_DE_FABRICA, 'comanda')).toEqual(['atendio']);
  });

  it('la precuenta no dice cómo se pagó: todavía no se paga', () => {
    expect(renglonesQueSalen(leerAjustesDelPapel({ fuera: { precuenta: [] } }), 'precuenta')).not.toContain('pago');
  });

  it('quitar algo de un papel no lo quita de los demás', () => {
    const ajustes = leerAjustesDelPapel({ fuera: { ticket: ['logo'] } });
    expect(renglonesQueSalen(ajustes, 'ticket')).not.toContain('logo');
    expect(renglonesQueSalen(ajustes, 'ticket')).toContain('rfc');
    expect(renglonesQueSalen(ajustes, 'precuenta')).toContain('logo');
  });
});

describe('lo guardado', () => {
  it.each([null, undefined, 'roto', 7, [], {}, { fuera: null, copias: 'dos', mensaje: 5 }])('%j vuelve a lo de fábrica', (guardado) => {
    expect(leerAjustesDelPapel(guardado)).toEqual(PAPEL_DE_FABRICA);
  });

  it('se lee igual que se guardó', () => {
    const ajustes = {
      fuera: { ticket: ['logo', 'qr'], precuenta: [], comanda: ['atendio'], corte: ['entrega'] },
      copias: { ticket: 2, precuenta: 1, comanda: 3, corte: 1 },
      mensaje: 'Vuelve pronto',
    };
    expect(leerAjustesDelPapel(JSON.parse(JSON.stringify(ajustes)))).toEqual(ajustes);
  });

  it('folio, total, repetidos y renglones de otro papel no se cuelan', () => {
    const { fuera } = leerAjustesDelPapel({ fuera: { ticket: ['qr', 'total', 'folio', 'qr', 'entrega', 3], comanda: ['logo'] } });
    expect(fuera.ticket).toEqual(['qr']);
    expect(fuera.comanda).toEqual([]);
  });

  it('de una a tres copias', () => {
    const { copias } = leerAjustesDelPapel({ copias: { ticket: 0, precuenta: 99, comanda: 1.5, corte: Number.NaN } });
    expect(copias).toEqual({ ticket: 1, precuenta: 3, comanda: 1, corte: 1 });
  });
});

describe('el mensaje del final', () => {
  const mensaje = (texto: string) => leerAjustesDelPapel({ mensaje: texto }).mensaje;

  it('vacío es sin mensaje, no el de fábrica', () => {
    expect(mensaje('   ')).toBe('');
  });

  it('cabe en el papel y no parte un emoji a la mitad', () => {
    expect(mensaje('a'.repeat(60))).toHaveLength(LARGO_DEL_MENSAJE);
    expect(mensaje(`${'a'.repeat(47)}🌮🌮`)).toBe(`${'a'.repeat(47)}🌮`);
  });

  it('no le da órdenes a la impresora', () => {
    expect(mensaje('Gracias\n\u001Bm\u0000 vuelve')).toBe('Gracias m vuelve');
  });
});
