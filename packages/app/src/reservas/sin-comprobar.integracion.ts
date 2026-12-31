import { randomUUID } from 'node:crypto';

import { cerrarDb, conTransaccion, obtenerDb, repoReservasEnLinea } from '@morphiqpos/data';
import { TOPES_RESERVA as T } from '@morphiqpos/domain/reservas';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { alas, conReservas, HOY, miaDe, no, type ConReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { bloquear, pausar } from './configurar.ts';
import { verLibro } from './libro.ts';

/** Apartar mientras no hay con quién mandar un código: el teléfono va escrito, y nada de lo que se contesta dice si ya se conocía. */

const ANA = '5541234567';
const BETO = '5587654321';

let s: Servicio;
let r: ConReservas;
beforeEach(async () => {
  s = await servicioDePrueba();
  r = await conReservas(s, {}, null, { mandar: null, esPersona: null });
});
afterAll(cerrarDb);

const cita = (mas: object = {}) => r.cita({ telefono: ANA, ...mas });
const idDe = async (folio: string) => (await r.guardada(folio)).id;
const cuantasHay = async () => {
  const { rows } = await sql<{ n: number }>`
    select count(*)::int as n from reservas_linea where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
  return rows[0]?.n;
};
/** Un teléfono inventado distinto cada vez. */
let serie = 0;
const otroTelefono = () => `55${String(20_000_000 + (serie += 1))}`;

describe('con el teléfono escrito', () => {
  it('la página lo dice, aparta, y con su llave se consulta, se cambia y se cancela', async () => {
    expect(await r.celular().pedir('rl-casa', {}, { metodo: 'GET' })).toMatchObject({ cuerpo: { comprueba: false } });
    const suyo = r.celular();
    const mia = miaDe(await suyo.pedir('rl-apartar', cita({ telefono: '+52 55 4123-4567' })));
    expect(mia).toMatchObject({ estado: 'confirmada', min: alas(20), personas: 2, puede: { cambiar: true, cancelar: true } });
    expect(mia.folio).toMatch(/^\S{4,}$/);
    expect(await r.guardada(mia.folio)).toMatchObject({ telefono: ANA, nombre: 'Ana Pérez' });
    expect(miaDe(await suyo.pedir('rl-mia', { llave: mia.llave })).folio).toBe(mia.folio);
    const cambiada = await suyo.pedir('rl-cambiar', { intento: randomUUID(), llave: mia.llave, personas: 3, dia: HOY, min: alas(21), lugar: null, respuestas: {} });
    expect(miaDe(cambiada)).toMatchObject({ folio: mia.folio, personas: 3, min: alas(21) });
    expect(miaDe(await suyo.pedir('rl-cancelar', { llave: mia.llave })).estado).toBe('cancelada');
    expect(miaDe(await suyo.pedir('rl-cancelar', { llave: mia.llave })).estado).toBe('cancelada');
  });

  it('el folio solo no abre nada, ni el teléfono escrito enseña lo que tiene', async () => {
    const mia = miaDe(await r.celular().pedir('rl-apartar', cita()));
    const otro = r.celular();
    expect(await otro.pedir('rl-mia', { llave: mia.folio })).toMatchObject(no('no-encontrada'));
    expect(await otro.pedir('rl-cancelar', { llave: mia.folio })).toMatchObject(no('no-encontrada'));
    expect(await otro.pedir('rl-mias', { telefono: ANA })).toMatchObject({ estado: 401, ...no('sin-comprobar') });
    // Haber apartado tampoco comprueba el teléfono de nadie.
    await otro.pedir('rl-apartar', cita({ min: alas(15) }));
    expect(await otro.pedir('rl-mias')).toMatchObject({ estado: 401, ...no('sin-comprobar') });
    expect([...otro.frasco.keys()].filter((nombre) => nombre.startsWith('__Host-tel-'))).toEqual([]);
  });

  it('uno que no es un teléfono no aparta nada', async () => {
    for (const telefono of ['', '123', '0000000000', undefined]) {
      expect([telefono, await r.celular().pedir('rl-apartar', cita({ telefono }))]).toMatchObject([telefono, { estado: 400, ...no('telefono') }]);
    }
    expect(await cuantasHay()).toBe(0);
  });

  it('repetida es la misma, también a la vez; y dos por la misma mesa, una', async () => {
    await r.configurar({ elige: 'mapa' });
    const [ana, beto] = [r.celular(), r.celular()];
    const lugar = { mesa: s.mesa(1) };
    const suya = cita({ lugar });
    const salen = await Promise.all([ana.pedir('rl-apartar', suya), ana.pedir('rl-apartar', suya), beto.pedir('rl-apartar', cita({ lugar, telefono: BETO }))]);
    const bien = salen.filter(({ cuerpo }) => cuerpo.ok);
    const mal = salen.filter(({ cuerpo }) => !cuerpo.ok);
    expect(new Set(bien.map((una) => miaDe(una).folio)).size).toBe(1);
    expect(mal.length).toBeGreaterThan(0);
    for (const una of mal) expect(una).toMatchObject({ estado: 409, ...no('ganada') });
    expect(await cuantasHay()).toBe(1);
  });
});

describe('lo que contesta no dice quién ha reservado', () => {
  it('con un teléfono que ya tiene mesa a esa hora, contesta lo mismo que con uno nuevo', async () => {
    await r.celular().pedir('rl-apartar', cita());
    const [conocido, nuevo] = [await r.celular().pedir('rl-apartar', cita()), await r.celular().pedir('rl-apartar', cita({ telefono: BETO }))];
    const forma = (salio: typeof nuevo) => {
      const { llave, folio, lugar, ...demas } = miaDe(salio);
      return { estado: salio.estado, demas };
    };
    expect(forma(conocido)).toEqual(forma(nuevo));
  });

  it('el bloqueado oye lo mismo que quien se pasó de las que puede su aparato', async () => {
    const mia = miaDe(await r.celular().pedir('rl-apartar', cita()));
    await r.como('Gerente').hace(bloquear, { id: await idDe(mia.folio) });
    const bloqueado = await r.celular().pedir('rl-apartar', cita({ min: alas(15) }));

    const terco = r.celular();
    for (let n = 0; n < T.nuevasPorAparatoDia; n += 1) {
      expect((await terco.pedir('rl-apartar', cita({ telefono: otroTelefono(), dia: '2027-03-05', min: alas(13 + n) }))).cuerpo.ok).toBe(true);
    }
    const pasado = await terco.pedir('rl-apartar', cita({ telefono: otroTelefono(), dia: '2027-03-06' }));
    expect(bloqueado).toMatchObject({ estado: 409, ...no('llama') });
    expect(pasado).toEqual(bloqueado);
  });

  it('una hora que no se da contesta igual con cualquier teléfono, y no se le cuenta a nadie', async () => {
    for (let n = 0; n < T.vivasPorTelefono; n += 1) await r.celular().pedir('rl-apartar', cita({ min: alas(14 + 3 * n) }));
    const suya = miaDe(await r.celular().pedir('rl-apartar', cita({ telefono: BETO, min: alas(20) })));
    await r.como('Gerente').hace(bloquear, { id: await idDe(suya.folio) });
    const van = await r.llevan('reservas:sin-comprobar', 3_600);
    const red = '203.0.113.20';
    const salen = [];
    for (const telefono of [ANA, BETO, otroTelefono()]) salen.push(await r.celular(red).pedir('rl-apartar', cita({ telefono, min: alas(3) })));
    expect(salen[0]).toMatchObject({ estado: 409, ...no('dia-cerrado') });
    expect(salen[1]).toEqual(salen[0]);
    expect(salen[2]).toEqual(salen[0]);
    expect(await r.llevan(`reservas:${red}`, 3_600)).toBe(0);
    expect(await r.llevan('reservas:sin-comprobar', 3_600)).toBe(van);
  });

  it('que ese teléfono ya faltó lo sabe el restaurante, no quien lo escribe', async () => {
    await r.configurar({ siFalto: { desde: 1, pide: 'reviso', monto: { por: 'persona', centavos: 10_000 } } });
    const antes = miaDe(await r.celular().pedir('rl-apartar', cita({ min: alas(15) })));
    await sql`update reservas_personas set faltas = 2 where id = ${(await r.guardada(antes.folio)).personaId}`.execute(obtenerDb());
    const { cuerpo } = await r.celular().pedir('rl-apartar', cita({ min: alas(20) }));
    expect(cuerpo).toMatchObject({ mia: { estado: 'por-contestar', pide: { porque: 'siempre' } } });
    expect(JSON.stringify(cuerpo)).not.toContain('falto');
    const { porContestar } = await r.como('Gerente').hace(verLibro, {});
    expect(porContestar).toMatchObject([{ faltas: 2, pide: { porque: 'falto' }, telefono: ANA }]);
  });
});

describe('cuántas se pueden', () => {
  it('por teléfono, desde el aparato que sea', async () => {
    for (let n = 0; n < T.vivasPorTelefono; n += 1) {
      expect((await r.celular().pedir('rl-apartar', cita({ min: alas(14 + 3 * n) }))).cuerpo.ok).toBe(true);
    }
    expect(await r.celular().pedir('rl-apartar', cita({ min: alas(21) }))).toMatchObject(no('llama'));
  });

  it('por negocio: pasado el tope, se hace por teléfono', async () => {
    await r.gastar('reservas:sin-comprobar', 3_600, T.nuevasSinComprobarHora);
    expect(await r.celular().pedir('rl-apartar', cita())).toMatchObject(no('llama'));
    expect(await cuantasHay()).toBe(0);
  });

  it('la que no se apartó no cuenta', async () => {
    const suyo = r.celular();
    await r.configurar({ cerrados: ['2027-03-05'] });
    for (let n = 0; n < T.nuevasPorAparatoDia + 2; n += 1) {
      expect(await suyo.pedir('rl-apartar', cita({ dia: '2027-03-05' }))).toMatchObject(no('dia-cerrado'));
    }
    expect((await suyo.pedir('rl-apartar', cita())).cuerpo.ok).toBe(true);
    expect(await r.llevan('reservas:sin-comprobar', 3_600)).toBe(1);
  });

  it('a quien se le dijo que llame se le cuenta en su red, y a nadie más', async () => {
    for (let n = 0; n < T.vivasPorTelefono; n += 1) await r.celular().pedir('rl-apartar', cita({ min: alas(14 + 3 * n) }));
    const suyo = r.celular('203.0.113.9');
    expect(await suyo.pedir('rl-apartar', cita({ min: alas(21) }))).toMatchObject(no('llama'));
    expect((await suyo.pedir('rl-apartar', cita({ telefono: BETO, min: alas(3) }))).cuerpo.ok).toBe(false);
    expect(await r.llevan('reservas:203.0.113.9', 3_600)).toBe(1);
    expect(await r.llevan('reservas:sin-comprobar', 3_600)).toBe(T.vivasPorTelefono);
    await r.gastar('reservas:203.0.113.9', 3_600, T.nuevasPorRedHora);
    expect(await suyo.pedir('rl-apartar', cita({ telefono: BETO }))).toMatchObject(no('llama'));
    expect((await r.celular().pedir('rl-apartar', cita({ telefono: BETO }))).cuerpo.ok).toBe(true);
  });

  it('por red en un día, aunque cambie de teléfono y de aparato', async () => {
    const red = '203.0.113.21';
    await r.gastar(`reservas:dia:${red}`, 86_400, T.nuevasPorRedDia);
    expect(await r.celular(red).pedir('rl-apartar', cita())).toMatchObject(no('llama'));
    expect((await r.celular().pedir('rl-apartar', cita())).cuerpo.ok).toBe(true);
  });

  it('quien ya se pasó de las de su teléfono no gasta las del negocio', async () => {
    const suyo = miaDe(await r.celular().pedir('rl-apartar', cita()));
    const { personaId } = await r.guardada(suyo.folio);
    const { rows } = await sql<{ telefono_huella: string }>`select telefono_huella from reservas_personas where id = ${personaId}`.execute(obtenerDb());
    await r.gastar(`reservas:telefono:${rows[0]?.telefono_huella ?? ''}`, 86_400, T.nuevasPorTelefonoDia);
    const van = await r.llevan('reservas:sin-comprobar', 3_600);
    expect(await r.celular().pedir('rl-apartar', cita({ min: alas(15) }))).toMatchObject(no('llama'));
    expect(await r.llevan('reservas:sin-comprobar', 3_600)).toBe(van);
  });

  it('una red que insiste espera, salga o no: al apartar, al cambiar y al cancelar, cada cosa aparte', async () => {
    const mia = miaDe(await r.celular().pedir('rl-apartar', cita()));
    const red = '203.0.113.22';
    const cambio = { intento: randomUUID(), llave: mia.llave, personas: 2, dia: HOY, min: alas(3), lugar: null, respuestas: {} };
    const casos = [
      ['apartar', cita({ telefono: BETO, min: alas(3) }), 'dia-cerrado'], ['cambiar', cambio, 'dia-cerrado'], ['cancelar', { llave: mia.folio }, 'no-encontrada'],
    ] as const;
    for (const [que, cuerpo, porque] of casos) {
      await r.gastar(`reservas:${que}:${red}`, 600, T.intentosPorRed - 1);
      expect(await r.celular(red).pedir(`rl-${que}`, cuerpo)).toMatchObject(no(porque));
      const pasada = await r.celular(red).pedir(`rl-${que}`, cuerpo);
      expect(pasada).toMatchObject({ estado: 429, ...no('espera'), cabeceras: { 'retry-after': expect.stringMatching(/^\d+$/) } });
    }
    // Desde otra red, la misma reserva se sigue pudiendo cancelar.
    expect(miaDe(await r.celular().pedir('rl-cancelar', { llave: mia.llave })).estado).toBe('cancelada');
  });

  it('lo que no se da se contesta sin esperar a quien tiene apartado ese día', async () => {
    let suelta = () => {};
    let yaLoTiene = () => {};
    const tomado = new Promise<void>((si) => (yaLoTiene = si));
    const alguien = conTransaccion(async (tx) => {
      await repoReservasEnLinea.apartarDias(tx, s.negocio.sucursalId, [HOY]);
      yaLoTiene();
      await new Promise<void>((si) => (suelta = si));
    });
    await tomado;
    try {
      const tarde = new Promise((si) => setTimeout(si, 5_000, 'se quedó esperando'));
      expect(await Promise.race([r.celular().pedir('rl-apartar', cita({ min: alas(3) })), tarde])).toMatchObject(no('dia-cerrado'));
    } finally {
      suelta();
      await alguien;
    }
  });

  it('la galleta del aparato no la lee la página y no lleva nada de nadie', async () => {
    const { cabeceras } = await r.celular().pedir('rl-apartar', cita());
    const [galleta = ''] = [cabeceras['set-cookie'] ?? []].flat();
    expect(galleta).toMatch(/^__Host-rl-[0-9a-f]{8}=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
  });
});

it('en pausa no se aparta ni se cambia; la que ya se tenía se ve y se cancela, y apagada del todo no se abre nada', async () => {
  const suyo = r.celular();
  const [mia, otra] = [miaDe(await suyo.pedir('rl-apartar', cita())), miaDe(await suyo.pedir('rl-apartar', cita({ min: alas(15) })))];
  const abierta = await suyo.pedir('rl-casa', {}, { metodo: 'GET' });
  await r.como('Gerente').hace(pausar, { si: true });
  // Con qué dibujar su reserva, y nada de lo que se podría apartar.
  const { cuerpo } = await suyo.pedir('rl-casa', {}, { metodo: 'GET' });
  expect(Object.keys(cuerpo).sort()).toEqual(['cara', 'comprueba', 'estado', 'maxPersonas', 'negocio', 'ok', 'textos', 'tolerancia', 'zona']);
  expect(abierta.cuerpo).toMatchObject({ ...cuerpo, estado: 'abierta' });
  expect(await suyo.pedir('rl-apartar', cita({ min: alas(18) }))).toMatchObject(no('cerrada'));
  const cambio = { intento: randomUUID(), llave: mia.llave, personas: 3, dia: HOY, min: alas(21), lugar: null, respuestas: {} };
  expect(await suyo.pedir('rl-cambiar', cambio)).toMatchObject(no('cerrada'));
  expect(miaDe(await suyo.pedir('rl-mia', { llave: mia.llave }))).toMatchObject({ estado: 'confirmada', personas: 2, puede: { cambiar: false, cancelar: true } });
  expect(miaDe(await suyo.pedir('rl-cancelar', { llave: mia.llave })).estado).toBe('cancelada');
  await sql`update reservas_ajustes set estado = 'apagada' where sucursal_id = ${s.negocio.sucursalId}`.execute(obtenerDb());
  for (const accion of ['rl-mia', 'rl-cancelar']) expect(await suyo.pedir(accion, { llave: otra.llave })).toMatchObject({ estado: 404, ...no('cerrada') });
  expect((await r.guardada(otra.folio)).estado).toBe('confirmada');
});

it('treinta días después de la reserva su llave ya no abre, y contesta lo mismo que una que no existe', async () => {
  const suyo = r.celular();
  const mia = miaDe(await suyo.pedir('rl-apartar', cita()));
  const inventada = `${mia.llave.slice(0, -1)}${mia.llave.endsWith('A') ? 'B' : 'A'}`;
  // Son las doce y es para las ocho de la noche.
  r.pasan((8 + T.llaveDias * 24) * 60);
  expect(miaDe(await suyo.pedir('rl-mia', { llave: mia.llave })).folio).toBe(mia.folio);
  r.pasan(1);
  const cambio = { intento: randomUUID(), personas: 2, dia: HOY, min: alas(21), lugar: null, respuestas: {} };
  for (const [accion, cuerpo] of [['rl-mia', {}], ['rl-cancelar', {}], ['rl-cambiar', cambio], ['rl-dias', { personas: 2 }]] as const) {
    const con = (llave: string) => suyo.pedir(accion, { ...cuerpo, [accion === 'rl-dias' ? 'mueve' : 'llave']: llave });
    const vieja = await con(mia.llave);
    expect(vieja).toMatchObject({ estado: 404, ...no('no-encontrada') });
    expect(vieja).toEqual(await con(inventada));
  }
  // El restaurante la conserva lo que haya dicho que guarda.
  expect((await r.guardada(mia.folio)).nombre).toBe('Ana Pérez');
});

it('el rastro no dice con qué teléfono', async () => {
  await r.celular().pedir('rl-apartar', cita());
  const { rows } = await sql<{ todo: string }>`
    select payload::text as todo from auditoria where organizacion_id = ${s.negocio.organizacionId} and accion like 'reservas.%'`.execute(obtenerDb());
  expect(rows.length).toBeGreaterThan(0);
  for (const { todo } of rows) for (const suyo of [ANA, 'Ana']) expect(todo).not.toContain(suyo);
});
