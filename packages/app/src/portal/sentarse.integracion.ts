import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { liberarMesa } from '../mesas/soltar.ts';
import { cobrar } from '../venta/cobrar.ts';
import { atender } from '../pruebas/atender.ts';
import { datosDe, portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { sacarTelefonos } from './sacar.ts';

let s: PortalDePrueba;
beforeAll(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const NADA = { yo: null, gente: [], lineas: [], rondas: [], delMesero: [], llama: null, cuenta: null };

async function cobrarla(p: PortalDePrueba, mesa: number) {
  const cajero = p.como('Cajero', { aparato: 'caja' });
  await cajero.hace(abrirCaja, { fondoCentavos: 0 });
  const { id, totalCentavos } = await atender(p, mesa, [['Sopa']]);
  const pagos = [{ metodo: 'tarjeta' as const, montoCentavos: totalCentavos }];
  await cajero.hace(cobrar, { cuentaId: id, totalCentavos, pagos });
}

describe('leer el código de una mesa', () => {
  it('le da su lugar, con una cookie que la página no puede leer', async () => {
    const primero = s.telefono();
    const respuesta = await primero.pedir('sentarse', { llave: s.codigo(1) });
    const { mesa } = datosDe<{ mesa: Awaited<ReturnType<typeof primero.mira>> }>(respuesta);
    expect(mesa).toMatchObject({
      parada: null,
      mesa: { nombre: 'Mesa 1', sillas: 4, mesero: '', abierta: false },
      gente: [{ id: mesa.yo, numero: 1, nombre: 'Teléfono 1', silla: 0 }],
    });
    const cookies = respuesta.cabeceras['set-cookie'] ?? [];
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatch(/^morphiqpos_lugar=[\w-]{43}; .*HttpOnly; SameSite=Lax; Max-Age=86400/);

    const segundo = await s.sentado(1);
    expect((await segundo.mira()).gente.map(({ nombre, silla }) => [nombre, silla])).toEqual([
      ['Teléfono 1', 0],
      ['Teléfono 2', 2],
    ]);
  });

  it('de su llave sólo se guarda la huella', async () => {
    const suyo = await s.sentado(1);
    const llave = suyo.frasco.get('morphiqpos_lugar') ?? '';
    const filas = await obtenerDb()
      .selectFrom('portal_lugares')
      .selectAll()
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .execute();
    expect(filas.length).toBeGreaterThan(0);
    expect(JSON.stringify(filas)).not.toContain(llave);
  });

  it('leerlo otra vez regresa al mismo lugar', async () => {
    const suyo = await s.sentado(1);
    const { yo } = await suyo.mira();
    const cuantos = (await suyo.mira()).gente.length;
    const otraVez = await suyo.lee(1);
    expect(otraVez.mesa.yo).toBe(yo);
    expect(otraVez.mesa.gente).toHaveLength(cuantos);
  });

  it('uno que no existe, uno apagado y uno de otro negocio contestan lo mismo', async () => {
    const otro = await portalDePrueba();
    await obtenerDb()
      .updateTable('mesas')
      .set({ qr_activa: false })
      .where('id', '=', s.mesa(5))
      .execute();
    const suyo = s.telefono();
    const respuestas = [];
    for (const llave of ['abcdefgh234567', s.codigo(5), otro.codigo(1), 'corta', "'; drop table"]) {
      respuestas.push(await suyo.lee(llave));
    }
    for (const respuesta of respuestas) {
      expect(respuesta).toEqual(respuestas[0]);
      expect(respuesta.mesa).toMatchObject({ ...NADA, parada: 'codigo-viejo', mesa: { nombre: '' } });
    }
    expect(suyo.frasco.size).toBe(0);
  });

  it('dos a la vez en una mesa que nadie ha estrenado quedan juntos', async () => {
    const p = await portalDePrueba();
    const telefonos = Array.from({ length: 6 }, () => p.telefono());
    await Promise.all(telefonos.map((uno) => uno.lee(2)));
    const { gente } = await (telefonos[0] ?? p.telefono()).mira();
    expect(gente.map(({ numero }) => numero)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(gente.map(({ silla }) => silla).sort()).toEqual([-1, -1, 0, 1, 2, 3]);
  });

  it('caben 20 teléfonos; al que sigue no se le dice quién está', async () => {
    const p = await portalDePrueba();
    for (let i = 0; i < 20; i += 1) await p.sentado(3);
    const sobra = p.telefono();
    const { no, mesa } = await sobra.lee(3);
    expect(no).toBe('mesa-llena');
    expect(mesa).toMatchObject({ ...NADA, mesa: { nombre: 'Mesa 3' } });
    expect(sobra.frasco.size).toBe(0);
  }, 60_000);
});

describe('cada quien sólo ve su mesa', () => {
  it('sin lugar, con una cookie inventada o con la de otro negocio no se ve nada', async () => {
    const otro = await portalDePrueba();
    const ajeno = await otro.sentado(1);
    const llaves = [undefined, 'x'.repeat(43), 'corta', ajeno.frasco.get('morphiqpos_lugar')];
    for (const llave of llaves) {
      const uno = s.telefono();
      if (llave !== undefined) uno.frasco.set('morphiqpos_lugar', llave);
      expect(await uno.mira()).toMatchObject({ ...NADA, parada: 'cerrada', mesa: { nombre: '' } });
      expect(await uno.intenta({ que: 'llamar', si: true })).toBeNull();
      expect((await uno.pedir('carta-del-comensal')).estado).toBe(404);
    }
    expect((await ajeno.mira()).llama).toBeNull();
  });

  it('la mesa que mande en el cuerpo no se lee', async () => {
    const p = await portalDePrueba();
    const deLa1 = await p.sentado(1);
    const deLa2 = await p.sentado(2);
    await deLa1.hace({
      que: 'llamar',
      si: true,
      mesaId: p.mesa(2),
      organizacionId: p.negocio.organizacionId,
      sucursalId: p.ajena.sucursalId,
    });
    expect((await deLa1.mira()).llama).not.toBeNull();
    expect(await deLa2.mira()).toMatchObject({ llama: null, gente: [{ numero: 1 }] });
  });

  it('al pasarse a otra mesa deja de ver la primera', async () => {
    const p = await portalDePrueba();
    const suyo = await p.sentado(1);
    await suyo.lee(2);
    expect((await suyo.mira()).mesa.nombre).toBe('Mesa 2');
  });

  it('apagado no se sienta nadie, y quien estaba deja de ver', async () => {
    const p = await portalDePrueba();
    const estaba = await p.sentado(1);
    await p.ajustar({ encendido: false });
    expect((await p.telefono().lee(1)).mesa).toMatchObject({ ...NADA, parada: 'apagado' });
    expect(await estaba.mira()).toMatchObject({ ...NADA, parada: 'apagado' });
    expect(await estaba.intenta({ que: 'llamar', si: true })).toBe('no-se-puede');
    expect((await estaba.carta()).secciones).toEqual([]);
  });

  it('de fábrica está apagado, y dañado también', async () => {
    const p = await portalDePrueba();
    const db = obtenerDb();
    for (const valores of ['{}', '{"portal_comensal": 7}', '{"portal_comensal": {"encendido": "si"}}']) {
      await db
        .updateTable('configuracion')
        .set({ valores })
        .where('organizacion_id', '=', p.negocio.organizacionId)
        .execute();
      expect((await p.telefono().lee(1)).mesa.parada).toBe('apagado');
    }
  });

  it('sin el módulo también está apagado', async () => {
    const p = await portalDePrueba();
    await obtenerDb()
      .insertInto('organizacion_modulos')
      .values({ organizacion_id: p.negocio.organizacionId, modulo: 'portal_qr', activo: false })
      .execute();
    expect((await p.telefono().lee(1)).mesa.parada).toBe('apagado');
  });
});

describe('cuándo se acaba su lugar', () => {
  it('ya pagada, quien estaba dice cómo estuvo y quien llega espera', async () => {
    const p = await portalDePrueba();
    const estaba = await p.sentado(1);
    await cobrarla(p, 1);
    expect(await estaba.mira()).toMatchObject({ parada: 'pagada', toca: 'calificar' });
    expect((await estaba.lee(1)).mesa).toMatchObject({ parada: 'pagada', toca: 'calificar' });
    expect((await p.telefono().lee(1)).mesa).toMatchObject({
      ...NADA,
      parada: 'pagada',
      toca: null,
      mesa: { nombre: 'Mesa 1' },
    });

    // La limpian y llega otra gente: el de antes no ve nada de ellos, y al revés.
    await p.como('Mesera').hace(liberarMesa, { mesaId: p.mesa(1) });
    const nuevo = await p.sentado(1);
    expect((await nuevo.mira()).gente).toHaveLength(1);
    await atender(p, 1, [['Tacos']]);
    expect(await estaba.mira()).toMatchObject({ parada: 'pagada', gente: [{ numero: 1 }] });
    expect((await estaba.mira()).delMesero.map(({ nombre }) => nombre)).toEqual(['Sopa']);
    expect(await estaba.intenta({ que: 'llamar', si: true })).toBe('pagada');
    // Si se vuelve a sentar ahí, es alguien nuevo.
    const { mesa } = await estaba.lee(1);
    expect(mesa).toMatchObject({ parada: null, mesa: { abierta: true } });
    expect(mesa.gente).toHaveLength(2);
  });

  it('liberada sin consumir, su cuenta ya no sigue', async () => {
    const p = await portalDePrueba();
    await p.como('Mesera').hace(abrirMesa, { mesaId: p.mesa(1), personas: 2 });
    const suyo = await p.sentado(1);
    await p.como('Mesera').hace(liberarMesa, { mesaId: p.mesa(1) });
    expect(await suyo.mira()).toMatchObject({ ...NADA, parada: 'cerrada' });
  });

  it('en una mesa sin abrir, quien no toca su teléfono en 15 minutos deja de estar', async () => {
    const p = await portalDePrueba();
    const seFue = await p.sentado(1);
    await seFue.hace({ que: 'sumar', platillo: p.platillo('Sopa'), cantidad: 1 });
    await p.pasan(14);
    expect((await seFue.mira()).yo).not.toBeNull();
    const llega = await p.sentado(1);
    expect((await llega.mira()).gente).toHaveLength(2);

    await p.pasan(2);
    expect(await seFue.mira()).toMatchObject({ ...NADA, parada: 'cerrada' });
    expect(await seFue.intenta({ que: 'aqui' })).toBeNull();
    expect((await seFue.mira()).yo).toBeNull();
    // Se fue con lo suyo: el que sigue no lo ve.
    expect(await llega.mira()).toMatchObject({ gente: [{ numero: 2 }], lineas: [] });
    // Y al leer otra vez el código es alguien nuevo.
    expect((await seFue.lee(1)).mesa.gente.map(({ numero }) => numero)).toEqual([2, 3]);
  });

  it('con cualquier toque sigue ahí; con la cuenta abierta no se vence nadie', async () => {
    const p = await portalDePrueba();
    const suyo = await p.sentado(1);
    await p.pasan(10);
    await suyo.hace({ que: 'aqui' });
    await p.pasan(10);
    expect((await suyo.mira()).parada).toBeNull();
    await p.como('Mesera').hace(abrirMesa, { mesaId: p.mesa(1), personas: 2 });
    await p.pasan(300);
    expect(await suyo.mira()).toMatchObject({ parada: null, mesa: { mesero: 'Mesera', abierta: true } });
  });
});

describe('cuántas veces se puede pedir', () => {
  it('por red: al pasarse dice cuánto esperar, y las demás siguen', async () => {
    const p = await portalDePrueba();
    const respuestas = [];
    for (let i = 0; i < 301; i += 1) {
      const uno = p.telefono(`2806:2f0:9120:1a3::${String(i)}`);
      respuestas.push(await uno.pedir('sentarse', { llave: `otra-${String(i)}` }));
    }
    expect(respuestas.slice(0, 300).every(({ estado }) => estado === 200)).toBe(true);
    const frenada = respuestas[300];
    expect(frenada?.estado).toBe(429);
    expect(Number(frenada?.cabeceras['retry-after'])).toBeGreaterThan(0);
    // Los códigos que no son llevan su cuenta: con uno bueno, desde la misma red, se sienta.
    expect((await p.telefono('2806:2f0:9120:1a3::9999').lee(1)).mesa.yo).not.toBeNull();
  });

  it('leer un código que no sienta a nadie no gasta los lugares de los demás', async () => {
    const p = await portalDePrueba();
    const red = '10.8.0.1';
    for (let i = 0; i < 20; i += 1) await p.sentado(1);
    for (let i = 0; i < 61; i += 1) expect((await p.telefono(red).lee(1)).no).toBe('mesa-llena');
    await p.como('Mesera').hace(sacarTelefonos, { mesaId: p.mesa(1) });
    expect((await p.telefono(red).lee(1)).mesa.yo).not.toBeNull();
  }, 60_000);

  it('los que se sientan con un código se cuentan por red: los de otra siguen', async () => {
    const p = await portalDePrueba();
    for (let i = 0; i < 60; i += 1) {
      if (i % 20 === 0) await p.como('Mesera').hace(sacarTelefonos, { mesaId: p.mesa(1) });
      await p.telefono('10.8.0.1').lee(1);
    }
    await p.como('Mesera').hace(sacarTelefonos, { mesaId: p.mesa(1) });
    const suya = await p.telefono('10.8.0.1').pedir('sentarse', { llave: p.codigo(1) });
    expect(suya.estado).toBe(429);
    expect((await p.telefono('10.7.0.1').lee(1)).mesa.yo).not.toBeNull();
    expect((await p.telefono('10.8.0.1').lee(2)).mesa.yo).not.toBeNull();
  }, 60_000);

  it('por teléfono, 30 cada minuto, sin frenar al de al lado', async () => {
    const p = await portalDePrueba();
    const [uno, otro] = [await p.sentado(1), await p.sentado(1)];
    for (let i = 0; i < 30; i += 1) await uno.hace({ que: 'aqui' });
    expect((await uno.pedir('gesto-del-comensal', { intento: 'x', que: 'aqui' })).estado).toBe(429);
    await otro.hace({ que: 'aqui' });
  });

  it('por mesa, 200 cada minuto entre todos, sin frenar a la de al lado', async () => {
    const p = await portalDePrueba();
    const gente = await Promise.all(Array.from({ length: 8 }, () => p.sentado(1)));
    const vecino = await p.sentado(2);
    const estados: number[] = [];
    for (let i = 0; i < 201; i += 1) {
      const uno = gente[i % gente.length];
      const respuesta = await uno?.pedir('gesto-del-comensal', { intento: 'x', que: 'aqui' });
      estados.push(respuesta?.estado ?? 0);
    }
    expect(estados.slice(0, 200).every((estado) => estado === 200)).toBe(true);
    expect(estados[200]).toBe(429);
    await vecino.hace({ que: 'aqui' });
  }, 60_000);

  it('quien no está en ninguna mesa lleva su propia cuenta: no gasta la de quien sí', async () => {
    const p = await portalDePrueba();
    const red = '10.6.0.1';
    const sentada = p.telefono(red);
    await sentada.lee(1);
    const nadie = p.telefono(red);
    nadie.frasco.set('morphiqpos_lugar', 'x'.repeat(43));
    const acciones = ['gesto-del-comensal', 'mesa-del-comensal', 'carta-del-comensal'];
    for (let i = 0; i < 600; i += 1) await nadie.pedir(acciones[i % 3] ?? '', { que: 'aqui' });
    for (const accion of acciones) expect((await nadie.pedir(accion)).estado).toBe(429);
    await sentada.hace({ que: 'aqui' });
    expect((await sentada.mira()).yo).not.toBeNull();
    expect((await sentada.carta()).secciones).not.toEqual([]);
  }, 60_000);

  it('consultar también tiene tope: 120 cada minuto por teléfono', async () => {
    const p = await portalDePrueba();
    const [uno, otro] = [await p.sentado(1), await p.sentado(1)];
    for (let i = 0; i < 60; i += 1) {
      await uno.mira();
      await uno.carta();
    }
    expect((await uno.pedir('mesa-del-comensal')).estado).toBe(429);
    expect((await uno.pedir('carta-del-comensal')).estado).toBe(429);
    await otro.mira();
    // Pedir no se queda sin su parte por estar viendo.
    await uno.pedir('gesto-del-comensal', { intento: 'x', que: 'llamar', si: true });
    expect((await otro.mira()).llama).not.toBeNull();
  }, 60_000);
});

it('sólo lo que cambió se manda otra vez', async () => {
  const p = await portalDePrueba();
  const uno = await p.sentado(1);
  const { version } = await uno.mira();
  expect(datosDe(await uno.pedir('mesa-del-comensal', { version }))).toEqual({ igual: true, ahora: expect.any(String) });
  await uno.hace({ que: 'nombre', nombre: '  Rocío \n ' });
  const despues = datosDe(await uno.pedir('mesa-del-comensal', { version }));
  expect(despues).toMatchObject({ gente: [{ nombre: 'Rocío' }] });

  const carta = await uno.carta();
  expect(datosDe(await uno.pedir('carta-del-comensal', { version: carta.version }))).toEqual({
    igual: true,
  });
});

it('con la mesa se pregunta también si cambió la carta, y sólo a quien tiene lugar', async () => {
  const p = await portalDePrueba();
  const uno = await p.sentado(1);
  const carta = await uno.carta();
  const { version } = await uno.mira();
  const pide = async (entrada: object) => datosDe<Record<string, unknown>>(await uno.pedir('mesa-del-comensal', entrada));
  expect(await pide({ version })).not.toHaveProperty('carta');
  expect((await pide({ version, carta: null }))['carta']).toEqual(carta);
  expect(await pide({ version, carta: carta.version })).toEqual({ igual: true, ahora: expect.any(String), carta: { igual: true } });
  await p.ajustar({ llamar: false });
  expect((await pide({ version, carta: carta.version }))['carta']).toMatchObject({ puede: { llamar: false } });

  const nadie = p.telefono();
  const suya = datosDe(await nadie.pedir('mesa-del-comensal', { carta: null }));
  expect(suya).toMatchObject({ parada: 'cerrada', yo: null });
  expect(suya).not.toHaveProperty('carta');
});
