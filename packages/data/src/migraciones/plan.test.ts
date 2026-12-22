import { describe, expect, it } from 'vitest';

import { CONOCIDAS } from './conocidas.ts';
import { huellaDe, leerMigraciones, type Migracion } from './lectura.ts';
import { planear, prepararSql, type Registrada } from './plan.ts';

const enDisco = leerMigraciones();

/** El registro de una base donde el motor viejo ya aplicó todo, con sus huellas originales. */
function registroDelViejo(): Registrada[] {
  const conocidas = [...CONOCIDAS.values()].map((c) => ({
    version: c.version,
    nombre: c.nombre,
    hash: c.huellaOriginal,
  }));
  const demas = enDisco
    .filter((m) => !CONOCIDAS.has(m.version) && (m.version < 500 || m.version >= 900))
    .map(({ version, nombre, hash }) => ({ version, nombre, hash }));
  return [...conocidas, ...demas].sort((a, b) => a.version - b.version);
}

function conUnaLetraCambiada(version: number): readonly Migracion[] {
  return enDisco.map((m) => {
    if (m.version !== version) return m;
    const sql = m.sql.replace('e', 'a');
    return { ...m, sql, hash: huellaDe(sql) };
  });
}

describe('qué falta por aplicar', () => {
  it('en una base nueva, todo; y las dos omitidas se anotan sin aplicarse', () => {
    const plan = planear(enDisco, []);
    expect(plan.pendientes).toHaveLength(enDisco.length);
    expect(plan.porAnotar.map((c) => c.version)).toEqual([42, 43]);
  });

  it('las nuevas van después de TODO lo del motor viejo, incluida la 900', () => {
    const versiones = planear(enDisco, []).pendientes.map((p) => p.migracion.version);
    const ultimaDelViejo = versiones.lastIndexOf(900);
    expect(versiones.slice(0, ultimaDelViejo).every((v) => v < 500)).toBe(true);
    expect(versiones.slice(ultimaDelViejo + 1).every((v) => v >= 500 && v < 900)).toBe(true);
  });

  it('en la base que ya usa el motor viejo no pide repetir nada suyo', () => {
    const plan = planear(enDisco, registroDelViejo());
    expect(plan.pendientes.every(({ migracion: m }) => m.version >= 500 && m.version < 900)).toBe(true);
    expect(plan.porAnotar).toEqual([]);
  });
});

describe('dejar una para después', () => {
  const sinLa900 = registroDelViejo().filter((fila) => fila.version !== 900);

  it('la que se nombra no se aplica y se dice cuál fue; las demás, sí', () => {
    const plan = planear(enDisco, sinLa900, [900]);
    expect(plan.dejadas.map((m) => m.version)).toEqual([900]);
    expect(plan.pendientes.map((p) => p.migracion.version)).toContain(500);
    expect(plan.pendientes.map((p) => p.migracion.version)).not.toContain(900);
  });

  it('sin nombrarla, se aplica', () => {
    expect(planear(enDisco, sinLa900).pendientes.map((p) => p.migracion.version)).toContain(900);
  });

  it('nombrar una que no está pendiente es un error, no algo que se ignora', () => {
    expect(() => planear(enDisco, registroDelViejo(), [900])).toThrow(/900 no está pendiente/);
  });
});

describe('lo que detiene todo', () => {
  it('una letra cambiada en una migración que no es de las once', () => {
    for (const version of [1, 57, 204, 900]) {
      expect(() => planear(conUnaLetraCambiada(version), registroDelViejo())).toThrow(
        /cambió después de aplicarse/,
      );
    }
  });

  it('una letra cambiada en una de las limpias', () => {
    expect(() => planear(conUnaLetraCambiada(166), registroDelViejo())).toThrow(/166/);
  });

  it('una conocida cuya huella en la base no es exactamente la original', () => {
    for (const version of [42, 183]) {
      const registro = registroDelViejo().map((r) =>
        r.version === version ? { ...r, hash: '0000000000000000' } : r,
      );
      expect(() => planear(enDisco, registro)).toThrow(/huella/);
    }
  });

  it('la huella limpia tampoco vale en el registro: sólo la original', () => {
    const limpia = enDisco.find((m) => m.version === 183);
    const registro = registroDelViejo().map((r) =>
      r.version === 183 ? { ...r, hash: limpia?.hash ?? '' } : r,
    );
    expect(() => planear(enDisco, registro)).toThrow(/183/);
  });

  it('una versión aplicada que este repo no tiene', () => {
    const registro = [...registroDelViejo(), { version: 205, nombre: 'del_viejo', hash: 'x' }];
    expect(() => planear(enDisco, registro)).toThrow(/205/);
  });
});

describe('la 053 sin pg_cron', () => {
  it('cambia sólo la extensión y la tarea, y no toca otra migración', () => {
    const la53 = enDisco.find((m) => m.version === 53);
    const la54 = enDisco.find((m) => m.version === 54);
    if (la53 === undefined || la54 === undefined) throw new Error('falta');
    expect(prepararSql(la53)).toContain('pg_available_extensions');
    expect(prepararSql(la53)).not.toContain('select cron.schedule(');
    expect(prepararSql(la54)).toBe(la54.sql);
  });

  it('si la 053 cambia de forma, avisa en vez de aplicarla a medias', () => {
    const rara = { version: 53, nombre: 'x', archivo: '053_x.sql', sql: 'select 1;', hash: 'x' };
    expect(() => prepararSql(rara)).toThrow(/053/);
  });
});
