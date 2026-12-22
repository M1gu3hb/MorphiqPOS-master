import { describe, expect, it } from 'vitest';

import { CONOCIDAS, HUELLA_DEL_HISTORIAL, huellaParaRegistrar } from './conocidas.ts';
import { huellaDe, leerMigraciones } from './lectura.ts';
import { esNueva } from './plan.ts';
import { sinComentarios } from './sin-comentarios.ts';

const enDisco = leerMigraciones();
const delViejo = enDisco.filter((m) => !esNueva(m.version));
const limpias = [...CONOCIDAS.values()].filter((c) => c.tipo === 'limpia');
const omitidas = [...CONOCIDAS.values()].filter((c) => c.tipo === 'omitida');

describe('la lista de huellas conocidas', () => {
  it('es cerrada: esas once y ninguna más', () => {
    expect([...CONOCIDAS.keys()].sort((a, b) => a - b)).toEqual([
      42, 43, 58, 166, 183, 189, 190, 191, 193, 194, 195,
    ]);
    expect(omitidas.map((c) => c.version)).toEqual([42, 43]);
  });

  it('las dos omitidas no están en el repo', () => {
    for (const { version } of omitidas) {
      expect(enDisco.some((m) => m.version === version), String(version)).toBe(false);
    }
  });

  it.each(limpias)('la $version del repo es la copia limpia, y su SQL es el original', (limpia) => {
    const migracion = enDisco.find((m) => m.version === limpia.version);
    expect(migracion?.hash).toBe(limpia.huellaLimpia);
    // La huella del SQL original sin comentarios se midió una vez contra el archivo original.
    expect(huellaDe(sinComentarios(migracion?.sql ?? ''))).toBe(limpia.huellaDelSql);
  });

  it('una copia limpia se registra con la huella original', () => {
    for (const limpia of limpias) {
      const migracion = enDisco.find((m) => m.version === limpia.version);
      if (migracion === undefined) throw new Error('falta');
      expect(huellaParaRegistrar(migracion)).toBe(limpia.huellaOriginal);
    }
  });

  it('una copia limpia retocada no se acepta', () => {
    const migracion = enDisco.find((m) => m.version === 183);
    if (migracion === undefined) throw new Error('falta');
    const sql = `${migracion.sql}\n-- una letra más`;
    expect(() => huellaParaRegistrar({ ...migracion, sql, hash: huellaDe(sql) })).toThrow(/183/);
  });

  it('una omitida que reaparece en el repo no se acepta', () => {
    const intrusa = { version: 42, nombre: 'x', archivo: '042_x.sql', sql: 'a', hash: 'b' };
    expect(() => huellaParaRegistrar(intrusa)).toThrow(/042/);
  });
});

describe('el historial del motor viejo', () => {
  it('son 129 archivos y nadie los ha tocado', () => {
    expect(delViejo).toHaveLength(129);
    const todas = delViejo.map((m) => `${String(m.version)}:${huellaParaRegistrar(m)}`).join('\n');
    expect(huellaDe(todas)).toBe(HUELLA_DEL_HISTORIAL);
  });
});
