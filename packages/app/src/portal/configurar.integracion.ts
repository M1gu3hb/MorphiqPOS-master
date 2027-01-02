import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { regla } from '../pruebas/atender.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { fijarPortal, verPortal } from './configurar.ts';

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const duena = () => s.como('Dueña');
const ver = () => duena().hace(verPortal, {});
type Cambio = Omit<(typeof fijarPortal.entrada)['_input'], 'version'>;
const fijar = (cambio: Cambio, version: number) => duena().hace(fijarPortal, { ...cambio, version });
const guardado = async () => {
  const { valores } = await obtenerDb()
    .selectFrom('configuracion')
    .select('valores')
    .where('organizacion_id', '=', s.negocio.organizacionId)
    .executeTakeFirstOrThrow();
  return valores as Record<string, unknown>;
};
const deFabrica = () =>
  sql`delete from configuracion where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
const CONFLICTO = { ok: false, error: { codigo: 'CONFLICTO_ESTADO' } };
const INVALIDA = { ok: false, error: { codigo: 'ENTRADA_INVALIDA' } };

describe('el portal del negocio', () => {
  it('de fábrica está apagado, y dice qué secciones tienen algo a la venta', async () => {
    await deFabrica();
    const portal = await ver();
    expect(portal).toMatchObject({
      puede: { encendido: false, pide: true, llamar: true, cuenta: true, propina: true, confirma: 'mesero' },
      guardado: { diseno: 'color', cambios: {} },
      colores: {},
      cambio: null,
      version: 0,
    });
    expect(portal.secciones.length).toBeGreaterThan(1);
    expect(portal.secciones.every(({ platillos }) => platillos > 0)).toBe(true);
  });

  it('se enciende y el teléfono lo recibe en su siguiente consulta; se apaga, y también', async () => {
    await deFabrica();
    const uno = s.telefono();
    expect((await uno.lee(1)).mesa.parada).toBe('apagado');
    const { version } = await fijar({ puede: { encendido: true } }, 0);
    expect(version).toBe(1);
    expect((await uno.lee(1)).no).toBeNull();
    const quedo = await fijar({ puede: { llamar: false, confirma: 'mesa' } }, 1);
    expect(quedo.cambio).toMatchObject({ quien: 'Dueña' });
    expect((await uno.carta()).puede).toMatchObject({ llamar: false, pide: true, confirma: 'mesa' });
    expect(await uno.intenta({ que: 'llamar', si: true })).toBe('no-se-puede');
    await fijar({ puede: { encendido: false } }, 2);
    expect((await uno.mira()).parada).toBe('apagado');
  });

  it('cómo se ve le llega al teléfono; lo que no se tocó no viaja', async () => {
    const portal = await ver();
    const uno = await s.sentado(1);
    const sopas = portal.secciones[0]?.id ?? '';
    const aspecto = {
      diseno: 'grande',
      cambios: { color: { de: 'suyo', hex: '#aa3311' }, saludo: 'Hola', ve: { fotos: false } },
    } as const;
    await fijar({ guardado: aspecto, colores: { [sopas]: '#112233' } }, portal.version);
    expect(await uno.carta()).toMatchObject({ guardado: aspecto, colores: { [sopas]: '#112233' } });
    // Nulo quita el color.
    const quedo = await fijar({ colores: { [sopas]: null } }, portal.version + 1);
    expect(quedo).toMatchObject({ guardado: aspecto, colores: {} });
  });

  it('una sección que no sale no se ve ni se puede pedir; si no quedara ninguna, salen todas', async () => {
    const portal = await ver();
    const uno = await s.sentado(1);
    const todas = (await uno.carta()).secciones;
    const [primera, ...otras] = todas;
    const escondido = primera?.platillos.find(({ agotado, grupos }) => !agotado && grupos.length === 0);
    if (primera === undefined || escondido === undefined) throw new Error('La carta no sirve de prueba.');
    const sumar = { que: 'sumar', platillo: escondido.id, cantidad: 1 };
    await uno.hace(sumar);
    const sin = (fuera: string[]) => ({ guardado: { diseno: 'color' as const, cambios: { fuera } } });
    await fijar(sin([primera.id]), portal.version);
    expect((await uno.carta()).secciones.map(({ id }) => id)).toEqual(otras.map(({ id }) => id));
    expect(await uno.intenta(sumar)).toBe('no-existe');
    expect((await uno.mira()).lineas).toMatchObject([{ acabo: true }]);
    await fijar(sin(todas.map(({ id }) => id)), portal.version + 1);
    expect((await uno.carta()).secciones).toHaveLength(todas.length);
    expect((await uno.mira()).lineas).toMatchObject([{ acabo: false }]);
  });

  it('sin nada a la venta no se enciende, pero lo demás sí se cambia', async () => {
    await deFabrica();
    await obtenerDb()
      .updateTable('productos')
      .set({ visible_en_menu_digital: false })
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .execute();
    expect((await ver()).secciones).toEqual([]);
    expect(
      await duena().intenta(fijarPortal, { version: 0, puede: { encendido: true } }),
    ).toMatchObject(regla('PORTAL_SIN_CARTA'));
    expect((await fijar({ puede: { llamar: false } }, 0)).puede).toMatchObject({
      encendido: false,
      llamar: false,
    });
  });
});

it('cuántos días se guarda lo de los clientes: 90 de fábrica, y se cambia', async () => {
  const { version, guardaDias, puede } = await ver();
  expect(guardaDias).toBe(90);
  const quedo = await fijar({ guardaDias: 30 }, version);
  expect(quedo).toMatchObject({ guardaDias: 30, puede, version: version + 1 });
  // Cambiar otra cosa no lo regresa.
  expect((await fijar({ puede: { llamar: false } }, quedo.version)).guardaDias).toBe(30);
  for (const malo of [0, 366, 1.5]) {
    expect(await duena().intenta(fijarPortal, { version: 2, guardaDias: malo })).toMatchObject({
      ok: false,
      error: { codigo: 'ENTRADA_INVALIDA' },
    });
  }
});

describe('dos personas a la vez', () => {
  it('si cambiaron otra parte, se aplica encima; si fue la misma, se dice quién', async () => {
    const { version } = await ver();
    await s.como('Dueña').hace(fijarPortal, { version, puede: { llamar: false } });
    const quedo = await fijar({ puede: { cuenta: false } }, version);
    expect(quedo.puede).toMatchObject({ llamar: false, cuenta: false });
    const choca = await duena().intenta(fijarPortal, { version, puede: { llamar: true } });
    expect(choca).toMatchObject({
      ...CONFLICTO,
      error: { mensaje: 'Dueña cambió esto mientras lo veías.', datos: { quien: 'Dueña', partes: 'llamar' } },
    });
    // Poner lo mío: otra vez, con lo que hay.
    expect((await fijar({ puede: { llamar: true } }, quedo.version)).puede.llamar).toBe(true);
    // Pedir lo que ya está no choca ni cuenta como cambio.
    const igual = await fijar({ puede: { llamar: true } }, version);
    expect(igual.version).toBe(quedo.version + 1);
  });

  it('en el mismo instante no se pierde ninguno, aunque nadie hubiera guardado nada', async () => {
    await deFabrica();
    const cambios = [{ llamar: false }, { cuenta: false }, { pide: false }];
    await Promise.all(cambios.map((puede) => fijar({ puede }, 0)));
    expect(await ver()).toMatchObject({
      version: 3,
      puede: { llamar: false, cuenta: false, pide: false, encendido: false },
    });
  });

  it('no toca los ajustes de nadie más', async () => {
    await s.ajustar({}, { portal_qr_permitir_propina_cliente: true, algo_del_viejo: [1, 2] });
    const { version } = await ver();
    await fijar({ puede: { cuenta: false } }, version);
    expect(await guardado()).toMatchObject({
      portal_qr_permitir_propina_cliente: true,
      algo_del_viejo: [1, 2],
    });
  });
});

describe('lo que no se acepta', () => {
  it('nada raro en lo que va a la calle', async () => {
    const aspecto = (cambios: object) => ({ guardado: { diseno: 'color', cambios } });
    const malos = [
      {},
      { puede: {} },
      { puede: { porcentajes: [10] } },
      { puede: { encendido: 'si' } },
      { guardado: { diseno: 'otro', cambios: {} } },
      { colores: { 'no-es-id': '#112233' } },
      { colores: { [crypto.randomUUID()]: 'red' } },
      aspecto({ color: { de: 'suyo', hex: 'url(x)' } }),
      aspecto({ saludo: 'a'.repeat(121) }),
      aspecto({ portada: 'javascript:alert(1)' }),
      aspecto({ portada: '//otro.sitio/x.png' }),
      aspecto({ portada: 'data:image/png;base64,AAAA' }),
      aspecto({ portada: `https://x.mx/${'a'.repeat(600)}` }),
      aspecto({ otra: true }),
    ];
    for (const malo of malos) {
      expect(await duena().intenta(fijarPortal, { version: 0, ...malo }), JSON.stringify(malo)).toMatchObject(
        INVALIDA,
      );
    }
    const { version } = await ver();
    // La de otro sitio tampoco: la suya se sube (imagenes/subir.ts).
    expect(await duena().intenta(fijarPortal, { version, ...aspecto({ portada: 'https://fotos.ejemplo.mx/portada.webp' }) })).toMatchObject(CONFLICTO);
    const portada = '/morphiqpos/assets/portada.webp';
    expect((await fijar({ guardado: { diseno: 'color', cambios: { portada } } }, version)).guardado).toEqual({
      diseno: 'color',
      cambios: { portada },
    });
  });

  it('sólo quien configura el negocio, y sólo lo suyo', async () => {
    for (const quien of ['Gerente', 'Cajero', 'Mesera', 'Cocinero'] as const) {
      const sinPermiso = { ok: false, error: { codigo: 'SIN_PERMISO' } };
      expect(await s.como(quien).intenta(verPortal, {})).toMatchObject(sinPermiso);
      expect(
        await s.como(quien).intenta(fijarPortal, { version: 0, puede: { encendido: true } }),
      ).toMatchObject(sinPermiso);
    }
    const otro = await portalDePrueba();
    const { version } = await ver();
    await fijar({ puede: { llamar: false } }, version);
    expect((await otro.como('Dueña').hace(verPortal, {})).puede.llamar).toBe(true);
  });

  it('lo guardado y dañado vale lo de fábrica, sin tirar lo demás ni la carta', async () => {
    const uno = await s.sentado(1);
    await s.ajustar({ guardado: { diseno: 'x', cambios: 7 }, colores: 'rojo', cambios: { version: 'a' } });
    expect(await ver()).toMatchObject({
      guardado: { diseno: 'color', cambios: {} },
      colores: {},
      version: 0,
      puede: { encendido: true },
    });
    expect((await uno.carta()).guardado).toEqual({ diseno: 'color', cambios: {} });
    expect((await s.como('Mesera').hace(verSalon, {})).mesas.length).toBeGreaterThan(0);
  });
});
