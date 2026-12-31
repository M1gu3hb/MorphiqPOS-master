import { randomUUID } from 'node:crypto';

import { cerrarDb, conTransaccion, obtenerDb, repoReservasEnLinea } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { reservarMesa } from '../mesas/reservas.ts';
import { alas, conReservas, HOY, miaDe, no, type ConReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { bloquear, pausar } from './configurar.ts';

/** La página donde cualquiera aparta, contra su puerta de verdad. */

const ANA = '5541234567';
const BETO = '5587654321';
const CARLA = '5510203040';

let s: Servicio;
let r: ConReservas;
beforeEach(async () => {
  s = await servicioDePrueba();
  r = await conReservas(s);
});
afterAll(cerrarDb);

const horas = async (mas: object = {}) => {
  const { cuerpo } = await r.celular().pedir('rl-horas', { personas: 2, dia: HOY, ...mas });
  return (cuerpo as unknown as { horas: readonly { min: number; hay: string; pide: object }[] }).horas;
};
const cuantasHay = async () => {
  const { rows } = await sql<{ n: number }>`
    select count(*)::int as n from reservas_linea where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
  return rows[0]?.n;
};

describe('lo que ve cualquiera', () => {
  it('la casa, sin nada de cómo trabaja por dentro, y se puede guardar un minuto', async () => {
    const casa = await r.celular().pedir('rl-casa', {}, { metodo: 'GET' });
    expect(casa).toMatchObject({
      estado: 200,
      cabeceras: { 'cache-control': 'public, max-age=60' },
      cuerpo: { ok: true, estado: 'abierta', desde: HOY, hasta: '2027-04-03', elige: 'asignan', plano: null, zonas: [], cancelaHoras: null },
    });
    const todo = JSON.stringify(casa.cuerpo);
    for (const nuestro of ['siFalto', 'enLinea', 'reglas', 'mesasFuera', s.negocio.organizacionId]) expect(todo).not.toContain(nuestro);
  });

  it('con el mapa van las mesas que se dan, sin decir si están ocupadas', async () => {
    await r.configurar({ elige: 'mapa', mesasFuera: [s.mesa(5)] });
    const { cuerpo } = await r.celular().pedir('rl-casa', {}, { metodo: 'GET' });
    const { plano } = cuerpo as unknown as { plano: { mesas: readonly { id: string }[] } };
    expect(plano.mesas.map(({ id }) => id).sort()).toEqual([1, 2, 3, 4].map((n) => s.mesa(n)).sort());
    expect(JSON.stringify(plano)).not.toContain('libre');
  });

  it('el mapa dice dónde está cada mesa y nada de lo que pasa en ella', async () => {
    await r.configurar({ elige: 'mapa' });
    const mapaDe = async () => ((await r.celular().pedir('rl-casa', {}, { metodo: 'GET' })).cuerpo as unknown as { mapa: { mesas: readonly object[] } }).mapa;
    const vacio = await mapaDe();
    const [una = {}] = vacio.mesas;
    expect(Object.keys(una).sort()).toEqual(['acomodo', 'capacidad', 'forma', 'id', 'numero', 'tamano', 'x', 'y', 'zonaId']);
    await r.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    expect(await mapaDe()).toEqual(vacio);
    await r.configurar({ elige: 'zona' });
    expect((await r.celular().pedir('rl-casa', {}, { metodo: 'GET' })).cuerpo).toMatchObject({ plano: null, mapa: null });
  });

  it('las horas que faltan, y un día que no abre', async () => {
    const hoy = await horas();
    expect(hoy[0]).toMatchObject({ min: alas(13), hay: 'si', pide: { cobro: 'nada', revisa: false } });
    expect(hoy.at(-1)?.min).toBe(alas(22));
    r.pasan(150);
    expect((await horas())[0]?.min).toBe(alas(15, 30));
    await r.configurar({ cerrados: ['2027-03-05'] });
    expect(await horas({ dia: '2027-03-05' })).toEqual([]);
    const { cuerpo } = await r.celular().pedir('rl-dias', { personas: 2 });
    expect(cuerpo).toMatchObject({ dias: expect.arrayContaining([{ dia: HOY, hay: 'si' }, { dia: '2027-03-05', hay: 'cerrado' }]) });
  });

  it('nunca publicada contesta igual que una dirección que no existe; en pausa dice cómo se llama', async () => {
    const otro = await servicioDePrueba();
    const { paginasDe } = await import('../pruebas/publico.ts');
    const sinPublicar = await paginasDe(otro);
    const nunca = await sinPublicar.celular().pedir('rl-casa', {}, { metodo: 'GET' });
    const inventada = await sinPublicar.celular().pedir('rl-casa', {}, { metodo: 'GET', enlace: 'no-hay-nadie-aqui' });
    expect(nunca).toEqual(inventada);
    expect(nunca).toMatchObject({ estado: 404, ...no('cerrada') });

    const { celular, mia } = await r.apartada(ANA);
    await r.como('Gerente').hace(pausar, { si: true });
    expect(await celular.pedir('rl-casa', {}, { metodo: 'GET' })).toMatchObject({ cuerpo: { ok: true, estado: 'pausada' } });
    expect(await celular.pedir('rl-horas', { personas: 2, dia: HOY })).toMatchObject(no('cerrada'));
    expect(await celular.pedir('rl-apartar', r.cita({ min: alas(15) }))).toMatchObject(no('cerrada'));
    // Lo ya apartado se sigue viendo, también desde otro celular con su teléfono comprobado, y se puede cancelar.
    await r.otroRato(ANA);
    expect(await (await r.comprobado(ANA)).pedir('rl-mias')).toMatchObject({ cuerpo: { mias: [{ folio: mia.folio }] } });
    expect(miaDe(await celular.pedir('rl-mia', { llave: mia.llave })).puede.cancelar).toBe(true);
    expect(miaDe(await celular.pedir('rl-cancelar', { llave: mia.llave })).estado).toBe('cancelada');
  });
});

describe('apartar', () => {
  it('sin teléfono comprobado no se aparta nada', async () => {
    expect(await r.celular().pedir('rl-apartar', r.cita())).toMatchObject({ estado: 401, ...no('sin-comprobar') });
    expect(await cuantasHay()).toBe(0);
  });

  it('queda confirmada, con su mesa ocupada de cuarto en cuarto y sin decir cuál', async () => {
    const { celular, mia } = await r.apartada(ANA, { respuestas: { ocasion: 'Cumple', alergias: 'Nuez', nota: ' ' } });
    expect(mia).toMatchObject({
      estado: 'confirmada', dia: HOY, min: alas(20), dura: 90, personas: 2, nombre: 'Ana Pérez', lugar: { zona: 'Salón' },
      pagado: 0, hasta: null, cancelaHasta: null, puede: { cambiar: true, cancelar: true, pagar: false },
    });
    expect(mia.lugar).not.toHaveProperty('mesa');
    // Sólo se guarda lo que el negocio pregunta.
    expect(await r.guardada(mia.folio)).toMatchObject({ estado: 'confirmada', cuartos: 6, telefono: ANA, respuestas: { ocasion: 'Cumple' } });
    expect(await celular.pedir('rl-mias')).toMatchObject({ cuerpo: { mias: [{ folio: mia.folio, llave: mia.llave }] } });
    expect(await r.celular().pedir('rl-mia', { llave: mia.llave })).toMatchObject({ cuerpo: { mia: { folio: mia.folio } } });
  });

  it('repetida, es la misma', async () => {
    const celular = await r.comprobado(ANA);
    const cita = r.cita();
    const [una, otra] = await Promise.all([celular.pedir('rl-apartar', cita), celular.pedir('rl-apartar', cita)]);
    expect(miaDe(una).folio).toBe(miaDe(otra).folio);
    expect(miaDe(await celular.pedir('rl-apartar', cita)).folio).toBe(miaDe(una).folio);
    expect(await cuantasHay()).toBe(1);
  });

  it('la misma mesa a la vez: gana una, y a la otra se le dice qué hay', async () => {
    await r.configurar({ elige: 'mapa' });
    const [ana, beto] = [await r.comprobado(ANA), await r.comprobado(BETO)];
    const lugar = { mesa: s.mesa(1) };
    const salen = await Promise.all([ana.pedir('rl-apartar', r.cita({ lugar })), beto.pedir('rl-apartar', r.cita({ lugar }))]);
    const [gano, perdio] = [salen.find(({ cuerpo }) => cuerpo.ok), salen.find(({ cuerpo }) => !cuerpo.ok)];
    expect(gano).toBeDefined();
    expect(miaDe(gano ?? { cuerpo: {} }).lugar).toMatchObject({ mesaId: s.mesa(1) });
    expect(perdio).toMatchObject({ estado: 409, ...no('ganada') });
    const { parecidas } = perdio?.cuerpo as unknown as { parecidas: readonly { lugar: object }[] };
    expect(parecidas).toHaveLength(3);
    expect(parecidas[0]?.lugar).not.toEqual(lugar);
    // La que perdió no gastó de sus intentos y aparta otra.
    expect(await cuantasHay()).toBe(1);
  });

  it('aunque parezca libre, la base no da dos veces la misma mesa', async () => {
    await r.configurar({ elige: 'mapa' });
    const lugar = { mesa: s.mesa(1) };
    const { mia } = await r.apartada(ANA, { lugar });
    // Se cancela por fuera, sin soltar su mesa: a la vista está libre.
    await sql`update reservas_linea set estado = 'cancelada' where folio = ${mia.folio}`.execute(obtenerDb());
    const beto = await r.comprobado(BETO);
    expect(await beto.pedir('rl-apartar', r.cita({ lugar }))).toMatchObject({ estado: 409, ...no('ganada') });
    expect(await cuantasHay()).toBe(1);
  });

  it('no se da la que ya tiene gente, la que apartó el equipo ni la que no sirve', async () => {
    await r.configurar({ elige: 'mapa' });
    await r.como('Mesera').hace(reservarMesa, { mesaId: s.mesa(2), hora: '20:30', nombre: 'Señor López', personas: 2 });
    const libres = async (min: number) => {
      const { cuerpo } = await r.celular().pedir('rl-lugares', { personas: 2, dia: HOY, min });
      const { lugares } = cuerpo as unknown as { lugares: { mesas: readonly { id: string; libre: boolean }[] } };
      return lugares.mesas.filter(({ libre }) => libre).map(({ id }) => id).sort();
    };
    const sin = (...ns: readonly number[]) => [1, 2, 3, 4, 5].filter((n) => !ns.includes(n)).map((n) => s.mesa(n)).sort();
    expect(await libres(alas(20))).toEqual(sin(2));
    expect(await libres(alas(17))).toEqual(sin());
    r.pasan(300);
    await r.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    expect(await libres(alas(18))).toEqual(sin(1));
    expect(await libres(alas(20))).toEqual(sin(2));
  });

  it('dos a la misma hora no, tres por delante tampoco, y a quien se bloqueó no se le dice por qué', async () => {
    const { celular, mia } = await r.apartada(ANA);
    expect(await celular.pedir('rl-apartar', r.cita({ min: alas(21) }))).toMatchObject({ estado: 409, ...no('ya-tienes') });
    expect(await celular.pedir('rl-apartar', r.cita({ dia: '2027-03-05' }))).toMatchObject({ estado: 200 });
    const tercera = await celular.pedir('rl-apartar', r.cita({ dia: '2027-03-06' }));
    expect(tercera).toMatchObject(no('llama'));
    await celular.pedir('rl-cancelar', { llave: mia.llave });
    await r.como('Gerente').hace(bloquear, { id: (await r.guardada(mia.folio)).id });
    expect(await celular.pedir('rl-apartar', r.cita({ dia: '2027-03-06' }))).toEqual({ ...tercera });
  });

  it('tres teléfonos a la vez en días distintos no pasan de dos vivas cada uno', async () => {
    const celular = await r.comprobado(ANA);
    const salen = await Promise.all(['2027-03-05', '2027-03-06', '2027-03-07'].map((dia) => celular.pedir('rl-apartar', r.cita({ dia }))));
    expect(salen.filter(({ cuerpo }) => cuerpo.ok)).toHaveLength(2);
    expect(await cuantasHay()).toBe(2);
  });

  it('cuatro al día por teléfono, desde el aparato que sea; la que no se apartó no cuenta, y otro teléfono sí puede', async () => {
    const suyo = await r.comprobado(ANA);
    await r.otroRato(ANA);
    const prestado = await r.comprobado(ANA);
    const aparta = async (celular: typeof suyo) => {
      const salio = await celular.pedir('rl-apartar', r.cita());
      if (salio.cuerpo.ok) await celular.pedir('rl-cancelar', { llave: miaDe(salio).llave });
      return salio;
    };
    expect(await suyo.pedir('rl-apartar', r.cita({ min: alas(3) }))).toMatchObject({ cuerpo: { ok: false } });
    for (const celular of [suyo, suyo, prestado, prestado]) expect(await aparta(celular)).toMatchObject({ estado: 200 });
    for (const celular of [suyo, prestado]) expect(await aparta(celular)).toMatchObject(no('llama'));
    expect(await aparta(await r.comprobado(BETO))).toMatchObject({ estado: 200 });
  });

  it('lo que no se ofrece no se aparta, aunque lo pidan', async () => {
    const celular = await r.comprobado(ANA);
    const casos = [
      [{ min: alas(12, 30) }, 'dia-cerrado'], [{ min: alas(20, 10) }, 'dia-cerrado'], [{ dia: '2027-06-01' }, 'muy-lejos'],
      [{ personas: 9 }, 'no-cabe'], [{ lugar: { mesa: s.mesa(1) } }, 'datos'], [{ nombre: ' ' }, 'datos'], [{ dia: '2027-02-30' }, 'datos'],
    ] as const;
    for (const [mas, porque] of casos) expect(await celular.pedir('rl-apartar', r.cita(mas))).toMatchObject(no(porque));
    r.pasan(420);
    expect(await celular.pedir('rl-apartar', r.cita({ min: alas(19, 30) }))).toMatchObject(no('muy-pronto'));
    expect(await cuantasHay()).toBe(0);
  });

  it('el otro día que propone sí tiene lugar', async () => {
    await r.configurar({ enLinea: 2 });
    await r.apartada(ANA);
    const { celular } = await r.apartada(BETO, { dia: '2027-03-05' });
    expect(await celular.pedir('rl-apartar', r.cita({ dia: '2027-03-06' }))).toMatchObject({ estado: 200 });
    const { cuerpo } = await (await r.comprobado(CARLA)).pedir('rl-apartar', r.cita());
    const { parecidas } = cuerpo as unknown as { parecidas: readonly { dia: string }[] };
    expect(cuerpo).toMatchObject({ ok: false, porque: 'lleno' });
    // Los dos días que siguen ya están llenos.
    expect(parecidas.map(({ dia }) => dia).filter((dia) => dia !== HOY)).toEqual(['2027-03-07']);
  });

  it('los lugares en línea se acaban aunque queden mesas', async () => {
    await r.configurar({ enLinea: 4 });
    await r.apartada(ANA);
    await r.apartada(BETO);
    const carla = await r.comprobado(CARLA);
    expect(await carla.pedir('rl-apartar', r.cita())).toMatchObject({ estado: 409, ...no('lleno') });
    expect(await carla.pedir('rl-apartar', r.cita({ min: alas(21, 30) }))).toMatchObject({ estado: 200 });
  });
});

describe('cuando la contesta el restaurante', () => {
  beforeEach(async () => {
    await r.configurar({ siempre: { revisa: true, cobro: 'nada' }, enLinea: 2 });
  });

  it('se le guarda la mesa hasta que se vence; vencida ya no le estorba a nadie', async () => {
    const { celular, mia } = await r.apartada(ANA);
    expect(mia).toMatchObject({ estado: 'por-contestar', hasta: r.ahora().getTime() + 4 * 3_600_000 });
    const beto = await r.comprobado(BETO);
    expect(await beto.pedir('rl-apartar', r.cita())).toMatchObject(no('lleno'));
    r.pasan(241);
    expect(miaDe(await celular.pedir('rl-mia', { llave: mia.llave })).estado).toBe('vencida');
    expect(await beto.pedir('rl-apartar', r.cita())).toMatchObject({ estado: 200 });
    // Lo suyo se quitó: la base no le guarda la mesa a una vencida.
    expect(await r.guardada(mia.folio)).toMatchObject({ estado: 'por-contestar', cuartos: 0 });
  });

  it('la vencida suelta también la mesa que se escogió', async () => {
    await r.configurar({ siempre: { revisa: true, cobro: 'nada' }, elige: 'mapa' });
    const lugar = { mesa: s.mesa(3) };
    await r.apartada(ANA, { lugar });
    r.pasan(241);
    expect((await r.apartada(BETO, { lugar })).mia.lugar).toMatchObject({ mesaId: s.mesa(3) });
  });
});

describe('cambiar y cancelar', () => {
  it('cambia de hora y de gente; repetido no gasta otro cambio, y lo suyo no le estorba', async () => {
    const { celular, mia } = await r.apartada(ANA);
    const pide = { ...r.cita({ min: alas(20, 30), personas: 4 }), llave: mia.llave };
    const cambiada = miaDe(await celular.pedir('rl-cambiar', pide));
    expect(cambiada).toMatchObject({ folio: mia.folio, llave: mia.llave, min: alas(20, 30), personas: 4, estado: 'confirmada' });
    expect(miaDe(await celular.pedir('rl-cambiar', pide))).toEqual(cambiada);
    for (const min of [alas(18), alas(19), alas(21)]) {
      expect(await celular.pedir('rl-cambiar', { ...r.cita({ min }), llave: mia.llave })).toMatchObject({ estado: 200 });
    }
    expect(await celular.pedir('rl-cambiar', { ...r.cita(), llave: mia.llave })).toMatchObject(no('ya-no-se-puede'));
    expect(await r.guardada(mia.folio)).toMatchObject({ cuartos: 6 });
  });

  it('la que espera respuesta porque llegaron muchas a la vez sigue esperando aunque la cambie; ya aceptada, se cambia y ya', async () => {
    const { celular, mia } = await r.apartada(ANA);
    const queda = (estado: string) => sql`
      update reservas_linea set estado = ${estado}, pide = jsonb_set(pide, '{revisa}', 'true'),
             vence_en = ${estado === 'por-contestar' ? new Date(r.ahora().getTime() + 3_600_000) : null}
       where folio = ${mia.folio}`.execute(obtenerDb());
    await queda('por-contestar');
    const cambia = async (min: number) => miaDe(await celular.pedir('rl-cambiar', { ...r.cita({ min }), llave: mia.llave })).estado;
    expect(await cambia(alas(18))).toBe('por-contestar');
    await queda('confirmada');
    expect(await cambia(alas(19))).toBe('confirmada');
  });

  it('si no se pudo cambiar, se queda como estaba', async () => {
    await r.configurar({ elige: 'mapa' });
    const { celular, mia } = await r.apartada(ANA, { lugar: { mesa: s.mesa(1) } });
    await r.apartada(BETO, { lugar: { mesa: s.mesa(2) } });
    const pide = { ...r.cita({ lugar: { mesa: s.mesa(2) } }), llave: mia.llave };
    expect(await celular.pedir('rl-cambiar', pide)).toMatchObject(no('ganada'));
    expect(await r.guardada(mia.folio)).toMatchObject({ mesaId: s.mesa(1), cuartos: 6 });
  });

  it('cancelar suelta la mesa; un doble toque contesta lo mismo, y pasada la hora ya no', async () => {
    const { celular, mia } = await r.apartada(ANA);
    const [una, otra] = await Promise.all([1, 2].map(() => celular.pedir('rl-cancelar', { llave: mia.llave })));
    expect([miaDe(una ?? { cuerpo: {} }).estado, miaDe(otra ?? { cuerpo: {} }).estado]).toEqual(['cancelada', 'cancelada']);
    expect(await r.guardada(mia.folio)).toMatchObject({ estado: 'cancelada', cuartos: 0 });
    const suya = await r.apartada(BETO);
    r.pasan(481);
    expect(await suya.celular.pedir('rl-cancelar', { llave: suya.mia.llave })).toMatchObject(no('ya-no-se-puede'));
  });

  it('una llave inventada, cambiada o de otro negocio no abre nada', async () => {
    const { mia } = await r.apartada(ANA);
    const [id = '', vuelta = '', firma = ''] = mia.llave.split('.');
    const malas = [
      randomUUID(), `${id}.2.${firma}`, `${randomUUID().replaceAll('-', '')}.${vuelta}.${firma}`, `${id}.${vuelta}.${'A'.repeat(43)}`,
    ];
    for (const llave of malas) expect(await r.celular().pedir('rl-mia', { llave })).toMatchObject({ estado: 404, ...no('no-encontrada') });
    const ajeno = await conReservas(await servicioDePrueba());
    expect(await ajeno.celular().pedir('rl-mia', { llave: mia.llave })).toMatchObject(no('no-encontrada'));
    // Al subir su vuelta, el enlace que alguien reenvió deja de servir.
    await sql`update reservas_linea set vuelta = 2 where folio = ${mia.folio}`.execute(obtenerDb());
    expect(await r.celular().pedir('rl-mia', { llave: mia.llave })).toMatchObject(no('no-encontrada'));
  });
});

describe('abierto las 24 horas', () => {
  // De cinco a cinco. Las 4:00 de esta noche acaban a las 5:30, cuando ya empezó el día siguiente.
  const DE_MADRUGADA = { min: alas(28) };
  const AL_ABRIR = { dia: '2027-03-05', min: alas(5) };
  beforeEach(async () => {
    await r.configurar({ elige: 'mapa', semana: Array.from({ length: 7 }, () => [{ desde: alas(5), hasta: alas(29) }]) });
  });
  const estaLibreLaUna = async ({ dia = HOY, min }: { readonly dia?: string; readonly min: number }) => {
    const { cuerpo } = await r.celular().pedir('rl-lugares', { personas: 2, dia, min });
    const { lugares } = cuerpo as unknown as { lugares: { mesas: readonly { id: string; libre: boolean }[] } };
    return lugares.mesas.find(({ id }) => id === s.mesa(1))?.libre;
  };
  const enLaUna = (mas: object) => r.cita({ lugar: { mesa: s.mesa(1) }, ...mas });

  it('la mesa de quien sigue sentado al empezar el día no se da, ni al revés', async () => {
    const beto = await r.comprobado(BETO);
    for (const [una, otra] of [[DE_MADRUGADA, AL_ABRIR], [AL_ABRIR, DE_MADRUGADA]] as const) {
      const { celular, mia } = await r.apartada(ANA, enLaUna(una));
      expect(await estaLibreLaUna(otra)).toBe(false);
      expect(await beto.pedir('rl-apartar', enLaUna(otra))).toMatchObject({ estado: 409, ...no('ganada') });
      expect(await celular.pedir('rl-apartar', r.cita({ lugar: { mesa: s.mesa(2) }, ...otra }))).toMatchObject(no('ya-tienes'));
      await celular.pedir('rl-cancelar', { llave: mia.llave });
      await r.otroRato(ANA);
    }
    await r.apartada(ANA, enLaUna(DE_MADRUGADA));
    expect(await beto.pedir('rl-apartar', enLaUna({ ...AL_ABRIR, min: alas(5, 30) }))).toMatchObject({ estado: 200 });
  });

  it('a la vez, gana una; y aunque parezca libre, la base no la da dos veces', async () => {
    const [ana, beto] = [await r.comprobado(ANA), await r.comprobado(BETO)];
    const salen = await Promise.all([ana.pedir('rl-apartar', enLaUna(DE_MADRUGADA)), beto.pedir('rl-apartar', enLaUna(AL_ABRIR))]);
    expect(salen.filter(({ cuerpo }) => cuerpo.ok)).toHaveLength(1);
    // Por fuera, sin soltar su mesa: a la vista está libre.
    await sql`update reservas_linea set estado = 'cancelada' where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    const carla = await r.comprobado(CARLA);
    for (const cual of [DE_MADRUGADA, AL_ABRIR]) {
      expect(await carla.pedir('rl-apartar', enLaUna(cual))).toMatchObject({ estado: 409, ...no('ganada') });
    }
  });

  it('la vencida suelta también lo que tenía del día siguiente', async () => {
    const carla = await r.comprobado(CARLA);
    await r.apartada(ANA, enLaUna(AL_ABRIR));
    await sql`update reservas_linea set estado = 'por-contestar', vence_en = ${r.ahora()} where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    expect(await carla.pedir('rl-apartar', enLaUna(DE_MADRUGADA))).toMatchObject({ estado: 200 });
  });

  it('quien aparta un día detiene también a quien aparta el que sigue', async () => {
    const { sucursalId } = s.negocio;
    const libre = async (dia: string) => {
      const { rows } = await sql<{ si: boolean }>`
        select pg_try_advisory_xact_lock(hashtextextended(${`reservas:${sucursalId}:${dia}`}, 0)) as si`.execute(obtenerDb());
      return rows[0]?.si;
    };
    await conTransaccion(async (tx) => {
      await repoReservasEnLinea.apartarDias(tx, sucursalId, [HOY]);
      expect([await libre(HOY), await libre('2027-03-05'), await libre('2027-03-06')]).toEqual([false, false, true]);
    });
  });
});

it('el rastro no dice quién ni con qué teléfono', async () => {
  const { celular, mia } = await r.apartada(ANA);
  await celular.pedir('rl-cancelar', { llave: mia.llave });
  const { rows } = await sql<{ accion: string; payload: object }>`
    select accion, payload from auditoria where organizacion_id = ${s.negocio.organizacionId} and accion like 'reservas.%_en_linea'`.execute(obtenerDb());
  expect(rows.map(({ accion }) => accion).sort()).toEqual(['reservas.apartar_en_linea', 'reservas.cancelar_en_linea']);
  for (const secreto of ['Ana', ANA, mia.llave, mia.folio]) expect(JSON.stringify(rows)).not.toContain(secreto);
});
